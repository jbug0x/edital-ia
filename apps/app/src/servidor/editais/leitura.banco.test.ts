import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { novoToken } from "@edital/banco/contas";
import { FILA_LEITURA } from "@edital/banco/fila";
import { caminhoDoPdf } from "@edital/banco/pdfs";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirPool } from "../../../../../packages/banco/testes/ajudas.ts";
import { obterBanco, obterFila } from "../banco";
import { excluir } from "../conta/acoes";
import { gerarHash } from "../conta/senha";
import { apagar, criar, editar, exportar, listar } from "./acoes";
import { dadosDeTeste } from "./exemplo-de-teste";
import { enviarPdf, verLeitura } from "./leitura";
import { LIMITES } from "./limites";
import { envioParaAsTelas } from "./pasta";

const { navegador } = await vi.hoisted(async () => ({ navegador: new (await import("node:async_hooks")).AsyncLocalStorage<string | undefined>() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (navegador.getStore() ? { value: navegador.getStore() } : undefined) }) }));

const SITE = "https://site.exemplo.test";
const DOMINIO = "@leitura.exemplo.test";
const SENHA = "correta cavalo bateria";
const PDF = "%PDF-1.7 conteúdo de teste";
const admin = abrirPool("URL_BANCO_ADMIN");
const log: unknown[][] = [];
let senhaHash: string;
let pasta: string;

type Pessoa = { id: string; sessao: string };
async function novaPessoa(): Promise<Pessoa> {
  const sessao = novoToken();
  const { rows } = await admin.query<{ id: string }>("insert into edital.contas (email, senha_hash) values ($1, $2) returning id", [randomBytes(6).toString("hex") + DOMINIO, senhaHash]);
  const id = rows[0]?.id ?? "";
  await admin.query("insert into edital.sessoes (token_hash, usuario_id, expira_em) values ($1, $2, now() + interval '1 day')", [createHash("sha256").update(sessao).digest(), id]);
  return { id, sessao };
}

type Rota = (pedido: NextRequest, contexto: { params: Promise<{ id?: string }> | undefined }) => Promise<NextResponse>;
type Opcoes = { id?: string; corpo?: BodyInit | object; cabecalhos?: Record<string, string>; sinal?: AbortSignal };
async function pedir(quem: Pessoa | null, rota: Rota, { id, corpo, cabecalhos = {}, sinal }: Opcoes = {}) {
  const cru = typeof corpo === "string" || corpo instanceof ReadableStream;
  const pedido = new NextRequest(`${SITE}/api/teste`, {
    method: "POST",
    headers: { origin: SITE, "cf-connecting-ip": "10.0.0.1", ...(quem && { cookie: `__Host-sessao=${quem.sessao}` }), "content-type": cru ? "application/pdf" : "application/json", ...cabecalhos },
    ...(sinal && { signal: sinal }),
    ...(corpo !== undefined && { body: cru ? corpo : JSON.stringify(corpo), duplex: "half" }),
  });
  const resposta = await navegador.run(quem?.sessao, () => rota(pedido, { params: id === undefined ? undefined : Promise.resolve({ id }) }));
  const texto = await resposta.text();
  return { status: resposta.status, corpo: (texto ? JSON.parse(texto) : null) as Record<string, unknown>, texto, cabecalhos: resposta.headers };
}
const enviar = (quem: Pessoa | null, mais: Opcoes = {}) => pedir(quem, enviarPdf, { corpo: PDF, ...mais });
async function enviado(quem: Pessoa): Promise<string> {
  const r = await enviar(quem);
  expect(r.status, r.texto).toBe(202);
  return r.corpo["id"] as string;
}
const resumo = ({ status, corpo }: { status: number; corpo: unknown }) => [status, corpo];
const andamento = async (quem: Pessoa | null, id: string) => resumo(await pedir(quem, verLeitura, { id }));
const mudar = (id: string, situacao: string, falha: string | null = null) => admin.query("update edital.editais set situacao = $2, falha = $3 where id = $1", [id, situacao, falha]);
const editaisDe = async (quem: Pessoa) => (await admin.query("select id, situacao from edital.editais where usuario_id = $1", [quem.id])).rows;
const naFila = async (id: string) => (await admin.query("select data, state from fila.job where name = $1 and data ->> 'edital' = $2", [FILA_LEITURA, id])).rows;
async function guardarTexto(quem: Pessoa, id: string, ...textos: string[]) {
  await mudar(id, "pronto");
  for (const [i, texto] of textos.entries()) {
    await admin.query("insert into edital.paginas (edital_id, usuario_id, numero, origem, texto) values ($1, $2, $3, 'texto', $4)", [id, quem.id, i + 1, texto]);
  }
}

