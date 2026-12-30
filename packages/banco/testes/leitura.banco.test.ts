import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { criarBanco } from "../src/banco.ts";
import { FALHAS_DA_LEITURA } from "../src/esquema.ts";
import { FILA_LEITURA, FILA_LEITURA_FALHOU } from "../src/fila.ts";
import { caminhoDaParte, caminhoDoPdf, limparLeituras } from "../src/pdfs.ts";
import { abrirPool, apagarContas, codigoDe, comContexto, criarContas, SEM_PERMISSAO, url } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
const app = abrirPool("URL_BANCO_APP");
const worker = abrirPool("URL_BANCO_WORKER");
const [ana, bia] = [randomUUID(), randomUUID()];

async function novoEdital(dono: string, { situacao = "recebido", idade = "0 hours", dados = false } = {}): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(
    "insert into edital.editais (usuario_id, situacao, criado_em, dados, versao) values ($1, $2, now() - $3::interval, $4, $5) returning id",
    [dono, situacao, idade, dados ? { formato: 1 } : null, dados ? 1 : 0],
  );
  return rows[0]?.id ?? "";
}
const gravarPagina = (edital: string, dono: string, texto = "x"): [string, string[]] => [
  "insert into edital.paginas (edital_id, usuario_id, numero, origem, texto) values ($1, $2, 1, 'texto', $3)",
  [edital, dono, texto],
];
const situacaoDe = async (id: string) => (await admin.query("select situacao, falha from edital.editais where id = $1", [id])).rows[0];

beforeAll(() => criarContas(admin, [ana, bia]));
afterEach(() => admin.query("delete from edital.editais where usuario_id in ($1, $2)", [ana, bia]));
afterAll(async () => {
  await apagarContas(admin, [ana, bia]);
  await Promise.all([admin.end(), app.end(), worker.end()]);
});

