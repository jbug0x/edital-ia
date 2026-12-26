import { esquemaEntrada, LIMITES as DO_MOTOR, type Entrada } from "@edital/cronograma";
import { z } from "zod";
import { diaNoFuso, ehFuso, FUSO_PADRAO } from "./dia";
import { LIMITES } from "./limites";

/*
 * O que a pessoa conferiu no edital e respondeu. É o corpo de POST e PUT em /api/editais e a coluna `dados`.
 * O texto do edital é hostil: aqui só se confere tamanho e forma, e a tela o mostra como texto.
 */

// O Postgres recusa o caractere nulo e meio par de UTF-16 em jsonb. Sem isto, a resposta seria erro 500.
const texto = z.string().trim().min(1).max(2_000).refine((s) => !s.includes("\0") && !/\p{Surrogate}/u.test(s), "texto_invalido");
/** Página física do PDF. */
const pagina = z.int().min(1).max(10_000);
/** O id acompanha o progresso: corrigir o nome não pode trocá-lo. */
const id = z.string().regex(/^[A-Za-z0-9][\w.-]{0,99}$/);
const nivel = z.enum(["nunca", "ja_vi", "domino"]).nullable();

const encontrado = <T extends z.ZodType>(valor: T) => z.strictObject({ estado: z.literal("encontrado"), valor, pagina });
/** `pagina` é a do dado original. Nula: a pessoa incluiu. */
const corrigido = <T extends z.ZodType>(valor: T) => z.strictObject({ estado: z.literal("corrigido"), valor, pagina: pagina.nullable() });
const naoEncontrado = z.strictObject({ estado: z.literal("nao_encontrado"), valor: z.null(), pagina: z.null() });

/** `corrigido` com valor nulo: a pessoa disse que o edital não traz o dado. */
const campo = <T extends z.ZodType>(valor: T) => z.discriminatedUnion("estado", [encontrado(valor), corrigido(valor.nullable()), naoEncontrado]);
const nome = z.discriminatedUnion("estado", [encontrado(texto), corrigido(texto)]);

const esquemaDados = z
  .strictObject({
    orgao: campo(texto),
    banca: campo(texto),
    minimoPorMateria: campo(texto),
    totalDePaginas: pagina.nullable(),
    /** O escolhido. Nulo: a pessoa ainda não escolheu. */
    cargo: z.strictObject({ nome, escolaridade: campo(texto), vagas: campo(z.int().min(0).max(1_000_000)) }).nullable(),
    /** O plano só usa a data depois do sim da pessoa (D21). */
    prova: z.strictObject({ data: campo(z.iso.date()), confirmada: z.boolean(), estimativa: z.boolean() }),
    materias: z
      .array(
        z.strictObject({
          id,
          nome,
          questoes: campo(z.number().min(0).max(DO_MOTOR.questoes)),
          peso: campo(z.number().min(0).max(DO_MOTOR.peso)),
          nivel,
          /** O nível do assunto fica guardado, mas o motor de hoje só usa o da matéria. */
          assuntos: z.array(z.strictObject({ id, nome, nivel })).max(LIMITES.assuntos),
        }),
      )
      .max(LIMITES.materias),
    minutosPorDia: esquemaEntrada.shape.minutosPorDia,
    /** Não coube tudo, e a pessoa ficou com o mais importante. */
    soOMaisImportante: z.boolean(),
    /** O do navegador da pessoa. Decide que dia é hoje para ela. */
    fuso: z.string().refine(ehFuso, "fuso_invalido").default(FUSO_PADRAO),
  })
  .superRefine((d, ctx) => {
    const erro = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    if (d.materias.reduce((n, m) => n + m.assuntos.length, 0) > LIMITES.assuntos) erro(["materias"], "assuntos_demais");
    if (d.prova.confirmada && d.prova.data.valor === null) erro(["prova", "confirmada"], "sem_data");
    // Estimativa é da pessoa, e nunca do edital.
    if (d.prova.estimativa && (!d.prova.confirmada || d.prova.data.estado !== "corrigido")) erro(["prova", "estimativa"], "estimativa_invalida");
  });

export type DadosDoEdital = z.output<typeof esquemaDados>;
export type Problema = { caminho: string; motivo: string };

/** O que o motor recebe, sem hoje nem progresso. `null` sem a data confirmada ou sem matéria. */
export function paraOMotor(d: DadosDoEdital): Omit<Entrada, "hoje" | "progresso"> | null {
  const data = d.prova.data.valor;
  if (!d.prova.confirmada || data === null || !d.materias.length) return null;
  return {
    prova: { data, estimativa: d.prova.estimativa },
    minutosPorDia: d.minutosPorDia,
    materias: d.materias.map((m) => ({
      id: m.id, nome: m.nome.valor, questoes: m.questoes.valor, peso: m.peso.valor, nivel: m.nivel, topicos: m.assuntos.map((a) => ({ id: a.id })),
    })),
  };
}

/** Só o lugar e o motivo. O valor recebido pode ser texto do edital ou dado da pessoa. */
const problemasDe = (erro: z.ZodError): Problema[] =>
  erro.issues.slice(0, 20).map((i) => ({ caminho: i.path.join("."), motivo: i.code === "custom" ? i.message : i.code }));

/**
 * Valida o que a pessoa mandou. As regras do motor (ids repetidos, prova longe demais) são dele e são conferidas por
 * ele, para um plano guardado nunca falhar ao abrir. `inicio`: o dia em que o plano foi montado, se já foi.
 */
export function lerDados(bruto: unknown, inicio: string | null): { dados: DadosDoEdital } | { problemas: Problema[] } {
  const lido = esquemaDados.safeParse(bruto);
  if (!lido.success) return { problemas: problemasDe(lido.error) };
  const dados = lido.data;
  if (dados.materias.length) {
    // O dia mais antigo em que o plano pode ser calculado.
    const desde = inicio ?? diaNoFuso(dados.fuso);
    const paraConferir = paraOMotor(dados) ?? paraOMotor({ ...dados, prova: { data: { estado: "corrigido", valor: desde, pagina: null }, confirmada: true, estimativa: true } });
    const conferido = esquemaEntrada.safeParse({ ...paraConferir, hoje: desde, progresso: [] });
    if (!conferido.success) {
      // O motor chama os assuntos de tópicos.
      return { problemas: problemasDe(conferido.error).map((p) => ({ ...p, caminho: p.caminho.replace(".topicos.", ".assuntos.") })) };
    }
  }
  return { dados };
}

/** Mude o número quando a forma mudar, e converta aqui o que foi guardado com o número antigo. */
const FORMATO = 1;
export const paraGuardar = (dados: DadosDoEdital) => ({ formato: FORMATO, ...dados });

export function lerGuardados(guardado: unknown): DadosDoEdital {
  const { formato, ...resto } = guardado as { formato?: unknown };
  const lido = formato === FORMATO ? esquemaDados.safeParse(resto) : undefined;
  if (!lido?.success) throw new Error("Dados do edital guardados em formato desconhecido");
  return lido.data;
}
