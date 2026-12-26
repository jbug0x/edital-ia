import { z } from "zod";

/** Marca de dado ausente no edital. Nunca trocar por palpite. */
export const NAO_ENCONTRADO = "nao_encontrado";

/**
 * Um dado com a página física do PDF e as linhas dela em que ele está, todas a partir de 1.
 * A numeração é a de `linhasDaPagina`. O texto exibido é copiado dessas linhas pelo código.
 */
const campo = <T extends z.ZodType>(valor: T) =>
  z.union([
    z.strictObject({
      valor,
      pagina: z.int().min(1),
      linha_inicial: z.int().min(1),
      linha_final: z.int().min(1),
    }),
    z.literal(NAO_ENCONTRADO),
  ]);

const texto = campo(z.string().trim().min(1).max(2_000));
const quantidade = campo(z.int().min(0));
const pontos = campo(z.number().min(0));

/** Regras completas, aplicadas aqui. O que vai para a IA é o de `esquema-ia.ts`, mais simples. */
export const esquemaExtracao = z.strictObject({
  orgao: texto,
  banca: texto,
  data_prova: campo(z.iso.date()),
  total_de_cargos_no_edital: quantidade,
  cargos: z.array(z.strictObject({ nome: texto, escolaridade: texto, vagas: quantidade })).max(500),
  cargo_detalhado: z.strictObject({
    nome: texto,
    disciplinas: z
      .array(
        z.strictObject({
          nome: texto,
          questoes: quantidade,
          peso: pontos,
          pontos_minimos: pontos,
          topicos: z.array(texto).max(1_000),
        }),
      )
      .max(100),
    // Para a regra que vale para um conjunto: "50 itens de conhecimentos básicos", "mínimo de 8 no módulo I".
    blocos: z
      .array(
        z.strictObject({
          nome: texto,
          disciplinas: z.array(texto).max(100),
          questoes: quantidade,
          peso: pontos,
          minimo: pontos,
        }),
      )
      .max(50),
  }),
});

export type Extracao = z.infer<typeof esquemaExtracao>;
export type Achado<T = string | number> = { valor: T; pagina: number; linha_inicial: number; linha_final: number };
export type Campo<T = string | number> = Achado<T> | typeof NAO_ENCONTRADO;
