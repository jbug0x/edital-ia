/**
 * Código ou nome do erro, para log. Nunca a mensagem: a do Drizzle traz os
 * parâmetros da consulta e a do Postgres pode trazer dados.
 */
export function resumirErro(erro: unknown): string {
  if (typeof erro !== "object" || erro === null) return "erro desconhecido";
  if ("code" in erro && typeof erro.code === "string") return erro.code;
  if ("cause" in erro && erro.cause) return resumirErro(erro.cause);
  // O pg-boss repassa alguns erros como objeto simples, sem nome.
  return erro instanceof Error ? erro.name : "erro sem código";
}
