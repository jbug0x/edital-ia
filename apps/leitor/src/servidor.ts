import { createServer, type Server } from "node:http";

export function criarServidor(): Server {
  return createServer((pedido, resposta) => {
    const caminho = pedido.url?.split("?")[0];
    const encontrado = pedido.method === "GET" && caminho === "/saude";
    resposta
      .writeHead(encontrado ? 200 : 404, { "content-type": "application/json" })
      .end(JSON.stringify({ situacao: encontrado ? "ok" : "nao_encontrado" }));
  });
}