let ana: Pessoa;
let bia: Pessoa;
beforeAll(async () => {
  vi.stubEnv("URL_DO_SITE", SITE);
  vi.stubEnv("CONFIAR_CF_CONNECTING_IP", "1");
  vi.stubEnv("ENVIO_DE_EMAIL", "");
  for (const nivel of ["log", "info", "warn", "error"] as const) vi.spyOn(console, nivel).mockImplementation((...a) => void log.push(a));
  senhaHash = await gerarHash({ ip: "teste" }, SENHA);
});
beforeEach(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "app-pdfs-"));
  vi.stubEnv("PASTA_DOS_PDFS", pasta);
  vi.stubEnv("ENVIO_DE_PDF", "1");
  [ana, bia] = [await novaPessoa(), await novaPessoa()];
});
afterEach(() => rm(pasta, { recursive: true, force: true }));
afterAll(async () => {
  vi.restoreAllMocks();
  await admin.query("delete from edital.contas where email like $1", [`%${DOMINIO}`]);
  await admin.query("delete from fila.job where name = $1", [FILA_LEITURA]);
  await (await obterFila()).stop({ graceful: false });
  await Promise.all([admin.end(), obterBanco().$client.end()]);
});

describe("enviar", () => {
  it("guarda com nome nosso, põe só os ids na fila e acompanha até ficar pronta", async () => {
    const id = await enviado(ana);
    expect(await readdir(pasta)).toEqual([`${id}.pdf`]);
    expect(await readFile(caminhoDoPdf(pasta, id), "utf8")).toBe(PDF);
    expect(await naFila(id)).toEqual([{ data: { edital: id, usuario: ana.id }, state: "created" }]);
    expect(await andamento(ana, id)).toEqual([200, { etapa: "fila" }]);
    await mudar(id, "processando");
    expect(await andamento(ana, id)).toEqual([200, { etapa: "lendo" }]);
    await mudar(id, "falhou", "protegido_por_senha");
    expect(await andamento(ana, id)).toEqual([200, { etapa: "falhou", codigo: "protegido_por_senha" }]);
    expect((await pedir(ana, listar)).corpo).toMatchObject({ editais: [{ id, situacao: "falhou", falha: "protegido_por_senha", versao: 0 }] });
    await guardarTexto(ana, id, "um", "dois");
    expect(await andamento(ana, id)).toEqual([200, { etapa: "pronta", paginas: 2 }]);
    expect((await pedir(ana, listar)).corpo).toMatchObject({ editais: [{ id, situacao: "pronto", versao: 0 }] });
  });

  it("cada envio do dia deixa o próximo mais atrás na fila, sem contar os das outras contas", async () => {
    const ordem: number[] = [];
    for (let i = 0; i < 3; i++) {
      const id = await enviado(ana);
      ordem.push((await admin.query("select priority from fila.job where data ->> 'edital' = $1", [id])).rows[0].priority);
      await mudar(id, "falhou", "corrompido");
    }
    expect(ordem.map((n) => n - (ordem[0] ?? 0))).toEqual([0, -1, -2]);
    const id = await enviado(bia);
    expect((await admin.query("select priority from fila.job where data ->> 'edital' = $1", [id])).rows).toEqual([{ priority: ordem[0] }]);
  });

  it("desligado, responde 404 mesmo com sessão, e não guarda nada", async () => {
    expect(envioParaAsTelas().ligado).toBe(true);
    for (const valor of ["", "0", "true"]) {
      vi.stubEnv("ENVIO_DE_PDF", valor);
      expect(resumo(await enviar(ana)), valor).toEqual([404, { erro: "nao_encontrado" }]);
      expect((await enviar(null)).status).toBe(404);
      expect(envioParaAsTelas().ligado, "as telas também ficam sabendo").toBe(false);
    }
    vi.stubEnv("ENVIO_DE_PDF", "1");
    vi.stubEnv("PASTA_DOS_PDFS", "");
    expect((await enviar(ana)).status).toBe(404);
    expect([await readdir(pasta), await editaisDe(ana)]).toEqual([[], []]);
  });

  it.each<[string, Opcoes, number, string]>([
    ["outro site", { cabecalhos: { origin: "https://outro.test" } }, 403, "origem_recusada"],
    ["sem origem", { cabecalhos: { origin: "" } }, 403, "origem_recusada"],
    ["formulário", { cabecalhos: { "content-type": "multipart/form-data; boundary=x" } }, 415, "formato_recusado"],
    ["Word com nome .pdf", { corpo: "PK\u0003\u0004 documento.pdf" }, 415, "nao_e_pdf"],
    ["vazio", { corpo: "" }, 415, "nao_e_pdf"],
    ["tamanho declarado grande demais", { cabecalhos: { "content-length": String(51 * 1024 * 1024) } }, 413, "grande_demais"],
  ])("recusa: %s", async (_caso, opcoes, status, erro) => {
    expect(resumo(await enviar(ana, opcoes))).toEqual([status, { erro }]);
    expect([await readdir(pasta), await editaisDe(ana)]).toEqual([[], []]);
  });
  it("sem sessão, recusa antes de ler o corpo", async () => {
    const corpo = new ReadableStream({ pull: () => Promise.reject(new Error("não era para ler")) }, { highWaterMark: 0 });
    expect(resumo(await enviar(null, { corpo }))).toEqual([401, { erro: "sem_sessao" }]);
  });

  it("envio interrompido não deixa arquivo, edital nem conta no limite do dia", async () => {
    const foi = new AbortController();
    const corpo = new ReadableStream<Uint8Array>({
      start: (c) => c.enqueue(new TextEncoder().encode(PDF)),
      pull: () => new Promise(() => undefined),
    });
    const envio = enviar(ana, { corpo, sinal: foi.signal });
    await vi.waitFor(async () => expect(await readdir(pasta)).toHaveLength(1));
    expect((await readdir(pasta))[0]).toMatch(/\.parte$/);
    // Enquanto um chega, o outro da mesma conta é recusado, e o de outra conta passa.
    expect(resumo(await enviar(ana))).toEqual([409, { erro: "leitura_em_andamento" }]);
    await enviado(bia);
    foi.abort();
    expect((await envio).status).toBe(408);
    expect(await editaisDe(ana)).toEqual([]);
    expect(await readdir(pasta)).toHaveLength(1);
    expect((await admin.query("select 1 from edital.envios where usuario_id = $1", [ana.id])).rowCount).toBe(0);
    await enviado(ana);
  });

  it("a conta excluída durante o envio não deixa nada", async () => {
    const corpo = new ReadableStream<Uint8Array>({
      async pull(c) {
        await admin.query("delete from edital.contas where id = $1", [ana.id]);
        c.enqueue(new TextEncoder().encode(PDF));
        c.close();
      },
    }, { highWaterMark: 0 });
    expect(resumo(await enviar(ana, { corpo }))).toEqual([401, { erro: "sem_sessao" }]);
    expect(await readdir(pasta)).toEqual([]);
  });
});

