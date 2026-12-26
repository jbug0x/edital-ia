import type { Disponibilidade } from "./esquema.ts";

export type Tarefa = {
  /** Estável entre um plano e outro. Texto opaco: quem usa só guarda e devolve no progresso. */
  id: string;
  tipo: "estudo" | "revisao" | "revisao_geral";
  materia: string;
  /** `null` na revisão geral e na matéria sem assuntos no edital. */
  topico: string | null;
  minutos: number;
  /** Só em assunto dividido. */
  parte: { numero: number; total: number } | null;
  /** Dias desde que terminou o assunto (1, 7 ou 30). `null` fora da revisão e no reforço. */
  revisao: number | null;
  /** Feita, faltando menos de 15 minutos, esta tarefa termina o assunto. Ver `registrar`. */
  terminaAssunto: boolean;
};

export type Dia = { data: string; minutosLivres: number; tarefas: Tarefa[] };

export type Aviso =
  | { codigo: "data_estimada" }
  | { codigo: "prova_hoje" }
  | { codigo: "prova_passou" }
  | { codigo: "sem_minutos_livres" }
  /** Nenhuma matéria tem peso no edital: todas valem igual (D26). */
  | { codigo: "peso_nao_informado" }
  /** Só estas não têm peso: contam com a média das outras. */
  | { codigo: "peso_ausente_em_algumas"; materias: string[] }
  | { codigo: "questoes_nao_informadas" }
  /** Contam com a média das outras. */
  | { codigo: "questoes_ausentes_em_algumas"; materias: string[] }
  | { codigo: "materias_sem_assuntos"; materias: string[] }
  /** Faltou tempo para todas: quantas das três (1, 7 e 30 dias) couberam em todos os assuntos, de 0 a 2. */
  | { codigo: "revisoes_reduzidas"; porAssunto: number }
  /** O tempo não deu nem para começar estas matérias. */
  | { codigo: "materias_sem_estudo"; materias: string[] }
  /** Algum assunto chegou ao máximo de minutos, e o que passou virou reforço. */
  | { codigo: "sobra_tempo"; minutos: number }
  /** Progresso de tarefa que não existe mais, como assunto retirado na retificação. */
  | { codigo: "progresso_ignorado"; tarefas: string[] };

export type Assunto = {
  materia: string;
  topico: string | null;
  minutosPrevistos: number;
  minutosFeitos: number;
  situacao: "feito" | "no_plano" | "para_o_fim";
};

/** Total por semana que resolve, e um jeito de dividir. */
export type Semana = { minutos: number; minutosPorDia: Disponibilidade };

export type Falta = {
  /** Minutos livres a mais até a prova para caber o mínimo de tudo, já com a revisão geral. */
  minutos: number;
  /** Para caber o mínimo, sem garantir revisões. `null`: nem 12 horas por dia resolvem. */
  semana: Semana | null;
  /** Para caber o mínimo e as revisões de 1 e 7 dias de cada assunto. */
  semanaComRevisoes: Semana | null;
  /** O que não termina até a prova, do mais ao menos importante. O primeiro pode ter algum estudo no plano. */
  paraOFim: { materia: string; topico: string | null }[];
};

export type Plano = {
  hoje: string;
  prova: { data: string; estimativa: boolean };
  /** `encerrado`: a prova é hoje ou já passou, e não há mais dia de estudo. */
  situacao: "cabe" | "nao_cabe" | "encerrado";
  /** Só em `nao_cabe`. */
  falta: Falta | null;
  /** De hoje até a véspera da prova, inclusive folgas, que vêm sem tarefas. */
  dias: Dia[];
  assuntos: Assunto[];
  avisos: Aviso[];
};
