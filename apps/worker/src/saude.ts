import { createServer, type Server } from "node:http";

/** GET /saude para o healthcheck do container. A porta não deve ser publicada. */
export function criarServidorDeSaude(verificar: () => Promise<void>): Server {
  return createServer((pedido, resposta) => {
    if (pedido.method !== "GET" || pedido.url !== "/saude") {
      resposta.writeHead(404).end();
      return;
    }
    const responder = (codigo: number, situacao: string) =>
      resposta.writeHead(codigo, { "content-type": "application/json" }).end(JSON.stringify({ situacao }));
    verificar().then(
      () => responder(200, "ok"),
      () => responder(503, "indisponivel"),
    );
  });
}
