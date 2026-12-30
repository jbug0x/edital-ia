import type { Dia, Progresso, Tarefa } from "@/dados/tipos";

/** Separa o dia em o que falta, com a de agora em primeiro, e o que já foi feito, na ordem em que foi. */
export function separarDia(tarefas: readonly Tarefa[], p: Progresso): { faltam: Tarefa[]; feitas: Tarefa[] } {
  const naOrdem = (ids: readonly string[]) =>
    ids.map((id) => tarefas.find((t) => t.id === id)).filter((t) => t !== undefined);
  const abertas = tarefas.filter((t) => !p.feitas.includes(t.id));
  const frente = naOrdem(p.naFrente).filter((t) => abertas.includes(t));
  return { faltam: [...frente, ...abertas.filter((t) => !frente.includes(t))], feitas: naOrdem(p.feitas) };
}

export const somarMinutos = (tarefas: readonly Tarefa[]) => tarefas.reduce((total, t) => total + t.minutos, 0);
export const ehRevisao = (t: Tarefa) => t.tipo !== "estudo";
export const soRevisao = (tarefas: readonly Tarefa[]) => tarefas.length > 0 && tarefas.every(ehRevisao);

/** Os minutos de cada matéria em alguns dias, na ordem dada. Só as que aparecem. */
export function minutosPorMateria<M extends { id: string }>(dias: readonly Dia[], materias: readonly M[]): { materia: M; minutos: number }[] {
  const tarefas = dias.flatMap((d) => d.tarefas);
  return materias
    .map((materia) => ({ materia, minutos: somarMinutos(tarefas.filter((t) => t.materia === materia.id)) }))
    .filter((x) => x.minutos > 0);
}
