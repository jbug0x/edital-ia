import { resumirErro, verificarBanco } from "@edital/banco";
import { obterBanco } from "@/servidor/banco";

export const dynamic = "force-dynamic";

const semCache = { headers: { "Cache-Control": "no-store" } };

export async function GET() {
  try {
    await verificarBanco(obterBanco());
    return Response.json({ situacao: "ok" }, semCache);
  } catch (erro) {
    console.error(`Verificação de saúde falhou (${resumirErro(erro)})`);
    return Response.json({ situacao: "indisponivel" }, { ...semCache, status: 503 });
  }
}
