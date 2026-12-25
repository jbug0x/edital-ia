import type pg from "pg";
import { SCHEMA_FILA } from "./fila.ts";

// O pg-boss instala e atualiza o próprio schema, fora das migrations. Por isso as permissões
// são refeitas a cada `banco:migrar`, e tabela nova dele começa sem acesso.
const PERMISSOES = `
  REVOKE ALL ON ALL TABLES IN SCHEMA ${SCHEMA_FILA} FROM edital_app, edital_worker;
  REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ${SCHEMA_FILA} FROM PUBLIC, edital_app, edital_worker;
  GRANT USAGE ON SCHEMA ${SCHEMA_FILA} TO edital_app, edital_worker;
  GRANT EXECUTE ON FUNCTION ${SCHEMA_FILA}.job_now() TO edital_app, edital_worker;
  GRANT SELECT ON ${SCHEMA_FILA}.version, ${SCHEMA_FILA}.queue TO edital_app, edital_worker;

  -- O app publica e só lê o id do item que criou.
  GRANT INSERT, SELECT (id) ON ${SCHEMA_FILA}.job_common TO edital_app;

  -- O worker consome e faz a manutenção. O pg-boss apaga e insere de novo o item que falhou.
  GRANT SELECT, INSERT, UPDATE, DELETE ON ${SCHEMA_FILA}.job_common TO edital_worker;
  GRANT SELECT, INSERT ON ${SCHEMA_FILA}.job TO edital_worker;
  GRANT UPDATE ON ${SCHEMA_FILA}.queue TO edital_worker;
  GRANT UPDATE (flow_on) ON ${SCHEMA_FILA}.version TO edital_worker;
  GRANT SELECT, DELETE ON ${SCHEMA_FILA}.job_dependency TO edital_worker;
  -- UPDATE só porque a limpeza de instâncias trava as linhas antes de apagar.
  GRANT SELECT, UPDATE, DELETE ON ${SCHEMA_FILA}.instance TO edital_worker;
`;

export async function concederPermissoesDaFila(cliente: pg.Client): Promise<void> {
  await cliente.query("BEGIN");
  try {
    await cliente.query(PERMISSOES);
    await cliente.query("COMMIT");
  } catch (erro) {
    await cliente.query("ROLLBACK");
    throw erro;
  }
}
