import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { comUsuario, criarBanco } from "../src/banco.ts";
import { adiantarQuemEsperou, criarFila, ESPERA_MAXIMA_S, FILA_LEITURA, pedirLeitura, pedirOcr, type ItemDeLeitura } from "../src/fila.ts";
import { abrirPool, apagarContas, criarContas, url } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
const { db, encerrar } = criarBanco(url("URL_BANCO_WORKER"));
const { db: dbDoApp, encerrar: fecharApp } = criarBanco(url("URL_BANCO_APP"));
const [filaDoWorker, filaDoApp] = [criarFila(url("URL_BANCO_WORKER"), "consome"), criarFila(url("URL_BANCO_APP"), "publica")];
const [ana, bia, caio] = [randomUUID(), randomUUID(), randomUUID()];
const NOMES = new Map<string, string>([[ana, "ana"], [bia, "bia"], [caio, "caio"]]);
const esvaziar = () => admin.query("delete from fila.job where name = $1", [FILA_LEITURA]);

beforeAll(async () => {
  for (const fila of [filaDoWorker, filaDoApp]) fila.on("error", () => undefined);
  await criarContas(admin, [ana, bia, caio]);
  await Promise.all([filaDoWorker.start(), filaDoApp.start()]);
});
beforeEach(esvaziar);
afterAll(async () => {
  await esvaziar();
  await apagarContas(admin, [ana, bia, caio]);
  await Promise.all([filaDoWorker.stop({ graceful: false }), filaDoApp.stop({ graceful: false })]);
  await Promise.all([admin.end(), encerrar(), fecharApp()]);
});

const item = (usuario: string): ItemDeLeitura => ({ edital: randomUUID(), usuario });
const ocr = (i: ItemDeLeitura) => pedirOcr(filaDoWorker, db, i);
const texto = (i: ItemDeLeitura, enviados = 0) => comUsuario(dbDoApp, i.usuario, (tx) => pedirLeitura(filaDoApp, tx, i, enviados));
/** Pega o próximo da fila, sem encerrar. */
const proximo = async () => {
  const [job] = await filaDoWorker.fetch<ItemDeLeitura>(FILA_LEITURA);
  return job && { id: job.id, quem: `${NOMES.get(job.data.usuario)}${job.data.ocr ? " ocr" : ""}` };
};
const todos = async () => {
  const ordem: string[] = [];
  for (let p = await proximo(); p; p = await proximo()) ordem.push(p.quem);
  return ordem;
};
const envelhecer = (edital: string, segundos: number) =>
  admin.query("update fila.job set created_on = now() - make_interval(secs => $2) where data ->> 'edital' = $1", [edital, segundos]);

describe("ordem da fila de leitura", () => {
  it("no OCR, quem já teve mais nas últimas 24 horas fica atrás", async () => {
    const antigos = [item(ana), item(ana), item(bia)];
    for (const i of antigos) await ocr(i);
    expect(await todos()).toHaveLength(3);
    for (const i of antigos) await filaDoWorker.complete(FILA_LEITURA, i.edital);
    // Fora do prazo, não conta mais.
    await ocr(item(ana));
    await ocr(item(bia));
    await ocr(item(caio));
    expect(await todos()).toEqual(["caio ocr", "bia ocr", "ana ocr"]);
    await admin.query("update fila.job set created_on = created_on - interval '25 hours' where data ->> 'usuario' = $1", [ana]);
    await ocr(item(bia));
    await ocr(item(ana));
    expect(await todos()).toEqual(["ana ocr", "bia ocr"]);
  });
  it("na primeira passagem, quem enviou menos sai antes, e todos saem antes do OCR", async () => {
    await ocr(item(caio));
    await texto(item(ana), 4);
    await texto(item(bia));
    expect(await todos()).toEqual(["bia", "ana", "caio ocr"]);
  });
  it("quem espera há muito tempo é adiantado, um por vez, do mais antigo", async () => {
    const [velho, maisVelho] = [item(ana), item(bia)];
    await ocr(velho);
    await ocr(maisVelho);
    await envelhecer(velho.edital, ESPERA_MAXIMA_S - 60);
    expect(await adiantarQuemEsperou(db)).toBeUndefined();
    await envelhecer(velho.edital, ESPERA_MAXIMA_S + 60);
    await envelhecer(maisVelho.edital, ESPERA_MAXIMA_S + 120);
    await texto(item(caio));
    expect(await adiantarQuemEsperou(db)).toBe(maisVelho.edital);
    expect(await adiantarQuemEsperou(db), "enquanto ele não sai, não adianta outro").toBe(maisVelho.edital);
    expect(await todos()).toEqual(["bia ocr", "caio", "ana ocr"]);
    expect(await adiantarQuemEsperou(db)).toBeUndefined();
  });
});

describe("pedir o OCR", () => {
  it("repetir não cria outro, e diz se ficou um item à espera", async () => {
    const i = item(ana);
    expect([await ocr(i), await ocr(i)]).toEqual([true, true]);
    expect(await todos()).toEqual(["ana ocr"]);
    expect(await ocr(i), "sendo lido").toBe(true);
    await filaDoWorker.complete(FILA_LEITURA, i.edital);
    expect(await ocr(i), "já acabou").toBe(false);
  });
  it("item que não é o OCR deste edital e desta conta não serve", async () => {
    for (const data of [{ usuario: bia, ocr: true }, { usuario: ana }]) {
      const i = item(ana);
      await filaDoWorker.send(FILA_LEITURA, { edital: i.edital, ...data }, { id: i.edital });
      expect(await ocr(i)).toBe(false);
    }
  });
});
