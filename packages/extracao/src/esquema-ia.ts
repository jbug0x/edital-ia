import { z } from "zod";
import { esquemaExtracao, NAO_ENCONTRADO, type Extracao } from "./esquema.ts";

/*
 * Schema enviado em output_config.format. Regras conferidas em 25/12/2026:
 * https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules
 * https://platform.claude.com/docs/en/build-with-claude/structured-outputs/earlier-models (vale para o Haiku 5.5)
 *
 * - Sem minimum, maximum, maxItems nem oneOf: dão erro 400. Esses limites ficam em `esquema.ts`.
 * - No máximo 16 campos com união no Haiku 5.5. Por isso só pode faltar o que faz sentido faltar:
 *   um cargo, disciplina ou tópico sem nome simplesmente não entra na lista. São 13 uniões.
 * - Tudo é obrigatório, porque o Haiku 5.5 pode pular propriedade opcional.
 * - Cada item termina em campo curto: um texto longo no fim pode encerrar a lista antes da hora.
 *   https://platform.claude.com/docs/en/build-with-claude/structured-outputs/troubleshooting
 */
const achado = <T extends z.ZodType>(valor: T) =>
  z.strictObject({ valor, pagina: z.int(), linha_inicial: z.int(), linha_final: z.int() });
const talvez = <T extends z.ZodType>(valor: T) => z.union([achado(valor), z.literal(NAO_ENCONTRADO)]);

const formatoDaIa = z.strictObject({
  orgao: talvez(z.string()),
  banca: talvez(z.string()),
  data_prova: talvez(z.iso.date()),
  total_de_cargos_no_edital: talvez(z.int()),
  cargos: z.array(
    z.strictObject({
      nome: achado(z.string()),
      escolaridade: talvez(z.string()),
      vagas: talvez(z.int()),
    }),
  ),
  cargo_detalhado: z.strictObject({
    nome: talvez(z.string()),
    disciplinas: z.array(
      z.strictObject({
        nome: achado(z.string()),
        topicos: z.array(achado(z.string())),
        questoes: talvez(z.int()),
        peso: talvez(z.number()),
        pontos_minimos: talvez(z.number()),
      }),
    ),
    blocos: z.array(
      z.strictObject({
        nome: achado(z.string()),
        disciplinas: z.array(achado(z.string())),
        questoes: talvez(z.int()),
        peso: talvez(z.number()),
        minimo: talvez(z.number()),
      }),
    ),
  }),
});

/** JSON Schema para `output_config.format.schema`, só com palavras que a API aceita. */
export const esquemaParaIa = z.toJSONSchema(formatoDaIa, {
  override: ({ jsonSchema }) => {
    // O Zod acrescenta estes sozinho: os limites de inteiro seguro e a regex da data.
    delete jsonSchema.minimum;
    delete jsonSchema.maximum;
    if (jsonSchema.format) delete jsonSchema.pattern;
  },
});
delete esquemaParaIa.$schema;

/** Confere a resposta da IA com as regras completas. Lança ZodError ou SyntaxError. */
export function lerRespostaDaIa(json: string): Extracao {
  return esquemaExtracao.parse(
    // O Haiku 5.5 não garante maiúsculas e minúsculas de um valor fixo.
    JSON.parse(json, (_, valor: unknown) =>
      typeof valor === "string" && valor.toLowerCase() === NAO_ENCONTRADO ? NAO_ENCONTRADO : valor,
    ),
  );
}
