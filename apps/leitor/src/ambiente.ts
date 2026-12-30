import { z } from "zod";

const inteiro = (minimo: number, maximo: number) =>
  z.coerce
    .number("deve ser um número")
    .int("deve ser um número inteiro")
    .min(minimo, `deve ficar entre ${minimo} e ${maximo}`)
    .max(maximo, `deve ficar entre ${minimo} e ${maximo}`);

// Sem @edital/banco aqui, nem para reaproveitar código: o leitor não conhece o banco.
const ambiente = z.object({
  PORTA: inteiro(1, 65_535).default(4000),
  // O PDF fica no /tmp de 256 MB do container, junto com a imagem da página em OCR.
  LIMITE_MB: inteiro(1, 200).default(50),
  LIMITE_PAGINAS: inteiro(1, 5_000).default(300),
  LIMITE_PAGINAS_OCR: inteiro(0, 5_000).default(40),
  // Os números e a ordem dos prazos estão na D37. Mudar TEMPO_LIMITE_S pede mudar o prazo do worker e o da fila.
  TEMPO_LIMITE_S: inteiro(1, 3_600).default(420),
  TEMPO_OCR_S: inteiro(1, 3_600).default(360),
  TEMPO_PAGINA_OCR_S: inteiro(1, 600).default(20),
  /** Definido só na imagem. Liga a limpeza entre um PDF e outro (ver isolamento.ts). */
  LEITOR_ISOLADO: z.enum(["0", "1"], "deve ser 0 ou 1").default("0"),
});

export function lerAmbiente(origem: Record<string, string | undefined> = process.env) {
  const resultado = ambiente.safeParse(origem);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map((p) => `- ${p.path.join(".")}: ${p.message}`);
    throw new Error(`Variáveis de ambiente inválidas:\n${problemas.join("\n")}`);
  }
  return resultado.data;
}
