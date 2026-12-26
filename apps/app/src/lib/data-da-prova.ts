import { LIMITES } from "@edital/cronograma";

import { diasEntre, dois, emUtc, type DataISO } from "./tempo";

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
  if (diasEntre(hoje, data) > LIMITES.diasAteAProva) return { erro: "A prova precisa ser nos próximos 5 anos." };
  return { data };
}
