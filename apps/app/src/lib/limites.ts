/**
 * Cópia dos limites que o servidor confere, para avisar antes de enviar. Importar os dele traria o motor e o Zod para
 * o navegador. O teste confere se os números continuam iguais.
 */
export const LIMITES = {
  materias: 50,
  /** Em todo o edital. */
  assuntos: 1_000,
  /** Letras em um nome. */
  letras: 300,
  /** Um tópico de edital às vezes é um parágrafo. */
  letrasDoAssunto: 1_500,
  questoes: 1_000,
  peso: 1_000,
  /** 2 anos. */
  diasAteAProva: 730,
  tarefasPorPedido: 100,
} as const;
