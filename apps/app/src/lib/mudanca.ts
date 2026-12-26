import type { Mudanca } from "@/dados/tipos";

import { listar } from "./conferencia";
import { diaDaSemana, diaEMes, diasEntre, nomeDoDia, tempo, type DataISO } from "./tempo";

type DiaAberto = { data: DataISO; tarefas: readonly { minutos: number }[] };
const masculino = (data: DataISO) => ["sab", "dom"].includes(diaDaSemana(data));
const nome = (data: DataISO) => nomeDoDia(data).toLowerCase();

/** "Quinta ficou aberta", "Sexta e sábado ficaram abertos" ou "5 dias ficaram abertos". */
export function dizerAbertos(dias: readonly DiaAberto[], hoje: DataISO): string {
  const datas = dias.map((d) => d.data);
  const [primeira] = datas;
  if (!primeira) return "";
  // O nome do dia só serve para a última semana.
  const perto = diasEntre(primeira, hoje) < 7;
  if (datas.length > 2 || (datas.length > 1 && !perto)) return `${datas.length} dias ficaram abertos`;
  if (!perto) return `O dia ${diaEMes(primeira)} ficou aberto`;
  const nomes = listar(datas.map(nome));
  const fim = datas.some(masculino) ? "o" : "a";
  return `${nomes.charAt(0).toUpperCase()}${nomes.slice(1)} ${datas.length > 1 ? `ficaram abert${fim}s` : `ficou abert${fim}`}`;
}

/** A primeira frase de "O plano foi refeito". */
export function explicarMudanca({ diasAbertos, voltouTudo }: Pick<Mudanca, "diasAbertos" | "voltouTudo">, hoje: DataISO): string {
  const [dia] = diasAbertos;
  if (!dia) return "O tempo até a prova foi dividido de novo, com as suas respostas de agora.";
  if (!voltouTudo) return `${dizerAbertos(diasAbertos, hoje)}, e o tempo que resta foi dividido de novo.`;
  const minutos = tempo(diasAbertos.flatMap((d) => d.tarefas).reduce((a, t) => a + t.minutos, 0));
  const quando = diasAbertos.length > 1 ? "desses dias" : diasEntre(dia.data, hoje) < 7 ? `de ${nome(dia.data)}` : `de ${diaEMes(dia.data)}`;
  return `As tarefas ${quando}, ${minutos}, voltaram para o plano.`;
}

/** "hoje" ou "qui 14/01". */
export const dizerDiaCurto = (data: DataISO, hoje: DataISO) => (data === hoje ? "hoje" : `${nome(data).slice(0, 3)} ${diaEMes(data)}`);
