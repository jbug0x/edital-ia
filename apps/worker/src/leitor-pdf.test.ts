import { once } from "node:events";
import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ErroDoLeitor, extrairTexto, gerarImagens } from "./leitor.ts";

let atender: RequestListener;
const servidor = createServer((pedido, resposta) => atender(pedido, resposta));
let url = "";
const PDF = Buffer.from("%PDF-1.7 teste");

beforeEach(async () => {
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});
afterEach(async () => {
  servidor.closeAllConnections();
  servidor.close();
  await once(servidor, "close");
});

const responder = (status: number, corpo: unknown) => {
  atender = (pedido, resposta) => {
    pedido.resume().on("end", () => resposta.writeHead(status).end(typeof corpo === "string" ? corpo : JSON.stringify(corpo)));
  };
};
const pagina = (numero: number) => ({ numero, origem: "texto", texto: `página ${numero}` });
const imagem = (numero: number) => ({ numero, tipo: "image/jpeg", base64: "/9j/" });

test("envia o PDF inteiro e devolve as páginas", async () => {
  const recebido: Buffer[] = [];
  let pedidoFeito = "";
  atender = (pedido, resposta) => {
    pedidoFeito = `${pedido.method} ${pedido.url} ${pedido.headers["content-type"]}`;
    pedido.on("data", (d: Buffer) => recebido.push(d));
    pedido.on("end", () => resposta.end(JSON.stringify({ totalPaginas: 2, paginas: [pagina(1), pagina(2)] })));
  };
  expect((await extrairTexto(url, PDF)).paginas).toEqual([pagina(1), pagina(2)]);
  expect(pedidoFeito).toBe("POST /extrair application/pdf");
  expect(Buffer.concat(recebido)).toEqual(PDF);
  await extrairTexto(url, PDF, { ocr: false });
  expect(pedidoFeito).toBe("POST /extrair?ocr=0 application/pdf");
});

test("leitor ainda ocupado com o PDF anterior: espera e envia de novo, sem devolver o item", async () => {
  let vezes = 0;
  atender = (pedido, resposta) => {
    pedido.resume().on("end", () => {
      if (++vezes === 1) resposta.writeHead(503).end(JSON.stringify({ erro: "ocupado" }));
      else resposta.end(JSON.stringify({ totalPaginas: 1, paginas: [pagina(1)] }));
    });
  };
  expect((await extrairTexto(url, PDF)).paginas).toEqual([pagina(1)]);
  await expect((vezes = 0, extrairTexto(url, PDF, { esperaMs: 0 }))).rejects.toThrow("leitor: ocupado");
});

test("pede as imagens pelos números", async () => {
  let caminho = "";
  responder(200, { imagens: [imagem(1), imagem(5)] });
  const original = atender;
  atender = (pedido, resposta) => {
    caminho = decodeURIComponent(pedido.url ?? "");
    original(pedido, resposta);
  };
  expect(await gerarImagens(url, PDF, [1, 5])).toEqual([imagem(1), imagem(5)]);
  expect(caminho).toBe("/paginas?numeros=1,5");
});

test.each([
  [503, "ocupado", true],
  [500, "falha_interna", true],
  [422, "protegido_por_senha", false],
  [504, "tempo_esgotado", false],
])("traduz %d %s", async (status, codigo, passageiro) => {
  responder(status, { erro: codigo });
  await expect(extrairTexto(url, PDF, { esperaMs: 0 })).rejects.toMatchObject({ codigo, passageiro });
});

test.each([
  ["não é JSON", 200, "<html>"],
  ["erro desconhecido", 500, { erro: "outro" }],
  ["página faltando", 200, { totalPaginas: 2, paginas: [pagina(1)] }],
  ["página fora de ordem", 200, { totalPaginas: 2, paginas: [pagina(2), pagina(1)] }],
  ["origem desconhecida", 200, { totalPaginas: 1, paginas: [{ ...pagina(1), origem: "ia" }] }],
])("recusa resposta em que %s", async (_, status, corpo) => {
  responder(status, corpo);
  await expect(extrairTexto(url, PDF)).rejects.toMatchObject({ codigo: "resposta_invalida" });
});

test("recusa imagem de página que não foi pedida", async () => {
  responder(200, { imagens: [imagem(2)] });
  await expect(gerarImagens(url, PDF, [1])).rejects.toMatchObject({ codigo: "resposta_invalida" });
});

test("recusa sem enviar o que é grande demais ou não é PDF", async () => {
  let pedidos = 0;
  atender = (_, resposta) => {
    pedidos++;
    resposta.end();
  };
  const grande = Buffer.concat([PDF, Buffer.alloc(1024 * 1024)]);
  await expect(extrairTexto(url, grande, { limiteMb: 1 })).rejects.toMatchObject({ codigo: "grande_demais", passageiro: false });
  await expect(extrairTexto(url, Buffer.from("<html>"))).rejects.toMatchObject({ codigo: "nao_e_pdf", passageiro: false });
  await expect(gerarImagens(url, Buffer.concat([Buffer.alloc(1024), PDF]), [1])).rejects.toMatchObject({ codigo: "nao_e_pdf" });
  expect(pedidos).toBe(0);
});

test("leitor fora do ar é indisponivel", async () => {
  await expect(extrairTexto("http://127.0.0.1:1", PDF, { esperaMs: 0 })).rejects.toMatchObject({ codigo: "indisponivel", passageiro: true });
});

test("leitor reiniciando é espera, e não falha", async () => {
  responder(200, { totalPaginas: 1, paginas: [pagina(1)] });
  servidor.close();
  await once(servidor, "close");
  const espera = extrairTexto(url, PDF, { esperaMs: 10_000 });
  await new Promise((ok) => setTimeout(ok, 300));
  servidor.listen(Number(new URL(url).port), "127.0.0.1");
  expect((await espera).totalPaginas).toBe(1);
});

test("leitor que cai com o PDF na mão não recebe o mesmo PDF de novo sozinho", async () => {
  let pedidos = 0;
  atender = (pedido) => {
    pedidos++;
    pedido.socket.destroy();
  };
  await expect(extrairTexto(url, PDF)).rejects.toMatchObject({ codigo: "indisponivel", passageiro: true });
  expect(pedidos).toBe(1);
});

test("prazo vencido e parada encerram também a espera", async () => {
  await expect(extrairTexto("http://127.0.0.1:1", PDF, { prazoMs: 50 })).rejects.toMatchObject({ codigo: "tempo_esgotado" });
  const cancelar = new AbortController();
  setTimeout(() => cancelar.abort(new Error("parando")), 50);
  await expect(extrairTexto("http://127.0.0.1:1", PDF, { sinal: cancelar.signal })).rejects.toThrow("parando");
});

test("prazo vencido é tempo_esgotado, e cancelamento devolve o próprio motivo", async () => {
  atender = () => undefined;
  await expect(extrairTexto(url, PDF, { prazoMs: 50 })).rejects.toEqual(new ErroDoLeitor("tempo_esgotado"));
  const cancelar = new AbortController();
  setTimeout(() => cancelar.abort(new Error("parando")), 50);
  await expect(extrairTexto(url, PDF, { sinal: cancelar.signal })).rejects.toThrow("parando");
});
