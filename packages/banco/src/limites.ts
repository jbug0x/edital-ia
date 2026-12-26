/** Máximo de conexões de cada pool: o de `criarBanco` e o da fila. */
export const CONEXOES_POR_POOL = 10;

export type LimitesDoPapel = {
  conexoes: number;
  /** Tempo máximo de uma consulta. "0" é sem limite. */
  consulta: string;
  /** Tempo máximo de uma transação parada, sem consulta em andamento. */
  transacaoParada: string;
};

/**
 * Cada serviço tem dois pools (dados e fila). O dobro disso cobre a troca de versão, com o processo
 * antigo e o novo no ar. A migração usa um pool e uma conexão. A soma, 91, cabe nas 97 que o
 * Postgres deixa para papéis comuns (max_connections 100, menos 3 do superusuário).
 *
 * Os prazos protegem de erro nosso, e não de invasor: um papel pode mudar os próprios prazos.
 * O teto de conexões só o superusuário muda.
 */
export const LIMITES = {
  edital_dono: { conexoes: CONEXOES_POR_POOL + 1, consulta: "0", transacaoParada: "60s" },
  edital_app: { conexoes: 4 * CONEXOES_POR_POOL, consulta: "15s", transacaoParada: "15s" },
  // A manutenção do pg-boss roda com este papel e pode demorar mais que uma tela.
  edital_worker: { conexoes: 4 * CONEXOES_POR_POOL, consulta: "60s", transacaoParada: "60s" },
} as const satisfies Record<string, LimitesDoPapel>;
