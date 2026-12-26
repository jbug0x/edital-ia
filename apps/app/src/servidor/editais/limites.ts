import { LIMITES as DO_MOTOR } from "@edital/cronograma";

const MINUTO = 60;

/**
 * Por conta. O motor aceita 5.000 assuntos e 50.000 registros, mas aí um plano ocupa o servidor por até 0,8 s, e
 * nesse tempo ninguém mais é atendido. Com os números daqui, o pior caso medido fica perto de 0,5 s. O maior cargo
 * das fichas de `avaliacao/` tem 80 assuntos e ocupa 56 KB.
 */
export const LIMITES = {
  editais: 10,
  materias: DO_MOTOR.materias,
  assuntos: 2_000,
  /** Somando todos os editais da pessoa. São 10 tarefas por dia durante mais de 5 anos. */
  progresso: 20_000,
  tarefasPorPedido: 100,
  corpoDosDados: 512 * 1024,
  /** Pedidos por janela. */
  gravar: { janelaS: 15 * MINUTO, conta: 300 },
  /** Ver o plano, montar e marcar: tudo que roda o motor. */
  calcular: { janelaS: 15 * MINUTO, conta: 200 },
  exportar: { janelaS: 60 * MINUTO, conta: 5 },
} as const;
