import { createHash, randomBytes, randomUUID } from "node:crypto";
import { resumirErro } from "@edital/banco";
import { novoToken } from "@edital/banco/contas";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirPool } from "../../../../../packages/banco/testes/ajudas.ts";
import { obterBanco } from "../banco";
import { excluir } from "../conta/acoes";
import { gerarHash } from "../conta/senha";
import { anotar, apagar, criar, editar, exportar, listar, montar, ver, verPlano, type RespostaDoPlano } from "./acoes";
import { dadosDeTeste } from "./exemplo-de-teste";
import type { DadosDoEdital } from "./formato";
import { LIMITES } from "./limites";

const { navegador } = vi.hoisted(() => ({ navegador: { sessao: undefined as string | undefined } }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (navegador.sessao ? { value: navegador.sessao } : undefined) }) }));

const SITE = "https://site.exemplo.test";
const DOMINIO = "@editais.exemplo.test";
const SENHA = "correta cavalo bateria";
const TERCA = "2027-01-12";
const SEGREDO = "TEXTO-SECRETO-DO-EDITAL";
const admin = abrirPool("URL_BANCO_ADMIN");
const log: unknown[][] = [];
let senhaHash: string;

type Pessoa = { id: string; email: string; sessao: string };
async function novaPessoa(): Promise<Pessoa> {
  const [email, sessao] = [`${randomBytes(6).toString("hex")}${DOMINIO}`, novoToken()];
  const { rows } = await admin.query<{ id: string }>("insert into edital.contas (email, senha_hash) values ($1, $2) returning id", [email, senhaHash]);
  const id = rows[0]?.id ?? "";
  await admin.query("insert into edital.sessoes (token_hash, usuario_id, expira_em) values ($1, $2, now() + interval '1 day')", [createHash("sha256").update(sessao).digest(), id]);
  return { id, email, sessao };
}

type Rota = (pedido: NextRequest, contexto: { params: Promise<{ id?: string }> | undefined }) => Promise<NextResponse>;
type Corpo = Record<string, unknown> & { id: string; versao: number; erro: string; dados: DadosDoEdital };
async function pedir(quem: Pessoa | null, rota: Rota, { id, corpo, cabecalhos = {} }: { id?: string; corpo?: unknown; cabecalhos?: Record<string, string> } = {}) {
  navegador.sessao = quem?.sessao;
  const pedido = new NextRequest(`${SITE}/api/teste`, {
    // O Next escolhe a função pelo método. Aqui ela é chamada direto.
    method: "POST",
    headers: { origin: SITE, "cf-connecting-ip": "10.0.0.1", "content-type": "application/json", cookie: `__Host-sessao=${quem?.sessao ?? ""}`, ...cabecalhos },
    ...(corpo !== undefined && { body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }),
  });
  const resposta = await rota(pedido, { params: id === undefined ? undefined : Promise.resolve({ id }) });
  const lido = await resposta.text();
  return { status: resposta.status, corpo: (lido ? JSON.parse(lido) : null) as Corpo, texto: lido, cabecalhos: resposta.headers };
}

async function novoEdital(quem: Pessoa, dados = dadosDeTeste()): Promise<string> {
  const { status, corpo } = await pedir(quem, criar, { corpo: { dados } });
  expect(status).toBe(201);
  return corpo.id;
}
const plano = async (quem: Pessoa, id: string, rota: Rota = verPlano) => {
  const r = await pedir(quem, rota, { id });
  expect(r.status, r.texto.slice(0, 200)).toBe(200);
  return r.corpo as unknown as RespostaDoPlano;
};
const noDia = (p: RespostaDoPlano, dia: string) => p.plano?.semanas.flatMap((s) => s.dias).find((d) => d.data === dia)?.tarefas.map((t) => t.id) ?? [];
const marcar = (quem: Pessoa, id: string, tarefas: string[], acao = "marcar") => pedir(quem, anotar, { id, corpo: { acao, tarefas } });
const linhas = async (id: string) => (await admin.query("select tarefa, data::text, minutos, usuario_id from edital.progresso where edital_id = $1 order by tarefa", [id])).rows;
const noBanco = async (id: string) => (await admin.query("select dados, versao, inicio, usuario_id from edital.editais where id = $1", [id])).rows[0];
const hojeE = (dia: string) => vi.setSystemTime(new Date(`${dia}T15:00:00Z`));

