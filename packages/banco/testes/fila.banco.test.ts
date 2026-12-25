import { randomUUID } from "node:crypto";
import type { PgBoss } from "pg-boss";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { criarFila, FILA_VERIFICACAO as FILA } from "../src/fila.ts";
import { abrirPool, codigoDe, SEM_PERMISSAO, url } from "./ajudas.ts";

// O pg-boss não lança as falhas da manutenção: só avisa por este evento.
const errosDeFundo: unknown[] = [];

// Usa a configuração do produto: é para ela que as permissões foram dadas.
function abrirFila(conexao: string, papel: "publica" | "consome"): PgBoss {
  const fila = criarFila(conexao, papel);
  fila.on("error", (erro) => errosDeFundo.push(erro));
  return fila;
}

const admin = abrirPool("URL_BANCO_ADMIN");
const app = abrirPool("URL_BANCO_APP");
const filaDoApp = abrirFila(url("URL_BANCO_APP"), "publica");
const filaDoWorker = abrirFila(url("URL_BANCO_WORKER"), "consome");

beforeAll(async () => {
  await admin.query("delete from fila.job where name = $1", [FILA]);
  await filaDoApp.start();
  await filaDoWorker.start();
});

afterAll(async () => {
  await admin.query("delete from fila.job where name = $1", [FILA]);
  await Promise.all([filaDoApp.stop({ graceful: false }), filaDoWorker.stop({ graceful: false })]);
  await Promise.all([admin.end(), app.end()]);
});

describe("fila", () => {
  it("o schema da fila é do dono", async () => {
    const { rows } = await admin.query("select pg_get_userbyid(nspowner) as dono from pg_namespace where nspname = 'fila'");
    expect(rows).toEqual([{ dono: "edital_dono" }]);
  });

  it("o app publica e o worker consome e conclui", async () => {
    const marca = randomUUID();
    const id = await filaDoApp.send(FILA, { marca });
    expect(id).toEqual(expect.any(String));

    const [trabalho] = await filaDoWorker.fetch<{ marca: string }>(FILA);
    expect(trabalho?.data).toEqual({ marca });
    await filaDoWorker.complete(FILA, id as string);

    const { rows } = await admin.query("select state from fila.job where id = $1", [id]);
    expect(rows).toEqual([{ state: "completed" }]);
  });

  it("o worker repete o item que falhou", async () => {
    const id = await filaDoApp.send(FILA, {}, { retryLimit: 1, retryDelay: 0 });
    await filaDoWorker.fetch(FILA);
    await filaDoWorker.fail(FILA, id as string, { motivo: "de propósito" });
    const [repetido] = await filaDoWorker.fetch(FILA);
    expect(repetido?.id).toBe(id);
    await filaDoWorker.complete(FILA, id as string);
  });

  it("o worker tem permissão para a manutenção, que libera item preso", async () => {
    const id = await filaDoApp.send(FILA, {}, { expireInSeconds: 1, retryLimit: 0 });
    await filaDoWorker.fetch(FILA);
    // Faz o prazo e o intervalo entre manutenções vencerem sem esperar.
    await admin.query("update fila.job set started_on = started_on - interval '1 hour' where id = $1", [id]);
    await admin.query("update fila.queue set monitor_claim_on = null, monitor_on = null, maintain_on = null");
    errosDeFundo.length = 0;
    await filaDoWorker.supervise();
    expect(errosDeFundo).toEqual([]);
    const { rows } = await admin.query("select state from fila.job where id = $1", [id]);
    expect(rows).toEqual([{ state: "failed" }]);
  });

  it("o app não consome da fila", async () => {
    const id = await filaDoApp.send(FILA, { marca: "do worker" });
    expect(await codigoDe(filaDoApp.fetch(FILA))).toBe(SEM_PERMISSAO);
    const { rows } = await admin.query("select state from fila.job where id = $1", [id]);
    expect(rows).toEqual([{ state: "created" }]);
  });

  it.each([
    ["ler o conteúdo", "select data from fila.job"],
    ["alterar", "update fila.job set state = 'completed'"],
    ["apagar", "delete from fila.job"],
    ["ler o resultado", "select output from fila.job"],
  ])("o app não consegue %s dos itens da fila", async (_caso, comando) => {
    expect(await codigoDe(app.query(comando))).toBe(SEM_PERMISSAO);
  });
});
