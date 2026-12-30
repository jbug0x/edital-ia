import { gerarPlano, registrar, type Entrada, type Plano as PlanoDoMotor, type Progresso, type Tarefa } from "@edital/cronograma";

import { somarDias, type DataISO } from "../../lib/tempo";
import type { Respostas } from "../tipos";

/*
 * O que a pessoa fez e respondeu, e o plano que sai disso. Tudo puro: o dia de hoje entra como dado.
 * A regra do plano é toda do motor. Aqui só se guarda o que ele pede de volta.
 */

/** A tarefa como o motor a deu, para mostrar o que já foi feito: o plano novo só traz o que falta. */
export type Registro = { tarefa: Tarefa; assunto: string; progresso: Progresso };
/** Tudo de que o motor precisa. */
export type Situacao = { hoje: DataISO; respostas: Respostas; registros: Registro[] };
export type Acompanhamento = Situacao & {
  /** O dia em que o plano foi montado, que começa a semana 1. `null`: ainda não foi. */
  inicio: DataISO | null;
  /** O que a pessoa pediu para fazer antes. */
  naFrente: string[];
  /** Como estava antes da primeira mudança de hoje. `null`: nada mudou. */
  antes: Situacao | null;
  /** Dias que passaram com alguma tarefa aberta. */
  diasAbertos: DataISO[];
};

/** O nome de cada assunto. Um plano grande procura milhares deles. */
const nomes = new WeakMap<Respostas, Map<string, Map<string, string>>>();
function nomesDe(respostas: Respostas) {
  let deles = nomes.get(respostas);
  if (!deles) nomes.set(respostas, (deles = new Map(respostas.materias.map((m) => [m.id, new Map(m.assuntos.map((a) => [a.id, a.nome]))]))));
  return deles;
}

export const REVISAO_GERAL = "Volta aos assuntos principais";
export const MATERIA_INTEIRA = "Matéria inteira";

/** `null` sem a data confirmada (D21) ou sem matéria. */
export function entradaDoMotor({ hoje, respostas, registros }: Situacao): Entrada | null {
  const { prova, materias, niveis, minutosPorDia } = respostas;
  if (!prova || !materias.length) return null;
  return {
    hoje,
    prova,
    minutosPorDia,
    materias: materias.map(({ id, nome, questoes, peso, assuntos }) => ({
      id, nome, questoes, peso, nivel: niveis[id] ?? null, topicos: assuntos.map((a) => ({ id: a.id })),
    })),
    progresso: registros.map((r) => r.progresso),
  };
}

// Uma tela pede o mesmo plano várias vezes: o de hoje e o de antes da mudança. As partes nunca são alteradas no lugar.
const recentes: (Situacao & { plano: PlanoDoMotor | null })[] = [];
export function gerar({ hoje, respostas, registros }: Situacao): PlanoDoMotor | null {
  const pronto = recentes.find((r) => r.hoje === hoje && r.respostas === respostas && r.registros === registros);
  if (pronto) return pronto.plano;
  const entrada = entradaDoMotor({ hoje, respostas, registros });
  const plano = entrada && gerarPlano(entrada);
  recentes.unshift({ hoje, respostas, registros, plano });
  recentes.length = Math.min(recentes.length, 4);
  return plano;
}

const soSituacao = ({ hoje, respostas, registros }: Situacao): Situacao => ({ hoje, respostas, registros });
const sem = (ids: readonly string[], id: string) => ids.filter((x) => x !== id);

export function nomeDoAssunto(respostas: Respostas, { tipo, materia, topico }: Pick<Tarefa, "materia" | "topico"> & { tipo?: Tarefa["tipo"] }): string | undefined {
  if (tipo === "revisao_geral") return REVISAO_GERAL;
  if (topico === null) return MATERIA_INTEIRA;
  return nomesDe(respostas).get(materia)?.get(topico);
}
const novoRegistro = (respostas: Respostas, tarefa: Tarefa, data: DataISO): Registro => ({
  tarefa, assunto: nomeDoAssunto(respostas, tarefa) ?? "", progresso: registrar(tarefa, data),
});

