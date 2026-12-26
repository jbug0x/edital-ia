import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { NodePgSession, NodePgTransaction } from "drizzle-orm/node-postgres/session";
import { PgDialect } from "drizzle-orm/pg-core";
import pg from "pg";
import { z } from "zod";
import { resumirErro } from "./erros.ts";
import { Guarda } from "./guarda.ts";
import { CONEXOES_POR_POOL } from "./limites.ts";

/** Exige o pool: assim uma transação aberta não pode ser passada a comUsuario. */
export type Banco = NodePgDatabase & { $client: pg.Pool };
export type Transacao = Parameters<Parameters<NodePgDatabase["transaction"]>[0]>[0];

export function criarBanco(url: string): { db: Banco; encerrar(): Promise<void> } {
  // Limita só a espera por uma conexão. O prazo das consultas vem do papel (ver preparar.ts).
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 3_000, max: CONEXOES_POR_POOL });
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
 * Tira da conexão tudo que vale além da transação: contexto gravado na sessão, cursor WITH HOLD e
 * trava. Não usa DISCARD ALL, que apagaria as consultas preparadas que o `pg` pensa ainda existir.
 */
const LIMPEZA = "CLOSE ALL; RESET ALL; SELECT pg_advisory_unlock_all()";

/** Marca quem está dentro de comUsuario, inclusive depois de vários await. */
const emAndamento = new AsyncLocalStorage<{ aberto: boolean }>();

/** A conta foi excluída, ou nunca existiu. Vale para o site e para um item atrasado na fila. */
export class ContaInexistente extends Error {
  override name = "ContaInexistente";
  constructor() {
    super("A conta não existe");
  }
}

/**
 * Único caminho para dados de usuário. Falha se a conta não existir. O contexto vale só para esta transação, e a conexão volta
 * limpa ao pool. Quando `fn` termina, `tx` deixa de funcionar. Se sobrar consulta sem `await`,
 * tudo é desfeito e a chamada falha. Não pode ser chamada dentro de outra: as duas disputariam
 * o mesmo pool. Passe `tx` adiante.
 */
export async function comUsuario<T>(
  db: Banco,
  usuarioId: string,
  fn: (tx: Transacao) => Promise<T>,
): Promise<T> {
  const id = validarUsuarioId(usuarioId);
  if (emAndamento.getStore()?.aberto) throw new Error("comUsuario dentro de comUsuario: use o tx que já está aberto");

  const conexao = await db.$client.connect();
  const guarda = new Guarda(conexao);
  const marca = { aberto: true };
  // Sem db.transaction, porque o COMMIT precisa vir depois de a guarda fechar.
  const dialeto = new PgDialect();
  const sessao = new NodePgSession<Record<string, never>, Record<string, never>>(
    guarda as unknown as pg.PoolClient,
    dialeto,
    undefined,
  );
  const tx: Transacao = new NodePgTransaction(dialeto, sessao, undefined);

  /** Fecha a guarda, encerra a transação e limpa a conexão. Devolve o que o Postgres fez de fato. */
  const encerrar = async (comando: "COMMIT" | "ROLLBACK") => {
    guarda.fechar();
    marca.aberto = false;
    // O `pg` atende em fila: consulta que sobrou acaba antes, ainda nesta transação.
    const resultados = (await conexao.query(`${comando}; ${LIMPEZA}`)) as unknown as pg.QueryResult[];
    return resultados[0]?.command;
  };

  let limpa = false;
  try {
    await conexao.query("BEGIN");
    await conexao.query("select set_config('app.usuario_id', $1, true)", [id]);
    let resultado: T;
    try {
      // A RLS deixa ver só o id da própria conta.
      const { rowCount } = await conexao.query("select 1 from edital.contas where id = $1", [id]);
      if (rowCount !== 1) throw new ContaInexistente();
      resultado = await emAndamento.run(marca, () => fn(tx));
      if (guarda.fechar() > 0) throw new Error("comUsuario terminou com consulta em andamento: falta await");
    } catch (erro) {
      // O erro que interessa é o de `fn`, mesmo se o ROLLBACK também falhar.
      limpa = await encerrar("ROLLBACK").then(() => true, () => false);
      throw erro;
    }
    const feito = await encerrar("COMMIT");
    limpa = true;
    // Depois de uma consulta com erro, o Postgres troca o COMMIT por ROLLBACK e não avisa.
    if (feito !== "COMMIT") throw new Error("Nada foi gravado: uma consulta de comUsuario falhou e o erro foi ignorado");
    return resultado;
  } finally {
    // Sem certeza de que está limpa, a conexão é destruída em vez de voltar ao pool.
    conexao.release(!limpa);
  }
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
