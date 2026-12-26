import { once } from "node:events";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
// Caminho relativo de propósito: o leitor em produção não depende da extração, só este teste.
import { type Achado, conferirExtracao, type Estado, type Extracao, linhasDaPagina, type Pagina } from "../../../packages/extracao/src/index.ts";
import { lerNumeros } from "../../../packages/extracao/src/numeros.ts";
import { criarBusca, lerCelulas, lerLeituras, type Palavra, semCortes, separarPalavras } from "../../../packages/extracao/src/palavras.ts";
import type { RespostaExtrair } from "./contrato.ts";
import { criarServidor } from "./servidor.ts";

/** Confere as fichas de avaliacao/ com o texto que o POST /extrair devolve para os editais reais. */
const AVALIACAO = resolve(import.meta.dirname, "../../../avaliacao");
const pasta = join(AVALIACAO, "fichas");
const fichas = (existsSync(pasta) ? readdirSync(pasta) : [])
  .filter((nome) => nome.endsWith(".json"))
  .map((nome) => JSON.parse(readFileSync(join(pasta, nome), "utf8")) as { id: string; leitura: string })
  // Na ficha de edital escaneado, o trecho foi copiado a olho e não bate com o do OCR.
  .filter((ficha) => ficha.leitura === "texto")
  .map((ficha) => ({ ...ficha, pdf: join(AVALIACAO, "pdfs", `${ficha.id}.pdf`) }));

const baixadas = fichas.filter((ficha) => existsSync(ficha.pdf));
const faltando = fichas.filter((ficha) => !existsSync(ficha.pdf)).map((ficha) => ficha.id);
if (fichas.length === 0) {
  console.warn("NÃO RODOU: nenhuma ficha de texto em avaliacao/fichas.");
  test.skip("NÃO RODOU: nenhuma ficha de texto", () => undefined);
}
if (faltando.length > 0) {
  console.warn(`NÃO RODOU para ${faltando.join(", ")}: PDF não baixado. Rode "node avaliacao/baixar.mjs".`);
}
for (const id of faltando) test.skip(`${id}: NÃO RODOU, PDF não baixado`, () => undefined);

/** Troca o trecho copiado da ficha pela menor faixa de linhas que o contém, como a IA citaria. */
function emLinhas(no: unknown, paginas: Pagina[]): unknown {
  if (Array.isArray(no)) return no.map((item) => emLinhas(item, paginas));
  if (typeof no !== "object" || no === null) return no;
  if (!("trecho" in no)) return Object.fromEntries(Object.entries(no).map(([chave, valor]) => [chave, emLinhas(valor, paginas)]));
  const { valor, pagina, trecho } = no as { valor: string | number; pagina: number; trecho: string };
  const linhas = linhasDaPagina(paginas[pagina - 1]?.texto ?? "");
  const procurar = criarBusca(separarPalavras(trecho));
  const { colunas, corridas } = lerLeituras(linhas.map(lerCelulas), 0);
  const [faixa] = [...colunas.map(semCortes), ...corridas]
    .flatMap((leitura) =>
      procurar(leitura).achadas.map((a) => ({ primeiraLinha: (leitura[a.posicao] as Palavra).linha, ultimaLinha: (leitura[a.ultima] as Palavra).ultimaLinha })),
    )
    .sort((a, b) => a.ultimaLinha - a.primeiraLinha - (b.ultimaLinha - b.primeiraLinha));
  if (!faixa) throw new Error(`trecho não encontrado na página ${pagina}: ${trecho.slice(0, 80)}`);
  return { valor, pagina, linha_inicial: faixa.primeiraLinha, linha_final: faixa.ultimaLinha } satisfies Achado;
}

/** Refaz a extração com um campo mudado e devolve o estado dele. */
function estadoCom(extracao: Extracao, campo: string, mudanca: Partial<Achado>, paginas: Pagina[]): Estado | undefined {
  const copia = structuredClone(extracao);
  Object.assign(lerCampo(copia, campo), mudanca);
  const { pagina } = lerCampo(copia, campo);
  // Só as páginas que esse campo pode usar, para o teste não reler o edital inteiro a cada mentira.
  const usadas = paginas.filter((p) => p.numero === pagina || p.numero === pagina + 1);
  return conferirExtracao(copia, usadas).find((c) => c.campo === campo)?.estado;
}
const lerCampo = (extracao: Extracao, campo: string) =>
  campo.split(".").reduce<unknown>((no, chave) => (no as Record<string, unknown>)[chave], extracao) as Achado;