export const comecar = (hoje: DataISO, respostas: Respostas): Acompanhamento => ({
  hoje, respostas, registros: [], inicio: null, naFrente: [], antes: null, diasAbertos: [],
});
export const montar = <A extends Acompanhamento>(a: A): A => ({ ...a, inicio: a.inicio ?? a.hoje });

/** Só marca o que está aberto hoje: marcar de novo não conta duas vezes. */
export function marcar<A extends Acompanhamento>(a: A, ids: readonly string[]): A {
  const novos = (gerar(a)?.dias[0]?.tarefas ?? []).filter((t) => ids.includes(t.id)).map((t) => novoRegistro(a.respostas, t, a.hoje));
  if (!novos.length) return a;
  return { ...a, registros: [...a.registros, ...novos], naFrente: a.naFrente.filter((id) => !ids.includes(id)) };
}

/** A tarefa volta a ser a de agora, para a pessoa ver onde ela foi parar. */
export const desfazer = <A extends Acompanhamento>(a: A, id: string): A => ({
  ...a, registros: a.registros.filter((r) => r.tarefa.id !== id), naFrente: [id, ...sem(a.naFrente, id)],
});
export const fazerAgora = <A extends Acompanhamento>(a: A, id: string): A => ({ ...a, naFrente: [id, ...sem(a.naFrente, id)] });

/** O que ficou aberto nos dias que passaram, pelo plano que valia neles. */
export function abertasDeAntes({ antes, hoje, registros }: Acompanhamento): { data: DataISO; tarefas: Tarefa[] }[] {
  if (!antes) return [];
  const feitas = new Set(registros.map((r) => r.tarefa.id));
  return (gerar(antes)?.dias ?? [])
    .filter((d) => d.data < hoje)
    .map(({ data, tarefas }) => ({ data, tarefas: tarefas.filter((t) => !feitas.has(t.id)) }))
    .filter((d) => d.tarefas.length > 0);
}
/** "Fez alguma e não marcou?" Conta no dia em que a tarefa estava. */
export function marcarAntigas<A extends Acompanhamento>(a: A, ids: readonly string[]): A {
  const { antes } = a;
  if (!antes) return a;
  const novos = abertasDeAntes(a).flatMap(({ data, tarefas }) => tarefas.filter((t) => ids.includes(t.id)).map((t) => novoRegistro(antes.respostas, t, data)));
  return { ...a, registros: [...a.registros, ...novos] };
}

/** Com plano, a mudança vale na hora. Quem aceitou ficar com o mais importante decide de novo. */
export function responder<A extends Acompanhamento>(a: A, parte: Partial<Respostas>): A {
  const soEscolha = Object.keys(parte).every((k) => k === "soOMaisImportante");
  return {
    ...a,
    respostas: { ...a.respostas, soOMaisImportante: false, ...parte },
    antes: a.inicio && !soEscolha ? (a.antes ?? soSituacao(a)) : a.antes,
  };
}

/**
 * Passa para outro dia. O que ficou aberto volta para o plano, porque o motor só conta o que foi feito. A folga não
 * apaga o aviso: quem deixou a quinta aberta e folga na sexta ainda o vê no sábado.
 */
export function avancar<A extends Acompanhamento>(a: A, dias: number): A {
  const hoje = somarDias(a.hoje, dias);
  const abertos = a.inicio ? (gerar(a)?.dias ?? []).filter((d) => d.data < hoje && d.tarefas.length > 0).map((d) => d.data) : [];
  const foiFolga = !a.registros.some((r) => r.progresso.data === a.hoje);
  return { ...a, hoje, naFrente: [], antes: abertos.length ? soSituacao(a) : foiFolga ? a.antes : null, diasAbertos: [...a.diasAbertos, ...abertos] };
}
