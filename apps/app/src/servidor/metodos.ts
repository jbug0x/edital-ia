import "server-only";
import { subscribe } from "node:diagnostics_channel";
import type { IncomingMessage } from "node:http";

/** Sem nenhum byte indo ou vindo por este tempo, a conexão cai. Sem isto, quem não lê a resposta a prende para sempre. */
const CONEXAO_PARADA = 60_000;

/**
 * Nas rotas de API, TRACE faz o Next lançar erro ao montar o pedido e responder 500 (visto no 16.5).
 * Aqui o método vira um que ele recusa sem erro. PROPFIND serve porque nenhuma rota pode exportá-lo.
 */
export function vigiarPedidos() {
  subscribe("http.server.request.start", (evento) => {
    const { request } = evento as { request: IncomingMessage };
    request.socket.setTimeout(CONEXAO_PARADA);
    if (request.method === "TRACE") request.method = "PROPFIND";
  });
}
