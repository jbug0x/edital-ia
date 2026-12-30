import { sql } from "drizzle-orm";
import { fromDrizzle, PgBoss, type Queue } from "pg-boss";
import type { Banco, Transacao } from "./banco.ts";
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

/*
 * Prioridade: o número maior sai antes e, no empate, vale a ordem de chegada. A primeira passagem perde um ponto por envio da conta nas últimas
 * 24 horas. O OCR fica atrás de todas elas, e perde um ponto por OCR da conta no mesmo prazo. Quem espera há muito tempo passa na frente.
 */
const DO_OCR = -1_000;
const DE_QUEM_ESPEROU = 1;
export const ESPERA_MAXIMA_S = 15 * 60;

/** Põe o PDF na fila dentro da transação que cria o edital: ou os dois ficam, ou nenhum. `enviados`: quantos a conta já enviou nas últimas 24 horas. */
export async function pedirLeitura(fila: PgBoss, tx: Transacao, item: ItemDeLeitura, enviados = 0): Promise<void> {
  if (!(await fila.send(FILA_LEITURA, item, { db: fromDrizzle(tx, sql), priority: -enviados }))) throw new Error("A fila não aceitou o item");
}

/**
 * Devolve à fila o PDF que precisa de OCR: quem tem um PDF só de texto não espera pelos escaneados dos outros. O id do edital vira o do item,
 * para repetir a chamada não criar dois. Falso se, no fim, não há nenhum item de OCR à espera deste edital. Só o worker pode chamar.
 */
export async function pedirOcr(fila: PgBoss, db: Banco, { edital, usuario }: ItemDeLeitura): Promise<boolean> {
  // Os itens ficam na fila por um dia depois de acabar (deleteAfterSeconds), e bastam para contar.
  const { rows } = await db.$client.query<{ n: number }>(
    `select count(*)::int n from ${SCHEMA_FILA}.job_common
     where name = $1 and data ->> 'usuario' = $2 and data ->> 'ocr' = 'true' and id <> $3 and created_on > now() - interval '24 hours'`,
    [FILA_LEITURA, usuario, edital],
  );
  if (await fila.send(FILA_LEITURA, { edital, usuario, ocr: true }, { id: edital, priority: DO_OCR - (rows[0]?.n ?? 0) })) return true;
  const { rowCount } = await db.$client.query(
    `select 1 from ${SCHEMA_FILA}.job_common
     where name = $1 and id = $2 and state in ('created', 'retry', 'active') and data = jsonb_build_object('edital', $2::text, 'usuario', $3::text, 'ocr', true)`,
    [FILA_LEITURA, edital, usuario],
  );
  return rowCount === 1;
}

/**
 * Passa para a frente o item que espera há mais tempo, se já passou de ESPERA_MAXIMA_S, e devolve o id dele. Um por chamada, para os
 * atrasados se alternarem com os outros, em vez de trancar a fila. Só o worker pode chamar.
 */
export async function adiantarQuemEsperou(db: Banco): Promise<string | undefined> {
  const { rows } = await db.$client.query<{ id: string }>(
    `update ${SCHEMA_FILA}.job_common set priority = $2 where name = $1 and id = (
       select id from ${SCHEMA_FILA}.job_common
       where name = $1 and state in ('created', 'retry') and start_after <= now() and created_on < now() - make_interval(secs => $3)
       order by priority = $2 desc, created_on limit 1
     ) and state in ('created', 'retry') returning id`,
    [FILA_LEITURA, DE_QUEM_ESPEROU, ESPERA_MAXIMA_S],
  );
  return rows[0]?.id;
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
