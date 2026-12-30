import { esquemaEntrada, LIMITES as DO_MOTOR, type Entrada } from "@edital/cronograma";
import { z } from "zod";
import { emUmaLinha, temCaractereInvalido } from "../../lib/texto";
import { diasEntre } from "../../lib/tempo";
import { diaNoFuso, ehFuso, FUSO_PADRAO } from "./dia";
import { LIMITES } from "./limites";

/*
 * O que a pessoa conferiu no edital e respondeu. É o corpo de POST e PUT em /api/editais e a coluna `dados`.
 * O texto do edital é hostil: aqui só se confere tamanho e forma, e a tela o mostra como texto.
 */

/** Uma linha só, sem caractere de controle. */
const linha = (letras: number) => z.string().overwrite(emUmaLinha).min(1).max(letras).refine((s) => !temCaractereInvalido(s), "texto_invalido");
const texto = linha(LIMITES.letras);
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
const nomeCom = <T extends z.ZodType>(valor: T) => z.discriminatedUnion("estado", [encontrado(valor), corrigido(valor)]);
const nome = nomeCom(texto);
const nomeDoAssunto = nomeCom(linha(LIMITES.letrasDoAssunto));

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
          assuntos: z.array(z.strictObject({ id, nome: nomeDoAssunto, nivel })).max(LIMITES.assuntos),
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
export function lerDados(bruto: unknown, inicio: string | null, agora?: Date): { dados: DadosDoEdital } | { problemas: Problema[] } {
  const lido = esquemaDados.safeParse(bruto);
  if (!lido.success) return { problemas: problemasDe(lido.error) };
  const dados = lido.data;
  const prova = dados.prova.data.valor;
  if (prova !== null && diasEntre(diaNoFuso(dados.fuso, agora), prova) > LIMITES.diasAteAProva) {
    return { problemas: [{ caminho: "prova.data", motivo: "prova_longe" }] };
  }
  if (dados.materias.length) {
    // O dia mais antigo em que o plano pode ser calculado.
    const desde = inicio ?? diaNoFuso(dados.fuso, agora);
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

/** O jsonb troca a ordem dos campos. A tela e `editar` comparam pelo texto, então ela volta a ser a do esquema. */
function emOrdem(d: DadosDoEdital): DadosDoEdital {
  const um = <C extends { estado: string; valor: unknown; pagina: number | null }>({ estado, valor, pagina }: C) => ({ estado, valor, pagina }) as C;
  const { cargo, prova, minutosPorDia: m } = d;
  return {
    orgao: um(d.orgao),
    banca: um(d.banca),
    minimoPorMateria: um(d.minimoPorMateria),
    totalDePaginas: d.totalDePaginas,
    cargo: cargo && { nome: um(cargo.nome), escolaridade: um(cargo.escolaridade), vagas: um(cargo.vagas) },
    prova: { data: um(prova.data), confirmada: prova.confirmada, estimativa: prova.estimativa },
    materias: d.materias.map(({ id, nome, questoes, peso, nivel, assuntos }) => ({
      id, nome: um(nome), questoes: um(questoes), peso: um(peso), nivel, assuntos: assuntos.map((a) => ({ id: a.id, nome: um(a.nome), nivel: a.nivel })),
    })),
    minutosPorDia: { dom: m.dom, seg: m.seg, ter: m.ter, qua: m.qua, qui: m.qui, sex: m.sex, sab: m.sab },
    soOMaisImportante: d.soOMaisImportante,
    fuso: d.fuso,
  };
}

/** Só `lerDados` deixa gravar, então aqui basta o número do formato. Um limite que diminuiu não tranca o que já estava guardado. */
export function lerGuardados(guardado: unknown): DadosDoEdital {
  const { formato, ...dados } = guardado as DadosDoEdital & { formato?: unknown };
  if (formato !== FORMATO) throw new Error("Dados do edital guardados em formato desconhecido");
  return emOrdem(dados);
}
