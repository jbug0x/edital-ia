import type { Progresso, Tarefa } from "@edital/cronograma";
import { abertasDeAntes, type Acompanhamento, type Registro, type Situacao } from "../../dados/plano/acompanhar";
import type { Respostas } from "../../dados/tipos";
import { DIAS, diaDaSemana, somarDias } from "../../lib/tempo";
import { diaNoFuso } from "./dia";
import type { DadosDoEdital } from "./formato";
import { LIMITES } from "./limites";

/* Do que está no banco para o que o cálculo do plano recebe. Tudo puro: o relógio entra como dado. */

export type Edital = { dados: DadosDoEdital; inicio: string | null; dadosAntes: DadosDoEdital | null; mudouEm: string | null };
export type LinhaDeProgresso = Progresso & Pick<Tarefa, "tipo" | "materia" | "topico"> & { assunto: string; parte: number | null };

/** Conta por caractere inteiro: cortar um emoji ao meio daria um texto que o banco recusa. */
const encurtar = (nome: string) => (nome.length > LIMITES.letrasNoProgresso ? `${[...nome.slice(0, LIMITES.letrasNoProgresso)].slice(0, -1).join("")}…` : nome);

export const paraLinha = ({ tarefa, assunto, progresso }: Registro): LinhaDeProgresso => ({
  ...progresso, tipo: tarefa.tipo, materia: tarefa.materia, topico: tarefa.topico, assunto: encurtar(assunto), parte: tarefa.parte?.numero ?? null,
});
const paraRegistro = ({ tarefa, data, minutos, terminouAssunto, tipo, materia, topico, assunto, parte }: LinhaDeProgresso): Registro => ({
  tarefa: {
    id: tarefa, tipo, materia, topico, minutos, revisao: null, terminaAssunto: terminouAssunto,
    parte: parte === null ? null : { numero: parte, total: parte },
  },
  assunto,
  progresso: { tarefa, data, minutos, terminouAssunto },
});

function respostasDe(d: DadosDoEdital): Respostas {
  const { confirmada, estimativa, data } = d.prova;
  return {
    cargo: d.cargo?.nome.valor ?? null,
    prova: confirmada && data.valor !== null ? { data: data.valor, estimativa } : null,
    materias: d.materias.map((m) => ({
      id: m.id,
      nome: m.nome.valor,
      questoes: m.questoes.valor,
      peso: m.peso.valor,
      assuntos: m.assuntos.map((a) => ({ id: a.id, nome: a.nome.valor })),
      pagina: m.nome.pagina,
      paginaDosAssuntos: m.assuntos.find((a) => a.nome.pagina !== null)?.nome.pagina ?? null,
      pesoDispensado: m.peso.estado === "corrigido" && m.peso.valor === null,
      situacao: m.nome.pagina === null ? "incluida" : [m.nome, m.questoes, m.peso, ...m.assuntos.map((a) => a.nome)].some((c) => c.estado === "corrigido") ? "corrigida" : "lida",
    })),
    minutosPorDia: d.minutosPorDia,
    niveis: Object.fromEntries(d.materias.map((m) => [m.id, m.nivel ?? undefined])) as Respostas["niveis"],
    soOMaisImportante: d.soOMaisImportante,
  };
}

const ultimo = (datas: (string | null)[]) => datas.reduce<string>((maior, d) => (d !== null && d > maior ? d : maior), "");

/** O dia de hoje para a pessoa. Quem muda de fuso não volta a um dia anterior ao que já registrou. */
export const hojeDe = (e: Edital, progresso: readonly { data: string }[], agora?: Date): string => diaDeHoje(e.dados.fuso, [e.inicio, e.mudouEm, ...progresso.map((p) => p.data)], agora);
/** `registrados`: os dias em que algo ficou guardado. */
export const diaDeHoje = (fuso: string, registrados: (string | null)[], agora?: Date): string => ultimo([diaNoFuso(fuso, agora), ...registrados]);

/**
 * O que ficou aberto sai do próprio progresso: é o plano do último dia em que algo aconteceu, comparado com o que
 * foi feito depois. Por isso não é preciso guardar o plano, nem gravar nada quando a pessoa só olha.
 */
export function acompanhamentoDe(e: Edital, progresso: readonly LinhaDeProgresso[], agora?: Date): Acompanhamento {
  const { inicio, dadosAntes, mudouEm } = e;
  const hoje = hojeDe(e, progresso, agora);
  const registros = progresso.map(paraRegistro);
  const respostas = respostasDe(e.dados);
  const atual = { hoje, respostas, registros, inicio, naFrente: [], antes: null, diasAbertos: [] };
  if (inicio === null) return atual;

  const mudouHoje = mudouEm === hoje && dadosAntes !== null;
  const respostasDeAntes = mudouHoje ? respostasDe(dadosAntes) : respostas;
  const situacaoEm = (dia: string): Situacao => ({ hoje: dia, respostas: respostasDeAntes, registros: registros.filter((r) => r.progresso.data <= dia) });
  const antesDeHoje = [inicio, mudouEm, ...progresso.map((p) => p.data)].filter((d) => d !== null && d < hoje);

  let antes: Situacao | null = null;
  if (antesDeHoje.length) {
    const doUltimoDia = situacaoEm(ultimo(antesDeHoje));
    if (abertasDeAntes({ ...atual, antes: doUltimoDia }).length) antes = doUltimoDia;
  }
  if (!antes && mudouHoje) antes = { ...situacaoEm(hoje), registros: registros.filter((r) => r.progresso.data < hoje) };

  // Dia com tempo livre e nada feito. O mapa da semana o separa da folga.
  const comEstudo = new Set(progresso.map((p) => p.data));
  const diasAbertos: string[] = [];
  const prova = respostas.prova?.data ?? hoje;
  if (DIAS.some((d) => respostas.minutosPorDia[d] > 0)) {
    for (let dia = inicio; dia < hoje && dia < prova; dia = somarDias(dia, 1)) {
      if (!comEstudo.has(dia) && respostas.minutosPorDia[diaDaSemana(dia)] > 0) diasAbertos.push(dia);
    }
  }
  return { ...atual, antes, diasAbertos };
}
