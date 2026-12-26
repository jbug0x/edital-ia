import type { Plano, Tarefa } from "./plano.ts";

type TarefaComData = { tarefa: Tarefa; data: string };
type RefAssunto = { materia: string; topico: string | null };

export type Mudancas = {
  mudou: boolean;
  prova: { de: Plano["prova"]; para: Plano["prova"] } | null;
  situacao: { de: Plano["situacao"]; para: Plano["situacao"] } | null;
  /** Assuntos que entraram ou saíram do edital. */
  assuntosNovos: RefAssunto[];
  assuntosRetirados: RefAssunto[];
  /** O mesmo assunto em outra matéria. */
  assuntosMovidos: { topico: string; de: string; para: string }[];
  /** Assuntos que passaram a ficar para o fim, ou que voltaram ao plano. */
  foramParaOFim: RefAssunto[];
  voltaramAoPlano: RefAssunto[];
  /** A mesma tarefa em outro dia ou com outra duração. */
  tarefasAlteradas: { tarefa: Tarefa; data: { de: string; para: string }; minutos: { de: number; para: number } }[];
  tarefasNovas: TarefaComData[];
  /** Saíram sem terem sido feitas. */
  tarefasRetiradas: TarefaComData[];
};

/** O que mudou de um plano para o outro. Tarefa que está em `progresso` foi feita, e não conta como mudança. */
export function compararPlanos(antes: Plano, depois: Plano, progresso: readonly { tarefa: string }[] = []): Mudancas {
  const tarefas = (p: Plano) => new Map(p.dias.flatMap((d) => d.tarefas.map((tarefa) => [tarefa.id, { tarefa, data: d.data }] as const)));
  const assuntos = (p: Plano) => new Map(p.assuntos.map((a) => [JSON.stringify(a.topico === null ? { m: a.materia } : { t: a.topico }), a]));
  const ref = (a: RefAssunto): RefAssunto => ({ materia: a.materia, topico: a.topico });
  const feitas = new Set(progresso.map((p) => p.tarefa));
  const [ta, td, aa, ad] = [tarefas(antes), tarefas(depois), assuntos(antes), assuntos(depois)];

  const tarefasAlteradas: Mudancas["tarefasAlteradas"] = [];
  for (const [id, d] of td) {
    const a = ta.get(id);
    if (a && (a.data !== d.data || a.tarefa.minutos !== d.tarefa.minutos)) {
      tarefasAlteradas.push({ tarefa: d.tarefa, data: { de: a.data, para: d.data }, minutos: { de: a.tarefa.minutos, para: d.tarefa.minutos } });
    }
  }
  const eraParaOFim = (k: string) => aa.get(k)?.situacao === "para_o_fim";
  const m: Omit<Mudancas, "mudou"> = {
    prova: antes.prova.data === depois.prova.data && antes.prova.estimativa === depois.prova.estimativa ? null : { de: antes.prova, para: depois.prova },
    situacao: antes.situacao === depois.situacao ? null : { de: antes.situacao, para: depois.situacao },
    assuntosNovos: [...ad].filter(([k]) => !aa.has(k)).map(([, a]) => ref(a)),
    assuntosRetirados: [...aa].filter(([k]) => !ad.has(k)).map(([, a]) => ref(a)),
    assuntosMovidos: [...ad].flatMap(([k, a]) => {
      const de = aa.get(k)?.materia ?? a.materia;
      return a.topico === null || de === a.materia ? [] : [{ topico: a.topico, de, para: a.materia }];
    }),
    foramParaOFim: [...ad].filter(([k, a]) => aa.has(k) && a.situacao === "para_o_fim" && !eraParaOFim(k)).map(([, a]) => ref(a)),
    voltaramAoPlano: [...ad].filter(([k, a]) => a.situacao === "no_plano" && eraParaOFim(k)).map(([, a]) => ref(a)),
    tarefasAlteradas,
    tarefasNovas: [...td].filter(([id]) => !ta.has(id)).map(([, x]) => x),
    tarefasRetiradas: [...ta].filter(([id]) => !td.has(id) && !feitas.has(id)).map(([, x]) => x),
  };
  return { mudou: Object.values(m).some((v) => (Array.isArray(v) ? v.length > 0 : v !== null)), ...m };
}
