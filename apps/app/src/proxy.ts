import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

import { CABECALHO_DO_CAMINHO } from "./lib/conta";
import { montarCsp } from "./lib/csp";

/**
 * CSP com nonce nas telas de conta e nas páginas logadas (D31). O Next lê o nonce no cabeçalho do pedido e o
 * põe nos próprios scripts, mas só em página montada a cada pedido. Este cabeçalho substitui o do next.config.
 */
export function proxy(pedido: NextRequest) {
  // Página montada a cada pedido responde a qualquer método como se fosse GET. POST é o formulário sem JavaScript.
  if (!["GET", "HEAD", "POST"].includes(pedido.method)) return new NextResponse(null, { status: 405, headers: { Allow: "GET, HEAD, POST" } });
  if (pedido.nextUrl.pathname === "/") return NextResponse.next();
  const csp = montarCsp(randomBytes(16).toString("base64"));
  const headers = new Headers(pedido.headers);
  headers.set("Content-Security-Policy", csp);
  headers.set(CABECALHO_DO_CAMINHO, pedido.nextUrl.pathname);
  return NextResponse.next({ request: { headers }, headers: { "Content-Security-Policy": csp } });
}

/** O Next exige a lista escrita aqui. O teste confere se nenhuma página de (conta) ou (fluxo) ficou de fora. A inicial entra só pelo método. */
export const config = {
  matcher: [
    "/", "/cadastrar", "/confirmar", "/conta", "/entrar", "/esqueci-a-senha", "/redefinir-senha",
    "/cargo", "/conferir", "/edital", "/enviar", "/hoje", "/horas", "/lendo", "/nao-cabe", "/o-que-mudou", "/plano", "/plano-pronto", "/quanto-ja-sabe",
  ],
};
