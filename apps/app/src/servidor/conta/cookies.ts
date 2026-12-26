import "server-only";
import type { NextResponse } from "next/server";

/**
 * __Host- obriga o navegador a exigir Secure e Path=/ e a recusar Domain: outro subdomínio não consegue
 * plantar uma sessão. Vale igual no desenvolvimento, porque Chrome, Edge e Firefox tratam
 * http://localhost como seguro. O Safari não trata.
 */
export const COOKIE_DA_SESSAO = "__Host-sessao";
export const COOKIE_DO_APARELHO = "__Host-aparelho";

const DIA = 86_400;
const base = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

// Os prazos que valem estão no banco (migration 0003). Estes só dizem quando o navegador esquece.
export function gravarSessao(resposta: NextResponse, token: string) {
  resposta.cookies.set(COOKIE_DA_SESSAO, token, { ...base, maxAge: 30 * DIA });
}
export function gravarAparelho(resposta: NextResponse, token: string) {
  resposta.cookies.set(COOKIE_DO_APARELHO, token, { ...base, maxAge: 180 * DIA });
}
export function apagarSessao(resposta: NextResponse) {
  resposta.cookies.set(COOKIE_DA_SESSAO, "", { ...base, maxAge: 0 });
}
export function apagarAparelho(resposta: NextResponse) {
  resposta.cookies.set(COOKIE_DO_APARELHO, "", { ...base, maxAge: 0 });
}
