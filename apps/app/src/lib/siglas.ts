/** Palavras que não distinguem uma matéria da outra. */
const PULA = /^(nocoes|conhecimentos|lingua|de|da|do|das|dos|e|em|a|o|na|no)$/;

/**
 * Sigla de 3 letras para o livro estreito: a primeira palavra que distingue a matéria. Se já foi usada, vale a palavra
 * seguinte. A ordem é a do edital, então a mesma lista dá sempre as mesmas siglas.
 */
export function comSiglas<M extends { nome: string }>(materias: readonly M[]): (M & { sigla: string })[] {
  const usadas = new Set<string>();
  return materias.map((materia) => {
    const palavras = materia.nome
      .normalize("NFD")
      .replace(/[^a-zA-Z ]/g, "")
      .toLowerCase()
      .split(" ")
      .filter((p) => p.length > 2 && !PULA.test(p));
    const opcoes = [...palavras.map((p) => p.slice(0, 3)), ...palavras.map((p) => p.charAt(0) + p.slice(2, 4))];
    const sigla = opcoes.find((o) => !usadas.has(o)) ?? `m${usadas.size + 1}`;
    usadas.add(sigla);
    return { ...materia, sigla: sigla.toUpperCase() };
  });
}
