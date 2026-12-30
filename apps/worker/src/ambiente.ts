import { lerAmbiente, urlPostgres } from "@edital/banco";
import { z } from "zod";

export function lerAmbienteDoWorker(origem: Record<string, string | undefined> = process.env) {
  return lerAmbiente(
    {
      URL_BANCO_WORKER: urlPostgres,
      URL_LEITOR: z.url({ protocol: /^https?$/, error: "deve ser uma URL http ou https" }),
      // A mesma pasta do site. Sem ela, o worker não lê PDF.
      PASTA_DOS_PDFS: z.string().optional().transform((v) => v || undefined),
      PORTA_SAUDE: z.coerce
        .number("deve ser um número de porta")
        .int("deve ser um número inteiro")
        .min(1, "deve ficar entre 1 e 65535")
        .max(65_535, "deve ficar entre 1 e 65535")
        .default(4001),
    },
    origem,
  );
}
