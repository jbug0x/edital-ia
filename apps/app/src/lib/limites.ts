/**
 * Cópia dos limites que o motor e o servidor conferem, para avisar antes de enviar. Importar os deles traria o motor
 * e o Zod para o navegador. O teste confere se os números continuam iguais.
 */
export const LIMITES = {
  materias: 100,
  /** Em todo o edital. */
  assuntos: 2_000,
  /** Letras em um nome. */
  letras: 2_000,
  questoes: 1_000,
  peso: 1_000,
  diasAteAProva: 1_830,
  tarefasPorPedido: 100,
} as const;