describe("limites", () => {
  it("uma leitura por vez, também no banco", async () => {
    const id = await enviado(ana);
    for (const situacao of ["recebido", "processando"]) {
      await mudar(id, situacao);
      expect(resumo(await enviar(ana))).toEqual([409, { erro: "leitura_em_andamento" }]);
    }
    expect(await readdir(pasta)).toHaveLength(1);
  });

  it("5 por dia, contando os apagados, e a vaga volta quando o mais antigo faz 24 horas", async () => {
    for (let i = 0; i < LIMITES.pdf.porDia; i++) await pedir(ana, apagar, { id: await enviado(ana) });
    const cheio = await enviar(ana);
    expect(resumo(cheio)).toEqual([429, { erro: "envios_demais" }]);
    expect(Number(cheio.cabecalhos.get("retry-after"))).toBeGreaterThan(86_000);
    await enviado(bia);
    await admin.query("update edital.envios set enviado_em = now() - interval '25 hours' where edital_id = (select edital_id from edital.envios where usuario_id = $1 limit 1)", [ana.id]);
    await enviado(ana);
  });

  it("o limite de editais vale, e os que falharam dão lugar ao novo", async () => {
    const encher = (n: number, situacao: string) =>
      admin.query("insert into edital.editais (usuario_id, situacao, dados, versao) select $1, $2, $3, $4 from generate_series(1, $5)", [ana.id, situacao, situacao === "pronto" ? {} : null, situacao === "pronto" ? 1 : 0, n]);
    await encher(LIMITES.editais - 1, "pronto");
    await encher(3, "falhou");
    const id = await enviado(ana);
    expect((await editaisDe(ana)).filter((e) => e.situacao === "falhou")).toEqual([]);
    await guardarTexto(ana, id, "x");
    expect(resumo(await enviar(ana))).toEqual([409, { erro: "limite_atingido" }]);
    expect(resumo(await pedir(ana, criar, { corpo: { dados: dadosDeTeste() } }))).toEqual([409, { erro: "limite_atingido" }]);
  });

  it("perguntar a cada 3 s por 15 min cabe no limite", async () => {
    const { janelaS, conta } = LIMITES.acompanhar;
    expect(conta).toBeGreaterThanOrEqual((2 * janelaS) / 3);
  });
});

