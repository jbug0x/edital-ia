/* FICTÍCIO e fixo: mudar datas, horas ou matérias não refaz a conta. `montarPlano` depois chama @edital/cronograma. */
import { comSiglas } from "../../lib/siglas";
import { somarDias, type DataISO } from "../../lib/tempo";

import type { Dia, Edital, Falta, Plano, Respostas, Semana, Tarefa } from "../tipos";

const TERCA = "2027-01-12";
export const DIA = {
  terca: TERCA,
  quinta: somarDias(TERCA, 2),
  sexta: somarDias(TERCA, 3),
  sabado: somarDias(TERCA, 4),
  revisaoGeral: "2027-04-13",
};

type Extra = "continua" | "geral" | DataISO;
function t(materia: string, assunto: string, minutos: number, extra?: Extra): Tarefa {
  const estudadoEm = extra && extra !== "continua" && extra !== "geral" ? extra : null;
  return {
    id: [materia, assunto, extra ?? "novo"].join("|"),
    tipo: extra === "geral" ? "revisao_geral" : estudadoEm ? "revisao" : "estudo",
    materia, assunto, minutos, continuacao: extra === "continua", estudadoEm,
  };
}
const dias = (de: DataISO, tarefas: Tarefa[][], livre?: number): Dia[] =>
  tarefas.map((lista, i) => ({ data: somarDias(de, i), tarefas: lista, livre: i === livre }));
/** Para semanas em que o mesmo assunto volta igual em mais de um dia. */
const separarIds = (semana: Tarefa[][]) => semana.map((lista, i) => lista.map((x) => ({ ...x, id: `${x.id}|${i}` })));
const [ter, qua, qui, , sab, dom] = Array.from({ length: 7 }, (_, i) => somarDias(TERCA, i)) as [string, string, string, string, string, string, string];

const INTERPRETACAO = "Interpretação de texto";
const VERBAL = "Concordância verbal";
const PRINCIPIOS = "Princípios da administração pública";
const ORGANIZACAO = "Organização administrativa";
const DIREITOS = "Direitos e deveres individuais";
const PODERES = "Poderes da administração";
const ESTATUTO = "Estatuto dos servidores";

const NA_TERCA = [t("adm", PRINCIPIOS, 50), t("por", INTERPRETACAO, 40), t("dir", DIREITOS, 30)];
const NA_QUARTA = [t("adm", PRINCIPIOS, 15, ter), t("por", INTERPRETACAO, 15, ter), t("dir", DIREITOS, 60, "continua")];
const COMUM = dias(TERCA, [
  NA_TERCA,
  NA_QUARTA,
  [t("dir", DIREITOS, 15, qua), t("por", VERBAL, 45), t("adm", ORGANIZACAO, 60)],
  [],
  [t("por", VERBAL, 15, qui), t("adm", ORGANIZACAO, 15, qui), t("por", VERBAL, 60, "continua"), t("leg", ESTATUTO, 60), t("adm", ORGANIZACAO, 60, "continua"), t("mat", "Porcentagem", 30)],
  [t("leg", ESTATUTO, 15, sab), t("mat", "Porcentagem", 15, sab), t("dir", PODERES, 45), t("inf", "Planilhas", 45)],
  [t("dir", PODERES, 15, dom), t("inf", "Planilhas", 15, dom), t("dir", PODERES, 60, "continua")],
]);
/** A mesma semana depois que a quinta ficou aberta. */
const REFEITA = dias(TERCA, [
  NA_TERCA,
  NA_QUARTA,
  [],
  [],
  [t("dir", DIREITOS, 15, qua), t("por", VERBAL, 45), t("adm", ORGANIZACAO, 60), t("leg", ESTATUTO, 60), t("por", VERBAL, 60, "continua")],
  [t("leg", ESTATUTO, 15, sab), t("por", VERBAL, 15, sab), t("adm", ORGANIZACAO, 15, sab), t("dir", PODERES, 45), t("mat", "Porcentagem", 30)],
  [t("dir", PODERES, 15, dom), t("mat", "Porcentagem", 15, dom), t("inf", "Planilhas", 60)],
], 2);
const LONGA = dias(TERCA, [
  [
    t("dir", "Princípios constitucionais da administração pública: legalidade, impessoalidade, moralidade, publicidade e eficiência; responsabilidade civil do Estado e direito de regresso", 50),
    ...NA_TERCA.slice(1),
  ],
  ...COMUM.slice(1).map((d) => d.tarefas),
]);
const g = (materia: string, minutos: number) => t(materia, "Volta aos assuntos principais", minutos, "geral");
const REVISAO_GERAL = dias(DIA.revisaoGeral, separarIds([
  [g("adm", 60), g("por", 60)], [g("dir", 45), g("adm", 45)], [g("por", 60), g("leg", 60)], [],
  [g("adm", 60), g("dir", 60), g("por", 60), g("inf", 60)], [g("leg", 60), g("dir", 60)], [g("inf", 45), g("por", 45)],
]));

