import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { aguardarLeitor } from "./leitor.ts";

let respostas: number[] = [];
const servidor = createServer((_, resposta) => {
  resposta.writeHead(respostas.shift() ?? 503).end();
});
let url = "";

beforeEach(async () => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterEach(async () => {
  vi.restoreAllMocks();
  servidor.closeAllConnections();
  servidor.close();
  await once(servidor, "close");
});

test("tenta de novo até o leitor responder", async () => {
  respostas = [503, 503, 200, 200];
  await aguardarLeitor(url, new AbortController().signal, 1);
  expect(respostas).toEqual([200]);
});

test("desiste com erro quando o leitor nunca responde", async () => {
  respostas = [];
  await expect(aguardarLeitor(url, new AbortController().signal, 1)).rejects.toThrow("não respondeu");
});

test("para de esperar quando o sinal aborta", async () => {
  respostas = [];
  const parar = new AbortController();
  const espera = aguardarLeitor(url, parar.signal, 60_000);
  setTimeout(() => parar.abort(), 20);
  await expect(espera).rejects.toThrow();
});
