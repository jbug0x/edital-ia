import { z } from "zod";

/** Endereço de conexão do Postgres. As mensagens nunca incluem o valor, que contém a senha. */
export const urlPostgres = z.url({
  protocol: /^postgres(ql)?$/,
  error: (falha) =>
    falha.input === undefined || falha.input === ""
      ? "não foi definida"
      : "deve ser uma URL no formato postgres://usuario:senha@servidor:porta/banco",
});

/** Valida as variáveis pedidas e falha listando os nomes com problema, sem mostrar os valores. */
export function lerAmbiente<Formato extends z.ZodRawShape>(
  formato: Formato,
  origem: Record<string, string | undefined> = process.env,
) {
  const resultado = z.object(formato).safeParse(origem);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map((p) => `- ${p.path.join(".")}: ${p.message}`);
    throw new Error(`Variáveis de ambiente inválidas:\n${problemas.join("\n")}`);
  }
  return resultado.data;
}
