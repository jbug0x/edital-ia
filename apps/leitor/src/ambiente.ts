import { z } from "zod";

// Sem @edital/banco aqui, nem para reaproveitar código: o leitor não conhece o banco.
const ambiente = z.object({
  PORTA: z.coerce
    .number("deve ser um número de porta")
    .int("deve ser um número inteiro")
    .min(1, "deve ficar entre 1 e 65535")
    .max(65_535, "deve ficar entre 1 e 65535")
    .default(4000),
});

export function lerAmbiente(origem: Record<string, string | undefined> = process.env) {
  const resultado = ambiente.safeParse(origem);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map((p) => `- ${p.path.join(".")}: ${p.message}`);
    throw new Error(`Variáveis de ambiente inválidas:\n${problemas.join("\n")}`);
  }
  return resultado.data;
}