let ana: Pessoa;
let bia: Pessoa;
beforeAll(async () => {
  vi.stubEnv("URL_DO_SITE", SITE);
  vi.stubEnv("CONFIAR_CF_CONNECTING_IP", "1");
  vi.stubEnv("ENVIO_DE_EMAIL", "");
  // Só o relógio do servidor é trocado. O do banco, que vale para a sessão, continua certo.
  vi.useFakeTimers({ toFake: ["Date"] });
  for (const nivel of ["log", "info", "warn", "error"] as const) vi.spyOn(console, nivel).mockImplementation((...a) => void log.push(a));
  senhaHash = await gerarHash({ ip: "teste" }, SENHA);
});
beforeEach(async () => {
  hojeE(TERCA);
  [ana, bia] = [await novaPessoa(), await novaPessoa()];
});
afterAll(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await admin.query("delete from edital.contas where email like $1", [`%${DOMINIO}`]);
  await Promise.all([admin.end(), obterBanco().$client.end()]);
});

const ROTAS: [string, Rota, unknown?][] = [
  ["ver o edital", ver],
  ["editar", editar, { versao: 1, dados: dadosDeTeste({ soOMaisImportante: true }) }],
  ["apagar", apagar],
  ["ver o plano", verPlano],
  ["montar", montar],
  ["marcar", anotar, { acao: "marcar", tarefas: ["estudo:t:m0-0:1"] }],
  ["marcar antigas", anotar, { acao: "marcar_antigas", tarefas: ["estudo:t:m0-0:1"] }],
  ["desmarcar", anotar, { acao: "desmarcar", tarefas: ["estudo:t:m0-0:1"] }],
];