describe("cancelar, editar e apagar", () => {
  it.each(["recebido", "processando", "falhou", "pronto"])("apagar em '%s' tira o edital, o PDF e o texto", async (situacao) => {
    const id = await enviado(ana);
    if (situacao === "pronto") await guardarTexto(ana, id, "x");
    else await mudar(id, situacao);
    expect((await pedir(ana, apagar, { id })).status).toBe(204);
    expect([await readdir(pasta), await editaisDe(ana), await andamento(ana, id)]).toEqual([[], [], [404, { erro: "nao_encontrado" }]]);
    expect((await admin.query("select 1 from edital.paginas where edital_id = $1", [id])).rowCount).toBe(0);
  });

  it("o id em maiúsculas é o mesmo edital: apagar leva o PDF junto, e as outras rotas respondem igual", async () => {
    const id = await enviado(ana);
    expect(await andamento(ana, id.toUpperCase())).toEqual([200, { etapa: "fila" }]);
    expect((await pedir(ana, apagar, { id: id.toUpperCase() })).status).toBe(204);
    expect([await readdir(pasta), await editaisDe(ana)]).toEqual([[], []]);
  });

  it("diz quais páginas ficaram sem ler, só quando há alguma", async () => {
    const id = await enviado(ana);
    await guardarTexto(ana, id, "um", "dois", "três");
    expect(await andamento(ana, id)).toEqual([200, { etapa: "pronta", paginas: 3 }]);
    await admin.query("update edital.paginas set origem = 'nao_lida' where edital_id = $1 and numero <> 2", [id]);
    expect(await andamento(ana, id)).toEqual([200, { etapa: "pronta", paginas: 3, naoLidas: [1, 3] }]);
  });

  it("não edita o que está sendo lido, e edita depois", async () => {
    const id = await enviado(ana);
    const corpo = { versao: 0, dados: dadosDeTeste() };
    expect(resumo(await pedir(ana, editar, { id, corpo }))).toEqual([409, { erro: "leitura_em_andamento" }]);
    await guardarTexto(ana, id, "x");
    expect(resumo(await pedir(ana, editar, { id, corpo }))).toEqual([200, { id, versao: 1 }]);
  });

  it("excluir a conta durante a leitura apaga o PDF e o texto", async () => {
    const pronto = await enviado(ana);
    await guardarTexto(ana, pronto, "x");
    const lendo = await enviado(ana);
    await mudar(lendo, "processando");
    const daBia = await enviado(bia);
    // O pronto já não tem PDF quando o worker termina.
    await rm(caminhoDoPdf(pasta, pronto));
    expect((await pedir(ana, excluir as Rota, { corpo: { senhaAtual: SENHA } })).status).toBe(204);
    expect(await readdir(pasta)).toEqual([`${daBia}.pdf`]);
    for (const tabela of ["editais", "paginas", "envios"]) {
      expect((await admin.query(`select 1 from edital.${tabela} where usuario_id = $1`, [ana.id])).rowCount, tabela).toBe(0);
    }
  });

  it("com o envio desligado, apagar ainda tira o PDF", async () => {
    const id = await enviado(ana);
    vi.stubEnv("ENVIO_DE_PDF", "");
    expect((await pedir(ana, apagar, { id })).status).toBe(204);
    expect(await readdir(pasta)).toEqual([]);
  });
});

