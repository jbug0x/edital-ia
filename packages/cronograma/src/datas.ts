/** Conta de dias em data civil (AAAA-MM-DD). `Date.UTC` não lê o relógio nem o fuso da máquina. */

const MS_POR_DIA = 86_400_000;
export const DIAS_DA_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;
export type DiaDaSemana = (typeof DIAS_DA_SEMANA)[number];

/** Dias desde 1970-01-01. A data já chega validada pelo esquema. */
export function numeroDoDia(data: string): number {
  return Date.UTC(Number(data.slice(0, 4)), Number(data.slice(5, 7)) - 1, Number(data.slice(8, 10))) / MS_POR_DIA;
}

export function dataDoNumero(dia: number): string {
  return new Date(dia * MS_POR_DIA).toISOString().slice(0, 10);
}

/** 1970-01-01 foi uma quinta-feira. */
export function diaDaSemana(dia: number): DiaDaSemana {
  return DIAS_DA_SEMANA[(((dia + 4) % 7) + 7) % 7] as DiaDaSemana;
}
