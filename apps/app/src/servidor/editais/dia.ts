export const FUSO_PADRAO = "America/Sao_Paulo";

/** Só nome de lugar. O Intl também aceita "+05:00", que não segue mudança de horário. */
export function ehFuso(nome: string): boolean {
  if (!/^[A-Za-z][\w/+-]{0,63}$/.test(nome)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: nome });
    return true;
  } catch {
    return false;
  }
}

/** O dia (AAAA-MM-DD) em que a pessoa está. */
export function diaNoFuso(fuso: string, agora = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(agora);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
}
