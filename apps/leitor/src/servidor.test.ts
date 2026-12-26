import { execFile } from "node:child_process";
import { once } from "node:events";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as esperar } from "node:timers/promises";
import { promisify } from "node:util";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { criarServidor, lerNumeros } from "./servidor.ts";

const servidor = criarServidor();
let base = "";

beforeAll(async () => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => {
  vi.restoreAllMocks();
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

test.each(["/extrair", "/paginas?numeros=1"])("POST %s recusa outro tipo de conteúdo", async (caminho) => {
  const resposta = await fetch(`${base}${caminho}`, { method: "POST", body: "%PDF-", headers: { "content-type": "text/plain" } });
  expect([resposta.status, await resposta.json()]).toEqual([415, { erro: "nao_e_pdf" }]);
});

test("cliente que não envia o corpo perde a vaga no prazo de recebimento, e a saúde segue ok", async () => {
  const lento = criarServidor({ tempoRecebimentoMs: 300 });
  lento.listen(0, "127.0.0.1");
  await once(lento, "listening");
  const porta = (lento.address() as AddressInfo).port;
  const enviar = () =>
    new Promise<[number | undefined, string]>((resolver, rejeitar) => {
      const pedido = request({ host: "127.0.0.1", port: porta, path: "/extrair", method: "POST", agent: false });
      pedido.setHeader("content-type", "application/pdf").setHeader("content-length", 1_000).on("error", rejeitar);
      pedido.on("response", (r) => {
        let texto = "";
        r.on("data", (d) => (texto += d)).on("end", () => {
          pedido.destroy();
          resolver([r.statusCode, texto]);
        });
      });
      pedido.write("%PDF-1.7\n");
    });

  try {
    const primeiro = enviar();
    await esperar(100);
    expect(await enviar()).toEqual([503, '{"erro":"ocupado"}']);
    expect((await fetch(`http://127.0.0.1:${porta}/saude`)).status).toBe(200);
    expect(await primeiro).toEqual([504, '{"erro":"tempo_esgotado"}']);
    expect(await enviar()).toEqual([504, '{"erro":"tempo_esgotado"}']);
  } finally {
    lento.closeAllConnections();
    lento.close();
  }
});

// Em outro processo, porque a perda da resposta depende de cliente e servidor andarem ao mesmo tempo.
const CLIENTE = `
  const { request } = require("node:http");
  const corpo = Buffer.concat([Buffer.from("%PDF-1.7"), Buffer.alloc(60 * 1024 * 1024)]);
  const enviar = () => new Promise((resolver) => {
    const pedido = request({ port: process.argv[1], host: "127.0.0.1", path: "/extrair", method: "POST", agent: false,
      headers: { "content-type": "application/pdf", "content-length": corpo.length } });
    pedido.on("error", (erro) => resolver(erro.code));
    pedido.on("response", (r) => r.resume().on("end", () => resolver(r.statusCode)));
    pedido.end(corpo);
  });
  (async () => {
    const recebidos = [];
    for (let i = 0; i < 40; i++) recebidos.push(await enviar());
    console.log([...new Set(recebidos)].join());
  })();`;

test("a recusa sempre chega a quem ainda está enviando", { timeout: 30_000 }, async () => {
  const porta = String((servidor.address() as AddressInfo).port);
  const { stdout } = await promisify(execFile)(process.execPath, ["-e", CLIENTE, porta]);
  expect(stdout.trim()).toBe("413");
});

test("lê os números das páginas", () => {
  expect(lerNumeros("numeros=1,5")).toEqual([1, 5]);
  expect(lerNumeros("numeros=1%2C5")).toEqual([1, 5]);
});

test.each(["", "numeros=", "numeros=0", "numeros=1,1", "numeros=-1", "numeros=1,", "numeros=1&numeros=2", "numeros=1,2,3,4,5,6,7,8,9,10,11"])(
  "recusa %j",
  (consulta) => {
    expect(() => lerNumeros(consulta)).toThrow("pedido_invalido");
  },
);

test("limpa depois de cada PDF, também no erro, e só depois libera a vaga", async () => {
  let limpezas = 0;
  let terminar: () => void = () => undefined;
  const limpar = () => new Promise<void>((ok) => {
    limpezas++;
    terminar = ok;
  });
  const isolado = criarServidor({ limpar }).listen(0, "127.0.0.1");
  await once(isolado, "listening");
  const enviar = () =>
    fetch(`http://127.0.0.1:${(isolado.address() as AddressInfo).port}/extrair`, {
      method: "POST",
      body: "isto não é um PDF",
      headers: { "content-type": "application/pdf" },
    }).then((r) => r.status);
  try {
    for (const vez of [1, 2]) {
      const primeiro = enviar();
      await expect.poll(() => limpezas).toBe(vez);
      expect(await enviar()).toBe(503);
      terminar();
      expect(await primeiro).toBe(415);
    }
  } finally {
    isolado.closeAllConnections();
    isolado.close();
  }
});