describe("caminho principal", () => {
  it("cria, lê, monta, marca, desmarca, edita, lista e apaga", async () => {
    const id = await novoEdital(ana);
    expect((await pedir(ana, ver, { id })).corpo).toEqual({ id, situacao: "pronto", versao: 1, inicio: null, dados: dadosDeTeste() });
    expect(await plano(ana, id)).toEqual({ versao: 1, hoje: TERCA, inicio: null, plano: null, feitas: [] });

    const montado = await plano(ana, id, montar);
    expect(montado).toMatchObject({ inicio: TERCA, feitas: [], plano: { situacao: "cabe", mudanca: null } });
    const [primeira = "", segunda = ""] = noDia(montado, TERCA);
    const marcado = await marcar(ana, id, [primeira]);
    expect(marcado.status).toBe(200);
    expect(marcado.corpo).toMatchObject({ feitas: [primeira] });
    expect(await linhas(id)).toEqual([{ tarefa: primeira, data: TERCA, minutos: 60, usuario_id: ana.id }]);
    // Marcar uma não troca as outras do dia.
    expect(noDia(await plano(ana, id), TERCA).sort()).toEqual([primeira, segunda].sort());

    hojeE("2027-01-13");
    // Montar de novo não muda o começo.
    expect((await plano(ana, id, montar)).inicio).toBe(TERCA);
    const atrasado = await plano(ana, id);
    expect(atrasado.plano?.mudanca?.diasAbertos.map((d) => [d.data, d.tarefas.map((t) => t.id)])).toEqual([[TERCA, [segunda]]]);
    expect((await marcar(ana, id, [segunda], "marcar_antigas")).status).toBe(200);
    expect((await linhas(id)).map((l) => l.data)).toEqual([TERCA, TERCA]);
    expect((await marcar(ana, id, [segunda], "desmarcar")).corpo).toMatchObject({ feitas: [primeira] });

    const dados = dadosDeTeste({ minutosPorDia: { dom: 0, seg: 60, ter: 60, qua: 60, qui: 60, sex: 60, sab: 60 } });
    expect((await pedir(ana, editar, { id, corpo: { versao: 1, dados } })).corpo).toEqual({ id, versao: 2 });
    expect((await plano(ana, id)).plano?.mudanca?.minutos).not.toBeNull();
    // A segunda mudança do dia não apaga o "antes" da primeira.
    await pedir(ana, editar, { id, corpo: { versao: 2, dados: { ...dados, minutosPorDia: { ...dados.minutosPorDia, sab: 90 } } } });
    const { rows } = await admin.query("select dados_antes -> 'minutosPorDia' as antes, mudou_em::text from edital.editais where id = $1", [id]);
    expect(rows).toEqual([{ antes: dadosDeTeste().minutosPorDia, mudou_em: "2027-01-13" }]);

    expect((await pedir(ana, listar)).corpo).toMatchObject({ editais: [{ id, situacao: "pronto", versao: 3, inicio: TERCA, orgao: "Prefeitura Fictícia", cargo: "Cargo Fictício", prova: "2027-06-20" }] });
    expect((await pedir(ana, apagar, { id })).status).toBe(204);
    expect((await pedir(ana, listar)).corpo).toEqual({ editais: [] });
    expect(await linhas(id)).toEqual([]);
  });

  it("corrigir só um nome não conta como mudança no plano", async () => {
    const id = await novoEdital(ana);
    await plano(ana, id, montar);
    const dados = structuredClone(dadosDeTeste());
    dados.orgao = { estado: "corrigido", valor: "Outro nome", pagina: 1 };
    await pedir(ana, editar, { id, corpo: { versao: 1, dados } });
    expect((await admin.query("select mudou_em from edital.editais where id = $1", [id])).rows).toEqual([{ mudou_em: null }]);
  });

  it("sem a data confirmada ou sem matéria, não monta", async () => {
    const semSim = dadosDeTeste();
    semSim.prova.confirmada = false;
    for (const dados of [semSim, dadosDeTeste({ materias: [] })]) {
      const r = await pedir(ana, montar, { id: await novoEdital(ana, dados) });
      expect([r.status, r.corpo]).toEqual([409, { erro: "plano_incompleto" }]);
    }
    const id = await novoEdital(ana);
    expect((await marcar(ana, id, ["estudo:t:m0-0:1"])).corpo).toEqual({ erro: "plano_incompleto" });
  });

  it("edital que ainda não foi lido aparece sem dados e sem plano", async () => {
    const id = randomUUID();
    await admin.query("insert into edital.editais (id, usuario_id) values ($1, $2)", [id, ana.id]);
    expect((await pedir(ana, ver, { id })).corpo).toMatchObject({ dados: null, versao: 0 });
    expect(await plano(ana, id)).toMatchObject({ plano: null });
    expect((await pedir(ana, montar, { id })).status).toBe(409);
  });

  it("hoje é o dia de São Paulo, ou o do fuso guardado", async () => {
    vi.setSystemTime(new Date("2027-01-13T03:30:00Z"));
    expect((await plano(ana, await novoEdital(ana))).hoje).toBe("2027-01-13");
    expect((await plano(ana, await novoEdital(ana, dadosDeTeste({ fuso: "America/Rio_Branco" })))).hoje).toBe(TERCA);
  });
});

