import type pg from "pg";

/**
 * Entrega ao Drizzle a conexão de um único `comUsuario`. Depois de fechada, recusa qualquer
 * consulta: a conexão real já pode estar com outra conta.
 */
export class Guarda {
  #conexao: pg.PoolClient;
  #aberta = true;
  #pendentes = 0;

  constructor(conexao: pg.PoolClient) {
    this.#conexao = conexao;
  }

  /** Só promessas. Cursor e callback terminam fora da vista daqui, por isso são recusados. */
  async query(consulta: string | pg.QueryConfig, valores?: unknown[], ...resto: unknown[]): Promise<pg.QueryResult> {
    if (!this.#aberta) throw new Error("A transação de comUsuario já terminou: não guarde tx e use await em toda consulta");
    if (typeof valores === "function" || resto.length > 0 || (typeof consulta === "object" && "submit" in consulta)) {
      throw new Error("comUsuario não aceita cursor nem callback");
    }
    this.#pendentes++;
    try {
      return await this.#conexao.query(consulta, valores);
    } finally {
      this.#pendentes--;
    }
  }

  /** Devolve quantas consultas ainda estavam em andamento. */
  fechar(): number {
    this.#aberta = false;
    return this.#pendentes;
  }
}