describe("acompanhar e exportar", () => {
  it("edital de outra conta, inexistente, digitado ou com id estranho responde igual", async () => {
    const id = await enviado(ana);
    const { corpo } = await pedir(ana, criar, { corpo: { dados: dadosDeTeste() } });
    for (const [quem, qual] of [[bia, id], [ana, randomUUID()], [ana, corpo["id"] as string], [ana, "../x"]] as const) {
      expect(await andamento(quem, qual)).toEqual([404, { erro: "nao_encontrado" }]);
    }
    expect((await andamento(null, id))[0]).toBe(401);
    expect(await andamento(ana, id)).toEqual([200, { etapa: "fila" }]);
  });
  it("outra conta não apaga nem edita, e o PDF continua lá", async () => {
    const id = await enviado(ana);
    expect((await pedir(bia, apagar, { id })).status).toBe(404);
    expect((await pedir(bia, editar, { id, corpo: { versao: 0, dados: dadosDeTeste() } })).status).toBe(404);
    expect(await readdir(pasta)).toEqual([`${id}.pdf`]);
  });
  it("outro site não acompanha", async () => {
    const id = await enviado(ana);
    expect((await pedir(ana, verLeitura, { id, cabecalhos: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
  });

  it("a exportação leva o texto das páginas, só o da conta", async () => {
    const id = await enviado(ana);
    await guardarTexto(ana, id, "página um da Ana", "página dois");
    await guardarTexto(bia, await enviado(bia), "texto da Bia");
    const { corpo, texto } = await pedir(ana, exportar);
    expect(corpo["editais"]).toMatchObject([{ id, situacao: "pronto", paginas: [{ numero: 1, origem: "texto", texto: "página um da Ana" }, { numero: 2 }], progresso: [] }]);
    expect(texto).not.toContain("Bia");
  });
  it("a exportação junta vários editais na ordem, com o progresso, em um JSON válido", async () => {
    const primeiro = await enviado(ana);
    await guardarTexto(ana, primeiro, 'aspas " e \\ e \n');
    const { corpo: digitado } = await pedir(ana, criar, { corpo: { dados: dadosDeTeste() } });
    const { corpo, cabecalhos } = await pedir(ana, exportar);
    expect(corpo).toMatchObject({ geradoEm: expect.any(String), conta: { criadaEm: expect.any(String) }, editais: [{ id: primeiro, paginas: [{ texto: 'aspas " e \\ e \n' }] }, { id: digitado["id"], paginas: [], progresso: [] }] });
    expect(Object.keys(corpo)).toEqual(["geradoEm", "conta", "editais"]);
    expect([cabecalhos.get("content-type"), cabecalhos.get("cache-control")]).toEqual(["application/json", expect.stringContaining("no-store")]);
    expect((await pedir(bia, exportar)).corpo["editais"]).toEqual([]);
  });
  const abrir = (quem: Pessoa) => {
    const pedido = new NextRequest(`${SITE}/api/teste`, { headers: { "cf-connecting-ip": "10.0.0.1", cookie: `__Host-sessao=${quem.sessao}` } });
    return navegador.run(quem.sessao, () => (exportar as Rota)(pedido, { params: undefined }));
  };
  it(`só ${LIMITES.exportar.juntas} exportações ao mesmo tempo no site, e o lugar volta só no fim da entrega`, async () => {
    const contas = [ana, bia];
    while (contas.length <= LIMITES.exportar.juntas) contas.push(await novaPessoa());
    const ultima = contas.pop() as Pessoa;
    const abertas = await Promise.all(contas.map(abrir));
    expect(abertas.map((r) => r.status)).toEqual(contas.map(() => 200));
    // Nenhuma foi lida até aqui: gerar o arquivo não devolve o lugar.
    expect(resumo(await pedir(ultima, exportar))).toEqual([503, { erro: "ocupado" }]);
    await abertas[0]?.text();
    expect((await pedir(ultima, exportar)).status).toBe(200);
    await Promise.all(abertas.slice(1).map((r) => r.body?.cancel()));
    expect((await pedir(ana, exportar)).status).toBe(200);
  });
  it("enquanto a pessoa lê, nenhuma transação fica aberta, e o que mudou no meio vale", async () => {
    const id = await enviado(ana);
    await guardarTexto(ana, id, "um");
    const { corpo: digitado } = await pedir(ana, criar, { corpo: { dados: dadosDeTeste() } });
    const resposta = await abrir(ana);
    const leitor = resposta.body?.getReader();
    const lidos: Uint8Array[] = [];
    // O começo do arquivo e o do primeiro edital.
    for (let i = 0; i < 2; i++) lidos.push((await leitor?.read())?.value as Uint8Array);
    const abertas = "select 1 from pg_stat_activity where usename = $1 and state like 'idle in transaction%'";
    expect((await admin.query(abertas, [obterBanco().$client.options.user ?? new URL(process.env["URL_BANCO_APP"] ?? "").username])).rowCount).toBe(0);
    await admin.query("delete from edital.editais where id = $1", [digitado["id"]]);
    for (let p = await leitor?.read(); p && !p.done; p = await leitor?.read()) lidos.push(p.value);
    const { editais } = JSON.parse(Buffer.concat(lidos).toString()) as { editais: { id: string }[] };
    expect(editais.map((e) => e.id)).toEqual([id]);

    const outra = (await abrir(ana)).body?.getReader();
    await outra?.read();
    await admin.query("delete from edital.contas where id = $1", [ana.id]);
    await expect((async () => {
      while (!(await outra?.read())?.done);
    })()).rejects.toThrow("parou no meio");
  });
});

it("o log não recebeu nada do que foi enviado nem o caminho dos arquivos", async () => {
  await writeFile(path.join(pasta, "x"), "");
  const tudo = JSON.stringify(log);
  for (const proibido of ["conteúdo de teste", "app-pdfs-", ".pdf", DOMINIO]) expect(tudo).not.toContain(proibido);
});