describe("acesso cruzado", () => {
  it.each(ROTAS)("%s: o edital de outra pessoa responde igual ao que não existe, e nada muda", async (_nome, rota, corpo) => {
    const id = await novoEdital(bia);
    const [tarefa = ""] = noDia(await plano(bia, id, montar), TERCA);
    await marcar(bia, id, [tarefa]);
    const antes = [await noBanco(id), await linhas(id)];
    const cruzado = await pedir(ana, rota, { id, corpo });
    expect([cruzado.status, cruzado.corpo]).toEqual([404, { erro: "nao_encontrado" }]);
    for (const outro of [randomUUID(), "nao-e-uuid", "' or 1=1 --"]) {
      const nada = await pedir(ana, rota, { id: outro, corpo });
      expect([nada.status, nada.texto, [...nada.cabecalhos]]).toEqual([cruzado.status, cruzado.texto, [...cruzado.cabecalhos]]);
    }
    expect([await noBanco(id), await linhas(id)]).toEqual(antes);
  });

  it("a lista só tem o que é da pessoa", async () => {
    await novoEdital(bia);
    const id = await novoEdital(ana);
    expect(((await pedir(ana, listar)).corpo as unknown as { editais: { id: string }[] }).editais.map((e) => e.id)).toEqual([id]);
  });

  it.each(["usuarioId", "usuario_id", "id"])("%s no corpo é recusado: a dona sai da sessão", async (campo) => {
    const id = await novoEdital(ana);
    for (const [rota, corpo] of [[criar, { dados: dadosDeTeste() }], [editar, { versao: 1, dados: dadosDeTeste() }], [anotar, { acao: "marcar", tarefas: ["x"] }]] as const) {
      expect((await pedir(ana, rota, { id, corpo: { ...corpo, [campo]: bia.id } })).corpo.erro).toBe("dados_invalidos");
    }
    expect((await pedir(bia, listar)).corpo).toEqual({ editais: [] });
  });

  it.each([...ROTAS, ["listar", listar], ["criar", criar, { dados: dadosDeTeste() }], ["exportar", exportar]] as typeof ROTAS)(
    "%s: sem sessão ou com sessão inventada, 401 e sem cache",
    async (_nome, rota, corpo) => {
      const id = await novoEdital(bia);
      for (const quem of [null, { ...bia, sessao: novoToken() }]) {
        const r = await pedir(quem, rota, { id, corpo });
        expect([r.status, r.corpo, r.cabecalhos.get("cache-control")]).toEqual([401, { erro: "sem_sessao" }, "no-store"]);
      }
    },
  );
});

describe("pedido", () => {
  const ESCRITAS = ROTAS.filter(([, rota]) => rota !== ver && rota !== verPlano);
  it.each(ESCRITAS)("%s: exige a origem do site", async (_nome, rota, corpo) => {
    const id = await novoEdital(ana);
    for (const origin of ["https://outro.exemplo.test", "null", ""]) {
      expect((await pedir(ana, rota, { id, corpo, cabecalhos: { origin } })).corpo.erro).toBe("origem_recusada");
    }
    expect((await noBanco(id)).versao).toBe(1);
  });

  it("recusa outro tipo, JSON quebrado e corpo grande, mesmo com sessão", async () => {
    const id = await novoEdital(ana);
    expect((await pedir(ana, editar, { id, corpo: "{}", cabecalhos: { "content-type": "text/plain" } })).status).toBe(415);
    expect((await pedir(ana, editar, { id, corpo: "{" })).status).toBe(400);
    expect((await pedir(ana, criar, { corpo: JSON.stringify({ dados: "a".repeat(LIMITES.corpoDosDados) }) })).status).toBe(413);
    expect((await pedir(ana, anotar, { id, corpo: JSON.stringify({ x: "a".repeat(64 * 1024) }) })).status).toBe(413);
  });

  it("sem sessão, o corpo nem é lido", async () => {
    expect((await pedir(null, criar, { corpo: "{" })).status).toBe(401);
  });

  it("o erro diz onde, sem repetir o texto, e texto com SQL é só texto", async () => {
    const ruim = structuredClone(dadosDeTeste()) as unknown as { materias: { peso: unknown }[] };
    (ruim.materias[1] as { peso: unknown }).peso = SEGREDO;
    const r = await pedir(ana, criar, { corpo: { dados: ruim } });
    expect(r.status).toBe(400);
    expect(r.corpo).toMatchObject({ erro: "dados_invalidos", problemas: [{ caminho: "dados.materias.1.peso" }] });
    expect(r.texto).not.toContain(SEGREDO);

    const nome = `'); drop table edital.progresso; -- $1 \${x} <script> ${SEGREDO}`;
    const dados = dadosDeTeste({ orgao: { estado: "encontrado", valor: nome, pagina: 1 } });
    const id = await novoEdital(ana, dados);
    expect((await pedir(ana, ver, { id })).corpo.dados).toEqual(dados);
    expect((await pedir(ana, listar)).corpo).toMatchObject({ editais: [{ orgao: nome }] });
  });
});