describe("texto das páginas e envios: isolamento direto no banco", () => {
  let daAna: string;
  let daBia: string;
  beforeEach(async () => {
    [daAna, daBia] = [await novoEdital(ana), await novoEdital(bia)];
    await admin.query(...gravarPagina(daAna, ana));
    await admin.query(...gravarPagina(daBia, bia));
    await admin.query("delete from edital.envios where usuario_id in ($1, $2)", [ana, bia]);
    await admin.query("insert into edital.envios (edital_id, usuario_id) values ($1, $2), ($3, $4)", [daAna, ana, daBia, bia]);
  });

  it("o app lê só as da própria conta, e nada sem contexto", async () => {
    for (const tabela of ["paginas", "envios"]) {
      const ver = (quem: string | null) => comContexto(app, quem, (c) => c.query(`select edital_id from edital.${tabela}`)).then((r) => r.rows);
      expect(await ver(ana), tabela).toEqual([{ edital_id: daAna }]);
      expect(await ver(null), tabela).toEqual([]);
      expect(await ver(""), tabela).toEqual([]);
    }
  });

  it.each([
    ["gravar texto", "insert into edital.paginas (edital_id, usuario_id, numero, origem, texto) values ($1, $2, 2, 'texto', 'x')"],
    ["mudar texto", "update edital.paginas set texto = 'x' where edital_id = $1 and usuario_id = $2"],
    ["apagar texto", "delete from edital.paginas where edital_id = $1 and usuario_id = $2"],
    ["apagar um envio, que zeraria o limite do dia", "delete from edital.envios where edital_id = $1 and usuario_id = $2"],
    ["mudar um envio", "update edital.envios set enviado_em = '2000-01-01' where edital_id = $1 and usuario_id = $2"],
  ])("o app não consegue %s nem na própria conta", async (_caso, comando) => {
    expect(await codigoDe(comContexto(app, ana, (c) => c.query(comando, [daAna, ana])))).toBe(SEM_PERMISSAO);
  });

  it.each([
    ["ler texto", "select texto from edital.paginas"],
    ["mudar texto", "update edital.paginas set texto = 'x'"],
    ["apagar texto", "delete from edital.paginas"],
    ["ler envios", "select * from edital.envios"],
    ["ler os dados da pessoa", "select dados from edital.editais"],
    ["apagar edital", "delete from edital.editais"],
    ["criar edital", "insert into edital.editais (usuario_id) values (current_setting('app.usuario_id')::uuid)"],
  ])("o worker não consegue %s", async (_caso, comando) => {
    expect(await codigoDe(comContexto(worker, ana, (c) => c.query(comando)))).toBe(SEM_PERMISSAO);
  });

  it("o worker só grava texto no edital da conta do contexto", async () => {
    const novo = await novoEdital(ana);
    const gravar = (quem: string | null, edital: string, dono: string) => codigoDe(comContexto(worker, quem, (c) => c.query(...gravarPagina(edital, dono))));
    expect(await gravar(ana, novo, ana)).toBe("sem erro");
    const outro = await novoEdital(bia);
    expect(await gravar(ana, outro, bia)).toBe(SEM_PERMISSAO);
    expect(await gravar(null, outro, bia)).toBe(SEM_PERMISSAO);
    // Com o próprio dono e o edital de outra pessoa, a chave composta não acha o edital.
    expect(await gravar(ana, outro, ana)).toBe("23503");
  });

  it("o worker não marca falha no edital de outra conta", async () => {
    await comContexto(worker, ana, (c) => c.query("update edital.editais set situacao = 'falhou', falha = 'corrompido'"));
    expect([await situacaoDe(daAna), await situacaoDe(daBia)]).toEqual([{ situacao: "falhou", falha: "corrompido" }, { situacao: "recebido", falha: null }]);
  });

  it("apagar o edital leva o texto e deixa o envio na conta do dia", async () => {
    await comContexto(app, ana, (c) => c.query("delete from edital.editais"));
    expect((await admin.query("select 1 from edital.paginas where edital_id = $1", [daAna])).rowCount).toBe(0);
    expect((await admin.query("select 1 from edital.envios where edital_id = $1", [daAna])).rowCount).toBe(1);
    expect((await admin.query("select 1 from edital.paginas where edital_id = $1", [daBia])).rowCount).toBe(1);
  });
});

describe("o que o banco recusa", () => {
  it("falha fora da lista, falha sem ter falhado e página grande demais", async () => {
    const id = await novoEdital(ana);
    const mudar = (situacao: string, falha: string) => codigoDe(admin.query("update edital.editais set situacao = $2, falha = $3 where id = $1", [id, situacao, falha]));
    expect(await mudar("falhou", "texto do edital")).toBe("23514");
    expect(await mudar("pronto", "corrompido")).toBe("23514");
    for (const falha of FALHAS_DA_LEITURA) expect(await mudar("falhou", falha), falha).toBe("sem erro");
    expect(await codigoDe(admin.query(...gravarPagina(id, ana, "x".repeat(2 * 1024 * 1024 + 1))))).toBe("23514");
  });
});