function com14Materias({ materias }: Edital): Dia[] {
  const n = (i: number, minutos: number, extra?: Extra) => t(`m${i}`, materias[i - 1]?.assuntos[0] ?? "", minutos, extra);
  return dias(TERCA, separarIds([
    [n(1, 60), n(7, 60)],
    [n(1, 15, ter), n(7, 15, ter), n(5, 60), n(2, 30)],
    [n(5, 15, qua), n(2, 15, qua), n(14, 120), n(4, 30)],
    [],
    [n(14, 15, qui), n(4, 15, qui), n(14, 60, "continua"), n(3, 90), n(6, 60), n(8, 60), n(12, 60)],
    [n(3, 15, sab), n(6, 15, sab), n(8, 15, sab), n(9, 60), n(10, 45), n(11, 30), n(13, 60)],
    [n(9, 15, dom), n(10, 15, dom), n(11, 15, dom), n(13, 15, dom), n(12, 15, sab), n(1, 15, ter), n(7, 15, ter), n(5, 15, qua)],
  ]));
}

export type Variante = "comum" | "refeita" | "assunto_longo" | "revisao_geral" | "muitas_materias" | "nao_cabe" | "deixou_de_caber";

/** Parte das 169 h de estudo que cada matéria recebe. */
const MINUTOS: Record<string, number> = { por: 2400, mat: 450, inf: 810, dir: 2280, adm: 3420, leg: 780 };
const FALTA: Falta = {
  porAtraso: false, minutos: 2340, minutosPorSemana: 780, aMaisPorSemana: 180, assuntosQueCabem: 29,
  paraOFim: [
    { materia: "mat", minutos: 720, assuntos: ["Juros simples", "Razão e proporção", "Equações do 1º grau", "Leitura de gráficos"] },
    { materia: "inf", minutos: 840, assuntos: ["Navegadores", "Correio eletrônico", "Arquivos e pastas", "Cópias de segurança"] },
    { materia: "leg", minutos: 780, assuntos: ["Código de ética", "Plano de carreira", "Transparência"] },
  ],
};

/** O dia comum: usado também na página inicial. */
export const SEMANA_COMUM: Semana = { numero: 1, de: TERCA, ate: somarDias(TERCA, 6), dias: COMUM, revisaoGeral: false };

function semanaDa(variante: Variante, edital: Edital): Semana {
  if (variante === "revisao_geral") {
    return { numero: 14, de: DIA.revisaoGeral, ate: somarDias(DIA.revisaoGeral, 6), dias: REVISAO_GERAL, revisaoGeral: true };
  }
  if (variante === "refeita" || variante === "deixou_de_caber") return { ...SEMANA_COMUM, dias: REFEITA };
  if (variante === "assunto_longo") return { ...SEMANA_COMUM, dias: LONGA };
  if (variante === "muitas_materias") return { ...SEMANA_COMUM, dias: com14Materias(edital) };
  return SEMANA_COMUM;
}

/**
 * Único ponto que monta plano. Aproveita da pessoa só a data, os nomes, os pesos e os níveis: o resto é fixo.
 * `null` sem a data confirmada (D21).
 */
export function montarPlano(edital: Edital, respostas: Respostas, variante: Variante): Plano | null {
  if (!respostas.prova) return null;
  const semana = semanaDa(variante, edital);
  // A matéria que a pessoa tirou continua no plano fixo, com o nome do edital.
  const tiradas = edital.materias.filter((m) => !respostas.materias.some((r) => r.id === m.id));
  const naoCabe = variante === "nao_cabe" || variante === "deixou_de_caber";
  return {
    prova: respostas.prova,
    falta: naoCabe && !respostas.soOMaisImportante ? { ...FALTA, porAtraso: variante === "deixou_de_caber" } : null,
    semana,
    totalDeSemanas: 15,
    totalDeAssuntos: 40,
    minutos: 11_490,
    materias: comSiglas([...respostas.materias, ...tiradas]).map(({ id, nome, sigla, questoes, peso }) => ({
      id, nome, sigla, questoes, peso, nivel: respostas.niveis[id] ?? "nunca", minutos: MINUTOS[id] ?? 0,
    })),
    revisaoGeral: { de: DIA.revisaoGeral, ate: "2027-04-24", minutos: 1350 },
    gratisAte: semana.numero === 1 ? semana.ate : null,
    refeitoPor: variante === "refeita" || variante === "deixou_de_caber" ? DIA.quinta : null,
  };
}
