import type { MateriaConferida } from "@/dados/tipos";

/** Aceita vírgula ou ponto: "1,5" vira 1.5. Outra coisa vira NaN. */
export const lerNumero = (texto: string) =>
  /^\d+([.,]\d+)?$/.test(texto.trim()) ? Number(texto.trim().replace(",", ".")) : NaN;
export const escreverNumero = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export const lerPeso = (texto: string): { peso: number } | { erro: string } => {
  if (!texto.trim()) return { erro: "Informe o peso." };
  const peso = lerNumero(texto);
  return peso > 0 ? { peso } : { erro: "Use um número, como 2 ou 1,5." };
};

/** Matérias em que falta o peso e a pessoa ainda não disse que o edital não traz. */
export const semPesoAResponder = (materias: readonly MateriaConferida[]) =>
  materias.filter((m) => m.peso === null && !m.pesoDispensado);

export type ErrosDaMateria = Partial<Record<"nome" | "questoes" | "peso", string>>;

/** Confere o formulário de uma matéria. Em branco quer dizer que o edital não informa. */
export function lerMateria(campos: { nome: string; questoes: string; peso: string; assuntos: string }) {
  const erros: ErrosDaMateria = {};
  const nome = campos.nome.trim();
  const questoes = campos.questoes.trim() ? lerNumero(campos.questoes) : null;
  const peso = campos.peso.trim() ? lerNumero(campos.peso) : null;
  if (!nome) erros.nome = "Informe o nome da matéria.";
  if (questoes !== null && !(questoes > 0 && Number.isInteger(questoes))) erros.questoes = "Use um número inteiro, como 10.";
  if (peso !== null && !(peso > 0)) erros.peso = "Use um número, como 2 ou 1,5.";
  if (Object.keys(erros).length) return { erros };
  const assuntos = campos.assuntos.split("\n").map((a) => a.trim()).filter(Boolean);
  return { valor: { nome, questoes, peso, pesoDispensado: peso === null, assuntos } };
}

const lista = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** O aviso de peso que falta (D26), igual em Conferir e no plano. `null` quando não falta nenhum. */
export function avisoDePeso(materias: readonly { nome: string; peso: number | null }[]): string | null {
  const faltam = materias.filter((m) => m.peso === null);
  if (!faltam.length) return null;
  if (faltam.length === materias.length) return "O edital não informa pesos. No plano, todas as matérias contam igual.";
  const [conta, outras] = faltam.length === 1 ? ["ela conta", "às outras matérias"] : ["elas contam", "às outras"];
  return `O edital não informa o peso de ${lista.format(faltam.map((m) => m.nome))}. No plano, ${conta} igual ${outras}.`;
}
