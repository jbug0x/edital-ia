import { PgBoss } from "pg-boss";
import { CONEXOES_POR_POOL } from "./limites.ts";

export const SCHEMA_FILA = "fila";
export const FILA_VERIFICACAO = "sistema.verificacao";

/** Todas as filas. `banco:migrar` cria as que faltarem; app e worker não têm permissão para isso. */
export const FILAS = [FILA_VERIFICACAO];

/**
 * Acesso à fila sem criar nem alterar schema. O app só publica. O worker consome e
 * faz a manutenção (expira itens presos e apaga os antigos).
 */
export function criarFila(url: string, papel: "publica" | "consome"): PgBoss {
  return new PgBoss({
    connectionString: url,
    max: CONEXOES_POR_POOL,
    schema: SCHEMA_FILA,
    migrate: false,
    createSchema: false,
    schedule: false,
    supervise: papel === "consome",
    // Registro de instâncias, reindexação e vigia do vacuum pediriam mais privilégio no banco.
    registerInstance: false,
    reindex: false,
    monitorVacuum: false,
  });
}
