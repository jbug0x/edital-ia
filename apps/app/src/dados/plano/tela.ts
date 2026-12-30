import { compararPlanos, type Plano as PlanoDoMotor, type Tarefa as TarefaDoMotor } from "@edital/cronograma";

import { capaDe } from "../../lib/capas";
import { somarMinutos } from "../../lib/progresso";
import { comSiglas } from "../../lib/siglas";
import { diasEntre, somarDias, type DataISO } from "../../lib/tempo";
import { listaDe } from "../../lib/utils";
import type { Dia, Falta, MinutosPorDia, Mudanca, Plano, Respostas, Semana, Tarefa } from "../tipos";
import { abertasDeAntes, entradaDoMotor, gerar, nomeDoAssunto, type Acompanhamento, type Situacao } from "./acompanhar";
import { explicarAviso } from "./avisos";

/* Da saída do motor (ids e códigos) para o que as telas mostram (nomes e textos). Não decide nada do plano. */

const totalDaSemana = (m: MinutosPorDia) => Object.values(m).reduce((a, b) => a + b, 0);

/** Um dia da linha do tempo, ainda com a tarefa do motor. `assunto`: o nome guardado, se ele já saiu do edital. */
type NaLinha = { tarefa: TarefaDoMotor; minutos: number; assunto?: string };

/** O que já foi feito e o que falta, por dia, com os nomes. Matéria que saiu do edital não aparece. */
function linhaDoTempo({ respostas, registros }: Situacao, motor: PlanoDoMotor): Map<DataISO, Tarefa[]> {
  const porDia = new Map<DataISO, NaLinha[]>();
  const por = (data: DataISO, x: NaLinha) => listaDe(porDia, data).push(x);
  for (const r of registros) por(r.progresso.data, { tarefa: r.tarefa, minutos: r.progresso.minutos, assunto: r.assunto });
  for (const d of motor.dias) for (const tarefa of d.tarefas) por(d.data, { tarefa, minutos: tarefa.minutos });

  const materias = new Set(respostas.materias.map((m) => m.id));
  const ultimoEstudo = new Map<string, DataISO>();
  const pronta = new Map<DataISO, Tarefa[]>();
  for (const data of [...porDia.keys()].sort()) {
    const doDia = listaDe(porDia, data).filter((x) => materias.has(x.tarefa.materia));
    pronta.set(data, doDia.map((x) => ({ ...traduzir(respostas, x), estudadoEm: x.tarefa.tipo === "revisao" ? (ultimoEstudo.get(chave(x.tarefa)) ?? null) : null })));
    // Só depois do dia inteiro: a revisão diz quando a pessoa estudou antes.
    for (const { tarefa } of doDia) if (tarefa.tipo === "estudo") ultimoEstudo.set(chave(tarefa), data);
  }
  return pronta;
}
/** O id do assunto é único no edital inteiro. */
const chave = (t: Pick<TarefaDoMotor, "materia" | "topico">) => (t.topico === null ? `m:${t.materia}` : `t:${t.topico}`);
const traduzir = (respostas: Respostas, { tarefa, minutos, assunto }: NaLinha): Tarefa => ({
  id: tarefa.id,
  tipo: tarefa.tipo,
  materia: tarefa.materia,
  assunto: nomeDoAssunto(respostas, tarefa) ?? assunto ?? "",
  minutos,
  continuacao: (tarefa.parte?.numero ?? 1) > 1,
  estudadoEm: null,
});

function separarSemanas(dias: Dia[]): Semana[] {
  return Array.from({ length: Math.ceil(dias.length / 7) }, (_, i) => {
    const daSemana = dias.slice(i * 7, i * 7 + 7);
    const tarefas = daSemana.flatMap((d) => d.tarefas);
    return {
      numero: i + 1,
      de: (daSemana[0] as Dia).data,
      ate: (daSemana.at(-1) as Dia).data,
      dias: daSemana,
      minutos: somarMinutos(tarefas),
      revisaoGeral: tarefas.length > 0 && tarefas.every((t) => t.tipo === "revisao_geral"),
    };
  });
}

const minutosPorMateria = (linha: Map<DataISO, Tarefa[]>) => {
  const total = new Map<string, number>();
  for (const t of [...linha.values()].flat()) if (t.tipo !== "revisao_geral") total.set(t.materia, (total.get(t.materia) ?? 0) + t.minutos);
  return total;
};

function dizerFalta(motor: PlanoDoMotor, respostas: Respostas, porAtraso: boolean): Falta | null {
  const { falta } = motor;
  if (!falta) return null;
  const minutosPorSemana = totalDaSemana(respostas.minutosPorDia);
  const { semana, semanaComRevisoes } = falta;
  const sugestoes = [
    ...(semana && semana.minutos !== semanaComRevisoes?.minutos ? [{ comRevisoes: false, ...semana }] : []),
    ...(semanaComRevisoes ? [{ comRevisoes: true, ...semanaComRevisoes }] : []),
  ].map(({ comRevisoes, minutos, minutosPorDia }) => ({ comRevisoes, minutosPorDia, aMaisPorSemana: minutos - minutosPorSemana }));
  const porMateria = new Map<string, string[]>();
  for (const f of falta.paraOFim) listaDe(porMateria, f.materia).push(nomeDoAssunto(respostas, f) ?? "");
  return {
    porAtraso,
    minutos: falta.minutos,
    minutosPorSemana,
    sugestoes,
    assuntosQueCabem: motor.assuntos.length - falta.paraOFim.length,
    paraOFim: [...porMateria].map(([materia, assuntos]) => ({ materia, assuntos })),
    todasAsMateriasNoPlano: !motor.avisos.some((a) => a.codigo === "materias_sem_estudo"),
  };
}