const trocarLetra = (texto: string, posicao: number) =>
  posicao < 0 ? undefined : `${texto.slice(0, posicao)}${texto[posicao] === "x" ? "z" : "x"}${texto.slice(posicao + 1)}`;

/** Valores falsos para o mesmo lugar do edital. Nenhum pode ser confirmado. */
function mentiras({ valor }: Achado, linhas: string[], ehNome: boolean): (string | number)[] {
  if (typeof valor === "number") {
    // Todo outro número que está por perto, mais os que não estão.
    const vizinhos = linhas.flatMap(lerNumeros).map((n) => n.valor);
    return [...new Set([...vizinhos, valor + 1, valor * 10, valor + 0.5, 999])].filter((n) => n !== valor);
  }
  if (/^\d{4}-\d\d-\d\d$/.test(valor)) return [valor.replace(/\d$/, (d) => String((Number(d) + 1) % 10)), valor.replace(/^20/, "19")];
  const palavras = valor.split(/\s+/).filter((palavra) => /[\p{L}\p{N}]/u.test(palavra));
  return [
    // Nome incompleto, dos dois lados.
    ...(ehNome && palavras.length > 1 ? [palavras.slice(0, -1).join(" "), palavras.slice(1).join(" ")] : []),
    trocarLetra(valor, valor.search(/\p{L}/u)),
    trocarLetra(valor, valor.length - 1 - [...valor].reverse().join("").search(/\p{L}/u)),
    `${valor} inventada`,
    `inventada ${valor}`,
    palavras.length < 3 ? undefined : palavras.toSpliced(Math.floor(palavras.length / 2), 1).join(" "),
  ].filter((mentira) => mentira !== undefined);
}

describe.runIf(baixadas.length > 0)("fichas com o texto do leitor", () => {
  const servidor = criarServidor();
  beforeAll(async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    servidor.listen(0, "127.0.0.1");
    await once(servidor, "listening");
  });
  afterAll(() => {
    vi.restoreAllMocks();
    servidor.close();
  });

  test.each(baixadas)("$id", { timeout: 120_000 }, async ({ pdf, ...ficha }) => {
    const resposta = await fetch(`http://127.0.0.1:${(servidor.address() as AddressInfo).port}/extrair`, {
      method: "POST",
      headers: { "content-type": "application/pdf", connection: "close" },
      body: readFileSync(pdf),
    });
    expect(resposta.status).toBe(200);
    const paginas: Pagina[] = ((await resposta.json()) as RespostaExtrair).paginas;

    const lida = emLinhas(ficha, paginas) as Extracao;
    // As fichas ainda não têm blocos.
    const extracao: Extracao = { ...lida, cargo_detalhado: { ...lida.cargo_detalhado, blocos: [] } };
    const conferencias = conferirExtracao(extracao, paginas);
    const contagem: Record<string, number> = {};
    for (const { campo, estado, motivo } of conferencias) {
      const chave = [campo.replaceAll(/\.\d+/g, ""), estado, motivo].filter(Boolean).join(" ");
      contagem[chave] = (contagem[chave] ?? 0) + 1;
    }
    console.info(`${ficha.id}: ${JSON.stringify(contagem)}`);
    expect(conferencias.filter((c) => c.estado === "recusado")).toEqual([]);

    const aceitas = conferencias.flatMap(({ campo }) => {
      const achado = lerCampo(extracao, campo);
      const linhas = linhasDaPagina(paginas[achado.pagina - 1]?.texto ?? "");
      const faixas = [achado, { ...achado, linha_inicial: Math.max(1, achado.linha_inicial - 1) }, { ...achado, linha_final: Math.min(linhas.length, achado.linha_final + 1) }];
      return faixas.flatMap((faixa) =>
        mentiras(achado, linhas.slice(faixa.linha_inicial - 1, faixa.linha_final), campo.endsWith("nome"))
          .filter((valor) => estadoCom(extracao, campo, { ...faixa, valor }, paginas) === "confirmado")
          .map((valor) => ({ campo, valor })),
      );
    });
    expect(aceitas).toEqual([]);

    // O dado certo com a página ou as linhas erradas também não vale.
    for (const { campo } of conferencias) {
      const { pagina } = lerCampo(extracao, campo);
      expect(estadoCom(extracao, campo, { pagina: paginas.length + 1 }, paginas)).toBe("recusado");
      expect(estadoCom(extracao, campo, { linha_inicial: 5_000, linha_final: 5_000, pagina }, paginas)).toBe("recusado");
    }
  });
});