describe("dois aparelhos ao mesmo tempo", () => {
  it("marcar tarefas diferentes guarda todas, e a mesma tarefa conta uma vez", async () => {
    const id = await novoEdital(ana, dadosDeTeste({ minutosPorDia: { dom: 0, seg: 240, ter: 480, qua: 240, qui: 240, sex: 240, sab: 240 } }));
    const tarefas = noDia(await plano(ana, id, montar), TERCA);
    expect(tarefas.length).toBeGreaterThan(5);
    const respostas = await Promise.all([...tarefas, ...tarefas, ...tarefas].map((t) => marcar(ana, id, [t])));
    expect(new Set(respostas.map((r) => r.status))).toEqual(new Set([200]));
    expect((await linhas(id)).map((l) => l.tarefa)).toEqual([...tarefas].sort());
    expect((await plano(ana, id)).feitas.sort()).toEqual([...tarefas].sort());
  });

  it("desmarcar é repetível e não apaga o que o outro marcou", async () => {
    const id = await novoEdital(ana);
    const [um = "", dois = ""] = noDia(await plano(ana, id, montar), TERCA);
    await marcar(ana, id, [um]);
    const r = await Promise.all([marcar(ana, id, [um], "desmarcar"), marcar(ana, id, [um], "desmarcar"), marcar(ana, id, [dois])]);
    expect(r.map((x) => x.status)).toEqual([200, 200, 200]);
    expect((await linhas(id)).map((l) => l.tarefa)).toEqual([dois]);
  });

  it("tarefa inventada ou de outro dia não entra, nem junto com uma certa", async () => {
    const id = await novoEdital(ana);
    const p = await plano(ana, id, montar);
    const [certa = ""] = noDia(p, TERCA);
    const [amanha = ""] = noDia(p, "2027-01-13");
    for (const errada of ["estudo:t:inventado:1", amanha]) {
      expect((await marcar(ana, id, [certa, errada])).corpo).toEqual({ erro: "tarefa_fora_do_plano" });
    }
    expect(await linhas(id)).toEqual([]);
  });

  it("editar: só um dos pedidos simultâneos vence, e os outros sabem a versão nova", async () => {
    const id = await novoEdital(ana);
    const horas = [30, 60, 90, 120, 150, 180];
    const pedidos = await Promise.all(horas.map((seg) => pedir(ana, editar, { id, corpo: { versao: 1, dados: dadosDeTeste({ minutosPorDia: { ...dadosDeTeste().minutosPorDia, seg } }) } })));
    expect(pedidos.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409, 409]);
    for (const r of pedidos.filter((x) => x.status === 409)) expect(r.corpo).toEqual({ erro: "versao_antiga", versao: 2 });
    const vencedor = horas[pedidos.findIndex((r) => r.status === 200)];
    expect((await noBanco(id)).dados.minutosPorDia.seg).toBe(vencedor);
  });

  it("apagar o edital enquanto o outro marca não deixa progresso solto", async () => {
    const id = await novoEdital(ana);
    const tarefas = noDia(await plano(ana, id, montar), TERCA);
    const r = await Promise.all([...tarefas.map((t) => marcar(ana, id, [t])), pedir(ana, apagar, { id })]);
    expect(r.at(-1)?.status).toBe(204);
    for (const x of r.slice(0, -1)) expect([200, 404]).toContain(x.status);
    expect(await linhas(id)).toEqual([]);
  });
});