/** Sem hoje nem progresso: só o que a pessoa responde. */
const soRespostas = (s: Situacao) => JSON.stringify({ ...entradaDoMotor(s), hoje: null, progresso: null });

function dizerMudanca(a: Acompanhamento, motor: PlanoDoMotor, linha: Map<DataISO, Tarefa[]>): Mudanca | null {
  const { antes, respostas, registros } = a;
  const motorDeAntes = antes && gerar(antes);
  if (!antes || !motorDeAntes) return null;
  const m = compararPlanos(motorDeAntes, motor, registros.map((r) => r.progresso));
  const diasAbertos = abertasDeAntes(a).map(({ data, tarefas }) => ({
    data, tarefas: tarefas.map((tarefa) => traduzir(antes.respostas, { tarefa, minutos: tarefa.minutos })),
  }));
  if (!m.mudou && !diasAbertos.length) return null;

  const materia = (id: string) => [...respostas.materias, ...antes.respostas.materias].find((x) => x.id === id)?.nome ?? "";
  const nomear = (lista: { materia: string; topico: string | null }[]) =>
    lista.map((x) => ({ materia: materia(x.materia), assunto: nomeDoAssunto(respostas, x) ?? nomeDoAssunto(antes.respostas, x) ?? "" }));

  const mudouResposta = soRespostas(antes) !== soRespostas(a);
  const linhaDeAntes = linhaDoTempo(antes, motorDeAntes);
  const [de, para] = [linhaDeAntes, linha].map((l) => somarMinutos([...l.values()].flat())) as [number, number];
  const [minutosDe, minutosPara] = [minutosPorMateria(linhaDeAntes), minutosPorMateria(linha)];
  const noPlano = new Set(motor.dias.flatMap((d) => d.tarefas.map((t) => t.id)));
  return {
    diasAbertos,
    voltouTudo: diasAbertos.every((d) => d.tarefas.every((t) => noPlano.has(t.id))),
    prova: m.prova && m.prova.de.data !== m.prova.para.data ? { de: m.prova.de.data, para: m.prova.para.data } : null,
    minutos: mudouResposta && de !== para ? { de, para } : null,
    tempoPorMateria: mudouResposta
      ? [...new Set([...minutosPara.keys(), ...minutosDe.keys()])]
          .map((id) => ({ materia: materia(id), de: minutosDe.get(id) ?? 0, para: minutosPara.get(id) ?? 0 }))
          .filter((x) => x.de !== x.para)
          .sort((x, y) => Math.abs(y.para - y.de) - Math.abs(x.para - x.de))
      : [],
    deDia: m.tarefasAlteradas
      .filter((x) => x.data.de !== x.data.para)
      .map((x) => ({ tarefa: traduzir(respostas, { tarefa: x.tarefa, minutos: x.minutos.para }), ...x.data }))
      .sort((x, y) => x.para.localeCompare(y.para)),
    foramParaOFim: nomear(m.foramParaOFim),
    voltaram: nomear(m.voltaramAoPlano),
    novos: nomear(m.assuntosNovos),
    retirados: nomear(m.assuntosRetirados),
  };
}

/** O plano que as telas leem. `null` até a pessoa montar, ou sem data e matérias. */
export function montarPlano(a: Acompanhamento): Plano | null {
  const { hoje, inicio, respostas } = a;
  const motor = gerar(a);
  if (!inicio || !motor) return null;
  const linha = linhaDoTempo(a, motor);

  const vespera = somarDias(motor.prova.data, -1);
  const ultimo = vespera > inicio ? vespera : inicio;
  const dias = Array.from({ length: diasEntre(inicio, ultimo) + 1 }, (_, i): Dia => {
    const data = somarDias(inicio, i);
    return { data, tarefas: linha.get(data) ?? [], livre: a.diasAbertos.includes(data) };
  });
  const semanas = separarSemanas(dias);

  const tarefas = [...linha.values()].flat();
  const geral = tarefas.filter((t) => t.tipo === "revisao_geral");
  const diasDeGeral = dias.filter((d) => d.tarefas.some((t) => t.tipo === "revisao_geral"));
  const porMateria = minutosPorMateria(linha);
  const mudanca = dizerMudanca(a, motor, linha);
  const cabiaAntes = a.antes !== null && gerar(a.antes)?.situacao === "cabe";
  const nomeDa = (id: string) => respostas.materias.find((m) => m.id === id)?.nome ?? "";
  return {
    prova: motor.prova,
    situacao: motor.situacao,
    falta: dizerFalta(motor, respostas, cabiaAntes && (mudanca?.diasAbertos.length ?? 0) > 0),
    semanas,
    semanaDeHoje: Math.min(semanas.length - 1, Math.max(0, Math.floor(diasEntre(inicio, hoje) / 7))),
    totalDeAssuntos: motor.assuntos.length,
    minutos: somarMinutos(tarefas),
    materias: comSiglas(respostas.materias).map(({ id, nome, sigla, questoes, peso }, i) => ({
      id, nome, sigla, capa: capaDe(i), questoes, peso, nivel: respostas.niveis[id] ?? "nunca", minutos: porMateria.get(id) ?? 0,
    })),
    revisaoGeral: diasDeGeral.length
      ? { de: (diasDeGeral[0] as Dia).data, ate: (diasDeGeral.at(-1) as Dia).data, minutos: somarMinutos(geral) }
      : null,
    avisos: motor.situacao === "encerrado" ? [] : motor.avisos.map((x) => explicarAviso(x, nomeDa)).filter((x) => x !== null),
    mudanca,
  };
}
