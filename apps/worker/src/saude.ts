import { createServer, type Server } from "node:http";

/** Só o healthcheck do próprio container consulta. O leitor, que abre PDF hostil, não alcança. */
export const ENDERECO_DE_SAUDE = "127.0.0.1";

/** GET /saude para o healthcheck do container. */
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