describe("limites", () => {
  it("editais por conta, mesmo com pedidos juntos, e sem afetar outra pessoa", async () => {
    const r = await Promise.all(Array.from({ length: LIMITES.editais + 5 }, () => pedir(ana, criar, { corpo: { dados: dadosDeTeste() } })));
    expect(r.filter((x) => x.status === 201)).toHaveLength(LIMITES.editais);
    expect(r.filter((x) => x.corpo.erro === "limite_atingido")).toHaveLength(5);
    expect((await pedir(bia, criar, { corpo: { dados: dadosDeTeste() } })).status).toBe(201);
  });

  it("registros de progresso por conta, somando os editais", async () => {
    const [id, outro] = [await novoEdital(ana), await novoEdital(ana)];
    const [um = "", dois = ""] = noDia(await plano(ana, id, montar), TERCA);
    await admin.query(
      `insert into edital.progresso (edital_id, usuario_id, tarefa, data, minutos, terminou_assunto, tipo, materia, assunto)
       select $1, $2, 't' || n, '2027-01-12', 1, false, 'estudo', 'm', 'a' from generate_series(1, $3::int) n`,
      [outro, ana.id, LIMITES.progresso - 1],
    );
    expect((await marcar(ana, id, [um])).status).toBe(200);
    expect((await marcar(ana, id, [dois])).corpo).toEqual({ erro: "limite_atingido" });
    // Repetir o que já foi marcado continua valendo.
    expect((await marcar(ana, id, [um])).status).toBe(200);
  });

  it("tarefas por pedido", async () => {
    const id = await novoEdital(ana);
    expect((await marcar(ana, id, Array.from({ length: LIMITES.tarefasPorPedido + 1 }, (_, i) => `t${i}`))).status).toBe(400);
  });

  it.each([
    ["gravar", "editar", editar, { versao: 9, dados: null }],
    ["calcular", "marcar", anotar, { acao: "marcar", tarefas: ["x"] }],
    ["calcular", "ver o plano", verPlano, undefined],
    ["exportar", "exportar", exportar, undefined],
  ] as [keyof Pick<typeof LIMITES, "gravar" | "calcular" | "exportar">, string, Rota, unknown][])("pedidos de %s: %s", async (nome, _rota, rota, corpo) => {
    const id = await novoEdital(ana);
    const encher = (quem: Pessoa) =>
      admin.query(
        "insert into edital.tentativas values ($1, $2, now() + interval '10 minutes') on conflict (chave) do update set quantidade = excluded.quantidade",
        [createHash("sha256").update(`editais:${nome}:${quem.id}`).digest(), LIMITES[nome].conta - 1],
      );
    await encher(ana);
    expect((await pedir(ana, rota, { id, corpo })).status).not.toBe(429);
    const cheio = await pedir(ana, rota, { id, corpo });
    expect([cheio.status, cheio.corpo]).toEqual([429, { erro: "muitas_tentativas" }]);
    expect(Number(cheio.cabecalhos.get("retry-after"))).toBeGreaterThan(0);
    expect((await pedir(bia, rota, { id, corpo })).status).not.toBe(429);
  });

  it("o maior edital aceito é guardado, e o plano dele abre", async () => {
    const id = await novoEdital(ana, dadosDeTeste({}, { materias: LIMITES.materias, assuntos: LIMITES.assuntos / LIMITES.materias }));
    const inicio = performance.now();
    expect((await plano(ana, id, montar)).plano?.totalDeAssuntos).toBe(LIMITES.assuntos);
    process.stdout.write(`plano com ${LIMITES.assuntos} assuntos: ${(performance.now() - inicio).toFixed(0)} ms\n`);
  });
});

