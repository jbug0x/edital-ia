import { sql } from "drizzle-orm";
import { fromDrizzle, PgBoss, type Queue } from "pg-boss";
import type { Transacao } from "./banco.ts";
import { CONEXOES_POR_POOL } from "./limites.ts";

export const SCHEMA_FILA = "fila";
export const FILA_VERIFICACAO = "sistema.verificacao";

export const FILA_LEITURA = "edital.leitura";
/** Recebe o item de FILA_LEITURA que falhou em todas as tentativas, inclusive porque o worker morreu no meio. */
export const FILA_LEITURA_FALHOU = "edital.leitura-falhou";

/**
 * O que vai na fila: só ids, nunca texto nem dado pessoal. O id do edital também é o nome do PDF no disco. `ocr`: o texto digital não basta, e
 * esta é a segunda passagem.
 */
export type ItemDeLeitura = { edital: string; usuario: string; ocr?: true };

const DIA_S = 86_400;
/**
 * Todas as filas, na ordem em que podem ser criadas. `banco:migrar` cria as que faltarem e acerta as opções; app e worker não têm permissão
 * para isso.
 */
export const FILAS: ({ name: string } & Omit<Queue, "name">)[] = [
  { name: FILA_VERIFICACAO },
  { name: FILA_LEITURA_FALHOU, retryLimit: 10, retryDelay: 30, retryBackoff: true, deleteAfterSeconds: DIA_S },
  {
    name: FILA_LEITURA,
    deadLetter: FILA_LEITURA_FALHOU,
    // Espera de 30 s, 1, 2, 4 e 5 min: um leitor fora do ar tem uns 20 min para voltar, contando o que o worker já espera por ele.
    retryLimit: 5,
    retryDelay: 30,
    retryBackoff: true,
    retryDelayMax: 300,
    // Mais que o prazo do worker para uma leitura (leitor.ts). A ordem dos prazos está na D37.
    expireInSeconds: 600,
    // Worker que morre no meio é percebido em até 1 min e meio, e não só quando o prazo acima vence.
    heartbeatSeconds: 30,
    deleteAfterSeconds: DIA_S,
  },
];

/** Põe o PDF na fila dentro da transação que cria o edital: ou os dois ficam, ou nenhum. */
export async function pedirLeitura(fila: PgBoss, tx: Transacao, item: ItemDeLeitura): Promise<void> {
  if (!(await fila.send(FILA_LEITURA, item, { db: fromDrizzle(tx, sql) }))) throw new Error("A fila não aceitou o item");
}

/**
 * Devolve à fila o PDF que precisa de OCR, atrás de todos os que ainda não passaram pela primeira leitura: quem tem um PDF só de texto não
 * espera pelos escaneados dos outros. O id do edital vira o do item, para repetir a chamada não criar dois.
 */
export async function pedirOcr(fila: PgBoss, { edital, usuario }: ItemDeLeitura): Promise<void> {
  await fila.send(FILA_LEITURA, { edital, usuario, ocr: true }, { id: edital, priority: -1 });
}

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
