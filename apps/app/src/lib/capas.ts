/*
 * A capa de cada matéria: cor e estampa. Sai da posição da matéria no edital, então é a mesma em toda tela e em toda
 * semana. São 36 capas até repetir. O nome aparece sempre em texto: a capa ajuda a achar, e não diz qual é a matéria.
 */
const CORES = ["rosa", "amarela", "azul", "laranja", "creme", "lilas"] as const;
const ESTAMPAS = ["fita", "cantoneira", "furos", "listras", "dupla", "xadrez"] as const;
/** A estampa da primeira volta de cada cor. Na volta seguinte, a cor passa para a próxima estampa. */
const PRIMEIRA = [0, 1, 2, 3, 0, 4] as const;

export const CAPAS_SEM_REPETIR = CORES.length * ESTAMPAS.length;

/** As classes da capa. O desenho está em estilos/livros.css. */
export function capaDe(posicao: number): string {
  const cor = posicao % CORES.length;
  const volta = Math.floor(posicao / CORES.length);
  return `capa-${CORES[cor]} estampa-${ESTAMPAS[((PRIMEIRA[cor] as number) + volta) % ESTAMPAS.length]}`;
}

const QUARTO_DE_HORA = 15;
/** Uma semana de 12 h por dia. Acima disso não há plano. */
const MAIOR = 336;

/** O tempo vira medida: uma unidade por 15 minutos, o menor pedaço do plano. */
export const unidades = (minutos: number) => Math.min(MAIOR, Math.max(minutos > 0 ? 1 : 0, Math.round(minutos / QUARTO_DE_HORA)));
/** Classe que põe a medida em --tam. */
export const tam = (minutos: number) => `tam-${unidades(minutos)}`;
/** De 0 a 100, para comparar tempos que passam de uma semana. */
export const tamRelativo = (minutos: number, maior: number) => `tam-${maior > 0 ? Math.round((minutos / maior) * 100) : 0}`;
