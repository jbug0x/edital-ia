/** Minutos e datas do jeito que o design escreve. Data é sempre "AAAA-MM-DD", sem hora nem fuso. */

export type DataISO = string;

export const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;
export type DiaDaSemana = (typeof DIAS)[number];
export const NOME_DO_DIA: Record<DiaDaSemana, string> = {
  dom: "Domingo",
  seg: "Segunda",
  ter: "Terça",
  qua: "Quarta",
  qui: "Quinta",
  sex: "Sexta",
  sab: "Sábado",
};
const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const UM_DIA = 86_400_000;

const dois = (n: number) => String(n).padStart(2, "0");
const emUtc = (data: DataISO) => new Date(`${data}T00:00:00Z`);

/** 90 vira "1h30"; 45, "45 min"; 240, "4h". */
export function tempo(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (!horas) return `${resto} min`;
  return `${horas}h${resto ? dois(resto) : ""}`;
}

/** Para as colunas estreitas do mapa: "45m". */
export const tempoCurto = (minutos: number) => tempo(minutos).replace(" min", "m");

export const diaDaSemana = (data: DataISO): DiaDaSemana => DIAS[emUtc(data).getUTCDay() as 0];
export const nomeDoDia = (data: DataISO) => NOME_DO_DIA[diaDaSemana(data)];
export const somarDias = (data: DataISO, dias: number): DataISO =>
  new Date(emUtc(data).getTime() + dias * UM_DIA).toISOString().slice(0, 10);
export const diasEntre = (de: DataISO, ate: DataISO) =>
  Math.round((emUtc(ate).getTime() - emUtc(de).getTime()) / UM_DIA);

/** "25/04" */
export const diaEMes = (data: DataISO) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
/** "25/04/2027" */
export const dataInteira = (data: DataISO) => `${diaEMes(data)}/${data.slice(0, 4)}`;
/** "Terça, 12 de janeiro" */
export const porExtenso = (data: DataISO) =>
  `${nomeDoDia(data)}, ${Number(data.slice(8, 10))} de ${MESES[Number(data.slice(5, 7)) - 1]}`;

/** Quando a pessoa estudou o assunto que revisa em `dia`: "ontem", "na quinta", "no sábado", "em 12/01". */
export function quandoEstudou(estudadoEm: DataISO, dia: DataISO): string {
  const dias = diasEntre(estudadoEm, dia);
  if (dias === 1) return "ontem";
  if (dias < 1 || dias > 6) return `em ${diaEMes(estudadoEm)}`;
  const nome = diaDaSemana(estudadoEm);
  return `${nome === "sab" || nome === "dom" ? "no" : "na"} ${NOME_DO_DIA[nome].toLowerCase()}`;
}

/** O mais longe que o motor do plano aceita. */
const MAXIMO_DE_DIAS = 1_830;

/** Lê os três campos da data da prova. O erro diz o que fazer. */
export function lerData(
  campos: { dia: string; mes: string; ano: string },
  hoje: DataISO,
): { data: DataISO } | { erro: string } {
  const [dia, mes, ano] = [campos.dia, campos.mes, campos.ano].map((c) => c.trim()) as [string, string, string];
  if (!dia || !mes || !ano) return { erro: "Preencha dia, mês e ano." };
  const naoExiste = { erro: "Essa data não existe. Confira dia, mês e ano." };
  if (![dia, mes].every((c) => /^\d{1,2}$/.test(c)) || !/^2\d{3}$/.test(ano)) return naoExiste;
  const data = `${ano}-${dois(Number(mes))}-${dois(Number(dia))}`;
  const lida = emUtc(data);
  // 31/02 vira 03/03: se a volta não bate, a data não existe.
  if (Number.isNaN(lida.getTime()) || lida.toISOString().slice(0, 10) !== data) return naoExiste;
  if (data <= hoje) return { erro: "A prova precisa ser depois de hoje." };
  if (diasEntre(hoje, data) > MAXIMO_DE_DIAS) return { erro: "A prova precisa ser nos próximos 5 anos." };
  return { data };
}
