import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { criarServidor } from "./servidor.ts";

const servidor = criarServidor();
let base = "";

beforeAll(async () => {
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => {
  servidor.close();
});

test("GET /saude responde ok", async () => {
  const resposta = await fetch(`${base}/saude`);
  expect(resposta.status).toBe(200);
  expect(await resposta.json()).toEqual({ situacao: "ok" });
});

test.each([
  ["GET", "/"],
  ["GET", "/saude/outra"],
  ["POST", "/saude"],
])("%s %s responde 404", async (method, caminho) => {
  const resposta = await fetch(`${base}${caminho}`, { method });
  expect(resposta.status).toBe(404);
});
