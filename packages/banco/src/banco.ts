import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { z } from "zod";
import { resumirErro } from "./erros.ts";

/** Exige o pool: assim uma transação aberta não pode ser passada a comUsuario. */
export type Banco = NodePgDatabase & { $client: pg.Pool };
export type Transacao = Parameters<Parameters<NodePgDatabase["transaction"]>[0]>[0];

export function criarBanco(url: string): { db: Banco; encerrar(): Promise<void> } {
  // Limita só a espera por uma conexão. Consulta em andamento não tem limite aqui.
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 3_000 });
  // Sem ouvinte, a queda de uma conexão derruba o processo: no cliente, quando está em uso;
  // no pool, quando está ociosa.
  pool.on("connect", (cliente) => {
    cliente.on("error", (erro) => {
      console.error(`Conexão com o banco caiu (${resumirErro(erro)})`);
    });
  });
  pool.on("error", () => undefined);
  return { db: drizzle({ client: pool }), encerrar: () => pool.end() };
}

/** Lança se não for um UUID. Não repete o valor recebido na mensagem. */
export function validarUsuarioId(usuarioId: string): string {
  // guid aceita qualquer versão de UUID, como o Postgres.
  const resultado = z.guid().safeParse(usuarioId);
  if (!resultado.success) throw new Error("O id do usuário não é um UUID válido");
  return resultado.data;
}

/**
 * Único caminho para dados de usuário. O contexto vale só para esta transação:
 * o Postgres o descarta no COMMIT ou ROLLBACK, antes de a conexão voltar ao pool.
 * Não guarde `tx` para usar depois que `fn` terminar.
 */
export async function comUsuario<T>(
  db: Banco,
  usuarioId: string,
  fn: (tx: Transacao) => Promise<T>,
): Promise<T> {
  const id = validarUsuarioId(usuarioId);
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.usuario_id', ${id}, true)`);
    return fn(tx);
  });
}

/**
 * Lança em poucos segundos mesmo se o Postgres congelar com a conexão aberta. O limite vale só
 * para esta consulta e, quando estoura, o pool destrói a conexão em vez de reaproveitá-la.
 * Usa o pool direto porque o Drizzle não aceita limite por consulta.
 */
export async function verificarBanco(db: Banco): Promise<void> {
  const consulta: pg.QueryConfig & { query_timeout: number } = { text: "select 1", query_timeout: 3_000 };
  await db.$client.query(consulta);
}