describe("exportar e excluir", () => {
  it("exporta tudo da pessoa e nada das outras, sem hash", async () => {
    const [id, daBia] = [await novoEdital(ana), await novoEdital(bia, dadosDeTeste({ orgao: { estado: "encontrado", valor: "Só da Bia", pagina: 1 } }))];
    for (const [quem, e] of [[ana, id], [bia, daBia]] as const) await marcar(quem, e, noDia(await plano(quem, e, montar), TERCA));
    const r = await pedir(ana, exportar);
    expect(r.status).toBe(200);
    expect(r.cabecalhos.get("content-disposition")).toContain("attachment");
    expect(r.corpo).toMatchObject({
      conta: { email: ana.email, criadaEm: expect.stringMatching(/^\d{4}-.*Z$/) },
      editais: [{ id, inicio: TERCA, dados: dadosDeTeste(), progresso: [{ data: TERCA }, { data: TERCA }] }],
    });
    for (const alheio of [bia.id, bia.email, daBia, "Só da Bia", "argon2", ana.sessao]) expect(r.texto).not.toContain(alheio);
  });

  it("excluir pede a senha atual e apaga tudo da pessoa, e só dela", async () => {
    const [id, daBia] = [await novoEdital(ana), await novoEdital(bia)];
    for (const [quem, e] of [[ana, id], [bia, daBia]] as const) await marcar(quem, e, noDia(await plano(quem, e, montar), TERCA));
    const errada = await pedir(ana, excluir, { corpo: { senhaAtual: "senha errada mesmo" } });
    expect([errada.status, errada.corpo]).toEqual([403, { erro: "senha_atual_incorreta" }]);
    expect((await pedir(ana, excluir, { corpo: {} })).status).toBe(400);
    expect((await pedir(ana, excluir, { corpo: { senhaAtual: SENHA }, cabecalhos: { origin: "https://outro.exemplo.test" } })).status).toBe(403);
    expect((await pedir(null, excluir, { corpo: { senhaAtual: SENHA } })).status).toBe(401);
    expect(await linhas(id)).toHaveLength(2);

    const certa = await pedir(ana, excluir, { corpo: { senhaAtual: SENHA } });
    expect(certa.status).toBe(204);
    expect(certa.cabecalhos.getSetCookie().map((c) => /^(__Host-\w+)=;.*Max-Age=0/.exec(c)?.[1])).toEqual(["__Host-sessao", "__Host-aparelho"]);
    const { rows } = await admin.query<{ tabela: string }>(
      "select c.relname as tabela from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'usuario_id' where c.relnamespace = 'edital'::regnamespace and c.relkind = 'r'",
    );
    expect(rows.length).toBeGreaterThanOrEqual(5);
    for (const { tabela } of rows) expect((await admin.query(`select 1 from edital.${tabela} where usuario_id = $1`, [ana.id])).rowCount, tabela).toBe(0);
    expect((await admin.query("select 1 from edital.contas where id = $1", [ana.id])).rowCount).toBe(0);
    expect((await pedir(ana, listar)).status).toBe(401);
    expect(await linhas(daBia)).toHaveLength(2);
  });

  it("excluir divide com a troca de senha o limite de 10 erros por sessão", async () => {
    await admin.query("insert into edital.tentativas values ($1, 9, now() + interval '10 minutes')", [createHash("sha256").update(`trocar:sessao:${ana.sessao}`).digest()]);
    expect((await pedir(ana, excluir, { corpo: { senhaAtual: "senha errada mesmo" } })).status).toBe(403);
    expect((await pedir(ana, excluir, { corpo: { senhaAtual: SENHA } })).status).toBe(429);
  });

  it("gravar enquanto a conta é excluída não dá erro 500 nem deixa sobra", async () => {
    const pedidos = await Promise.all([pedir(ana, excluir, { corpo: { senhaAtual: SENHA } }), ...Array.from({ length: 8 }, () => pedir(ana, criar, { corpo: { dados: dadosDeTeste() } }))]);
    expect(pedidos[0]?.status).toBe(204);
    for (const r of pedidos.slice(1)) expect([201, 401, 404]).toContain(r.status);
    expect((await admin.query("select 1 from edital.editais where usuario_id = $1", [ana.id])).rowCount).toBe(0);
  });
});

it("nada do que passou por aqui foi para o log, nem quando o banco falha", async () => {
  const id = await novoEdital(ana, dadosDeTeste({ orgao: { estado: "encontrado", valor: SEGREDO, pagina: 1 } }));
  // Guardado em um formato que o código não conhece: vira erro 500, só com o nome do erro.
  await admin.query("update edital.editais set dados = dados || '{\"formato\": 99}' where id = $1", [id]);
  const r = await pedir(ana, ver, { id });
  expect([r.status, r.corpo]).toEqual([500, { erro: "erro_interno" }]);
  expect(log.length).toBeGreaterThan(0);
  expect(JSON.stringify(log.map((l) => l.map((x) => (x instanceof Error ? resumirErro(x) + x.message : x))))).not.toMatch(new RegExp(`${SEGREDO}|${DOMINIO}|${SENHA}|Fictíci`));
});
