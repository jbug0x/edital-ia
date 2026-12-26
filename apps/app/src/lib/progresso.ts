import type { Dia, Progresso, Tarefa } from "@/dados/tipos";

export const SEM_PROGRESSO: Progresso = { feitas: [], naFrente: [] };

const sem = (ids: readonly string[], id: string) => ids.filter((x) => x !== id);

/** Marcar duas vezes a mesma tarefa não a conta duas vezes. */
export const marcar = (p: Progresso, id: string): Progresso => ({
  feitas: [...sem(p.feitas, id), id],
  naFrente: sem(p.naFrente, id),
});

/** A tarefa volta a ser a de agora, para a pessoa ver onde ela foi parar. */
export const desfazer = (p: Progresso, id: string): Progresso => ({
  feitas: sem(p.feitas, id),
  naFrente: [id, ...sem(p.naFrente, id)],
});

export const fazerAgora = (p: Progresso, id: string): Progresso => ({
  ...p,
  naFrente: [id, ...sem(p.naFrente, id)],
});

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

export type CelulaDoMapa = {
  /** Minutos da matéria no dia. 0: não há tarefa. */
  minutos: number;
  revisao: boolean;
  feita: boolean;
  /** Trilha: a matéria apareceu antes, ou segue depois. */
  antes: boolean;
  segue: boolean;
};

/** Uma linha do mapa. É revisão só quando tudo no dia é revisão, e feita só quando tudo está feito. */
export function linhaDoMapa(dias: readonly Dia[], materia: string, feitas: readonly string[]): CelulaDoMapa[] {
  const porDia = dias.map((d) => d.tarefas.filter((t) => t.materia === materia));
  const primeiro = porDia.findIndex((l) => l.length > 0);
  const ultimo = porDia.findLastIndex((l) => l.length > 0);
  return porDia.map((lista, i) => ({
    minutos: somarMinutos(lista),
    revisao: soRevisao(lista),
    feita: lista.length > 0 && lista.every((t) => feitas.includes(t.id)),
    antes: i > primeiro && i <= ultimo,
    segue: primeiro >= 0 && i >= primeiro && i < ultimo,
  }));
}