describe("limpeza das leituras", () => {
  let pasta: string;
  beforeEach(async () => void (pasta = await mkdtemp(path.join(tmpdir(), "pdfs-"))));
  afterEach(() => rm(pasta, { recursive: true, force: true }));
  const rodar = async (onde: string | undefined) => {
    const { db, encerrar } = criarBanco(url("URL_BANCO_WORKER"));
    await limparLeituras(db, onde).finally(encerrar);
  };
  const velho = async (caminho: string, minutos = 20) => {
    await writeFile(caminho, "x");
    await utimes(caminho, Date.now() / 1000 - minutos * 60, Date.now() / 1000 - minutos * 60);
  };

  it("apaga o PDF que ninguém espera e deixa o que ainda será lido", async () => {
    const [naFila, lendo, pronto, falhou] = [await novoEdital(ana), await novoEdital(bia, { situacao: "processando" }), await novoEdital(ana, { situacao: "pronto" }), await novoEdital(bia, { situacao: "falhou" })];
    const [apagado, recente] = [randomUUID(), randomUUID()];
    for (const id of [naFila, lendo, pronto, falhou, apagado]) await velho(caminhoDoPdf(pasta, id));
    await velho(caminhoDaParte(pasta, randomUUID()));
    // Pode ser de um envio que ainda não chegou ao banco.
    await writeFile(caminhoDoPdf(pasta, recente), "x");
    await rodar(pasta);
    expect((await readdir(pasta)).sort()).toEqual([naFila, lendo, recente].map((id) => `${id}.pdf`).sort());
  });

  it("vence a leitura parada, apaga em 7 dias o que ninguém concluiu e não toca no que a pessoa concluiu", async () => {
    const parada = await novoEdital(ana, { situacao: "processando", idade: "24 hours" });
    const recente = await novoEdital(ana, { situacao: "processando", idade: "22 hours" });
    const lidoHoje = await novoEdital(ana, { situacao: "pronto", idade: "6 days" });
    const esquecido = await novoEdital(bia, { situacao: "pronto", idade: "8 days" });
    const concluido = await novoEdital(bia, { situacao: "pronto", idade: "300 days", dados: true });
    for (const [id, dono] of [[esquecido, bia], [concluido, bia], [lidoHoje, ana]] as const) await admin.query(...gravarPagina(id, dono));
    await admin.query("insert into edital.envios (edital_id, usuario_id, enviado_em) values ($1, $2, now() - interval '25 hours')", [esquecido, bia]);
    await rodar(undefined);
    expect(await situacaoDe(parada)).toEqual({ situacao: "falhou", falha: "tempo_esgotado" });
    expect(await situacaoDe(recente)).toEqual({ situacao: "processando", falha: null });
    expect(await situacaoDe(esquecido)).toBeUndefined();
    const { rows } = await admin.query("select edital_id from edital.paginas where usuario_id in ($1, $2)", [ana, bia]);
    expect(rows.map((r) => r.edital_id).sort()).toEqual([concluido, lidoHoje].sort());
    expect((await admin.query("select 1 from edital.envios where edital_id = $1", [esquecido])).rowCount).toBe(0);
  });

  it("o app não pode chamar, e a permissão especial não sobra depois da função", async () => {
    expect(await codigoDe(app.query("select edital.limpar_leituras('{}')"))).toBe(SEM_PERMISSAO);
    await novoEdital(ana);
    const { rows } = await worker.query("select edital.limpar_leituras('{}'), current_setting('app.limpeza', true) as ligada");
    expect(rows).toEqual([]);
    // Ligar a configuração não abre nada para o app nem para o worker: a política é só do dono.
    for (const pool of [app, worker]) {
      const conexao = await pool.connect();
      try {
        await conexao.query("begin");
        await conexao.query("select set_config('app.limpeza', '1', true)");
        expect((await conexao.query("select id from edital.editais")).rows).toEqual([]);
        await conexao.query("rollback");
      } finally {
        conexao.release();
      }
    }
  });
});

it("banco:migrar criou as filas com as opções do código", async () => {
  const { rows } = await admin.query("select name, retry_limit, retry_delay, expire_seconds, heartbeat_seconds, dead_letter from fila.queue where name in ($1, $2) order by 1", [FILA_LEITURA, FILA_LEITURA_FALHOU]);
  expect(rows).toEqual([
    { name: FILA_LEITURA, retry_limit: 5, retry_delay: 30, expire_seconds: 720, heartbeat_seconds: 30, dead_letter: FILA_LEITURA_FALHOU },
    { name: FILA_LEITURA_FALHOU, retry_limit: 10, retry_delay: 30, expire_seconds: expect.any(Number), heartbeat_seconds: null, dead_letter: null },
  ]);
});
