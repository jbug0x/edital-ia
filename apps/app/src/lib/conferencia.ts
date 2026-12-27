import { LIMITES } from "./limites";

import type { Assunto, MateriaConferida } from "@/dados/tipos";

const grande = (maximo: number) => `Use um número até ${maximo.toLocaleString("pt-BR")}.`;

/** O banco recusa o caractere nulo e meio par de UTF-16, que podem vir num texto colado. */
export const limparTexto = (texto: string) => texto.replaceAll("\0", "").replace(/\p{Surrogate}/gu, "").trim();

/** Aceita vírgula ou ponto: "1,5" vira 1.5. Outra coisa vira NaN. */
export const lerNumero = (texto: string) =>
  /^\d+([.,]\d+)?$/.test(texto.trim()) ? Number(texto.trim().replace(",", ".")) : NaN;
export const escreverNumero = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export const lerPeso = (texto: string): { peso: number } | { erro: string } => {
  if (!texto.trim()) return { erro: "Informe o peso." };
  const peso = lerNumero(texto);
  if (peso > LIMITES.peso) return { erro: grande(LIMITES.peso) };
  return peso > 0 ? { peso } : { erro: "Use um número, como 2 ou 1,5." };
};

/** Matérias em que falta o peso e a pessoa ainda não disse que o edital não traz. */
export const semPesoAResponder = (materias: readonly MateriaConferida[]) =>
  materias.filter((m) => m.peso === null && !m.pesoDispensado);

export type ErrosDaMateria = Partial<Record<"nome" | "questoes" | "peso" | "assuntos", string>>;

const linhas = (texto: string) => texto.split(/\r?\n/).map(limparTexto);
/** O que não cabe na lista colada. `outros`: os assuntos das outras matérias. */
export function erroNosAssuntos(texto: string, outros: number): string | undefined {
  const lidas = linhas(texto);
  const longa = lidas.findIndex((l) => l.length > LIMITES.letras);
  if (longa >= 0) return `A linha ${longa + 1} é longa demais. Ponha um assunto em cada linha.`;
  const total = outros + lidas.filter(Boolean).length;
  if (total > LIMITES.assuntos) return `São ${total.toLocaleString("pt-BR")} assuntos no edital, e cabem ${LIMITES.assuntos.toLocaleString("pt-BR")}. Junte alguns.`;
}

/**
 * Um assunto por linha. O id guarda o progresso, então o mesmo nome mantém o seu. Se a quantidade não mudou, a linha
 * trocada é uma correção, e também mantém.
 */
export function lerAssuntos(texto: string, antigos: readonly Assunto[], novoId: () => string): Assunto[] {
  const nomes = linhas(texto).filter(Boolean);
  const livres = [...antigos];
  const iguais = nomes.map((nome) => {
    const i = livres.findIndex((a) => a.nome === nome);
    return i < 0 ? null : livres.splice(i, 1)[0];
  });
  const corrigidos = nomes.length === antigos.length;
  return nomes.map((nome, i) => ({ nome, id: (iguais[i] ?? (corrigidos ? livres.shift() : undefined))?.id ?? novoId() }));
}

/** Confere o formulário de uma matéria. Em branco quer dizer que o edital não informa. */
export function lerMateria(campos: { nome: string; questoes: string; peso: string }) {
  const erros: ErrosDaMateria = {};
  const nome = limparTexto(campos.nome);
  const questoes = campos.questoes.trim() ? lerNumero(campos.questoes) : null;
  const peso = campos.peso.trim() ? lerNumero(campos.peso) : null;
  if (!nome) erros.nome = "Informe o nome da matéria.";
  if (questoes !== null && !(questoes > 0 && Number.isInteger(questoes))) erros.questoes = "Use um número inteiro, como 10.";
  if (peso !== null && !(peso > 0)) erros.peso = "Use um número, como 2 ou 1,5.";
  if (questoes !== null && questoes > LIMITES.questoes) erros.questoes = grande(LIMITES.questoes);
  if (peso !== null && peso > LIMITES.peso) erros.peso = grande(LIMITES.peso);
  if (Object.keys(erros).length) return { erros };
  return { valor: { nome, questoes, peso, pesoDispensado: peso === null } };
}

const lista = new Intl.ListFormat("pt-BR", { type: "conjunction" });
/** "A, B e C" */
export const listar = (nomes: readonly string[]) => lista.format(nomes);

export const NENHUM_PESO = "O edital não informa pesos. No plano, todas as matérias contam igual.";
export function semPesoEm(nomes: readonly string[]): string {
  const [conta, outras] = nomes.length === 1 ? ["ela conta", "às outras matérias"] : ["elas contam", "às outras"];
  return `O edital não informa o peso de ${listar(nomes)}. No plano, ${conta} igual ${outras}.`;
}

/** O aviso de peso que falta (D26) em Conferir, antes de haver plano. `null` quando não falta nenhum. */
export function avisoDePeso(materias: readonly { nome: string; peso: number | null }[]): string | null {
  const faltam = materias.filter((m) => m.peso === null);
  if (!faltam.length) return null;
  return faltam.length === materias.length ? NENHUM_PESO : semPesoEm(faltam.map((m) => m.nome));
}
