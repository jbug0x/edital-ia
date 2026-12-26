import { readFileSync } from "node:fs";
import type { Dia, Disponibilidade, Entrada, Plano, Progresso, Tarefa } from "../src/index.ts";
import { dataDoNumero, numeroDoDia } from "../src/datas.ts";

type Materia = Entrada["materias"][number];

export const horas = (seg: number, ter = seg, qua = ter, qui = qua, sex = qui, sab = 0, dom = 0): Disponibilidade => ({ dom, seg, ter, qua, qui, sex, sab });
export const todoDia = (m: number) => horas(m, m, m, m, m, m, m);

export function materia(id: string, topicos: number, resto: Partial<Materia> = {}): Materia {
  return { id, nome: `Matéria ${id}`, questoes: 10, peso: 1, nivel: "nunca", topicos: Array.from({ length: topicos }, (_, i) => ({ id: `${id}-${i + 1}` })), ...resto };
}

/** 04/01/2027 é uma segunda-feira. */
export function entrada(resto: Partial<Entrada> = {}): Entrada {
  return {
    hoje: "2027-01-04",
    prova: { data: "2027-04-14", estimativa: false },
    materias: [materia("por", 5), materia("mat", 5), materia("dir", 5)],
    minutosPorDia: todoDia(120),
    progresso: [],
    ...resto,
  };
}

export const somarDias = (data: string, n: number) => dataDoNumero(numeroDoDia(data) + n);
export const tarefasDe = (p: Plano): (Tarefa & { data: string })[] => p.dias.flatMap((d) => d.tarefas.map((t) => ({ ...t, data: d.data })));
export const minutosDe = (ts: { minutos: number }[]) => ts.reduce((a, t) => a + t.minutos, 0);
export const tempoTotal = (p: Plano) => p.dias.reduce((a, d) => a + d.minutosLivres, 0);
export const feita = (t: Tarefa, data: string, minutos = t.minutos): Progresso => ({
  tarefa: t.id,
  data,
  minutos,
  terminouAssunto: t.terminaAssunto && minutos === t.minutos,
});
export const cumprir = (dias: Dia[]): Progresso[] => dias.flatMap((d) => d.tarefas.map((t) => feita(t, d.data)));

/** Sorteio com semente (mulberry32), para as propriedades darem sempre os mesmos casos. */
export function sorteio(semente: number) {
  let a = semente;
  const um = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const ate = (n: number) => Math.floor(um() * (n + 1));
  const um_de = <T>(lista: readonly T[]) => lista[ate(lista.length - 1)] as T;
  return { um, ate, um_de };
}

export function entradaSorteada(semente: number): Entrada {
  const s = sorteio(semente);
  const semPeso = s.um() < 0.2;
  const semQuestoes = s.um() < 0.2;
  const maximo = s.um_de([2, 4, 8, 24]);
  const livre = () => (s.um() < 0.3 ? 0 : s.ate(maximo) * 30);
  const hoje = somarDias("2027-01-01", s.ate(800));
  return {
    hoje,
    prova: { data: somarDias(hoje, s.um() < 0.2 ? 1 + s.ate(6) : 1 + s.ate(250)), estimativa: s.um() < 0.5 },
    materias: Array.from({ length: 1 + s.ate(9) }, (_, i) =>
      materia(`m${i}`, s.ate(12), {
        questoes: semQuestoes || s.um() < 0.1 ? null : s.ate(40),
        peso: semPeso || s.um() < 0.1 ? null : s.um_de([0, 0.5, 1, 1.5, 2, 3]),
        nivel: s.um_de(["nunca", "ja_vi", "domino", null]),
      }),
    ),
    minutosPorDia: { dom: livre(), seg: livre(), ter: livre(), qua: livre(), qui: livre(), sex: livre(), sab: livre() },
    progresso: [],
  };
}
export const SEMENTES = Array.from({ length: 300 }, (_, i) => i + 1);

/** Ficha de `avaliacao/fichas`, não conferida pelo dono: serve só como dado realista. */
export function daFicha(nome: string, resto: Partial<Entrada> = {}): Entrada {
  type Campo<T> = { valor: T } | "nao_encontrado";
  const ler = <T>(c: Campo<T>) => (typeof c === "string" ? null : c.valor);
  const ficha = JSON.parse(readFileSync(new URL(`../../../avaliacao/fichas/${nome}.json`, import.meta.url), "utf8")) as {
    data_prova: Campo<string>;
    cargo_detalhado: { disciplinas: { nome: Campo<string>; questoes: Campo<number>; peso: Campo<number>; topicos: unknown[] }[] };
  };
  const prova = ler(ficha.data_prova);
  const data = prova ?? "2027-04-25";
  return {
    hoje: somarDias(data, -90),
    prova: { data, estimativa: prova === null },
    materias: ficha.cargo_detalhado.disciplinas.map((d, i) => ({
      ...materia(`m${i}`, d.topicos.length),
      nome: ler(d.nome) ?? "não encontrado",
      questoes: ler(d.questoes),
      peso: ler(d.peso),
    })),
    minutosPorDia: horas(120, 120, 120, 120, 120, 180, 0),
    progresso: [],
    ...resto,
  };
}
