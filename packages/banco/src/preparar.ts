import pg from "pg";
import { lerAmbiente, urlPostgres } from "./ambiente.ts";
import { lerCredencial, type Credencial } from "./credencial.ts";
import { executarComando } from "./comando.ts";
import { LIMITES } from "./limites.ts";

const { escapeIdentifier, escapeLiteral } = pg;

const ATRIBUTOS = "LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT";

async function criarPapel(cliente: pg.Client, { usuario, senha, banco }: Credencial) {
  const papel = escapeIdentifier(usuario);
  const { rowCount } = await cliente.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [usuario]);
  if (!rowCount) await cliente.query(`CREATE ROLE ${papel}`);
  // Comandos de papel não aceitam parâmetro, por isso o escape.
  await cliente.query(`ALTER ROLE ${papel} WITH ${ATRIBUTOS} PASSWORD ${escapeLiteral(senha)}`);
  // Todo papel pode gravar configurações para si mesmo, e as do banco valem mais que as do papel.
  await cliente.query(`ALTER ROLE ${papel} RESET ALL`);
  await cliente.query(`ALTER ROLE ${papel} IN DATABASE ${escapeIdentifier(banco)} RESET ALL`);
  const limites = LIMITES[usuario];
  await cliente.query(`ALTER ROLE ${papel} CONNECTION LIMIT ${limites.conexoes}`);
  await cliente.query(`ALTER ROLE ${papel} SET statement_timeout = ${escapeLiteral(limites.consulta)}`);
  await cliente.query(
    `ALTER ROLE ${papel} SET idle_in_transaction_session_timeout = ${escapeLiteral(limites.transacaoParada)}`,
  );
}

async function preparar() {
  const urls = lerAmbiente({
    URL_BANCO_ADMIN: urlPostgres,
    URL_BANCO_DONO: urlPostgres,
    URL_BANCO_APP: urlPostgres,
    URL_BANCO_WORKER: urlPostgres,
  });
  const dono = lerCredencial("URL_BANCO_DONO", urls.URL_BANCO_DONO, "edital_dono");
  const app = lerCredencial("URL_BANCO_APP", urls.URL_BANCO_APP, "edital_app");
  const worker = lerCredencial("URL_BANCO_WORKER", urls.URL_BANCO_WORKER, "edital_worker");

  const cliente = new pg.Client({ connectionString: urls.URL_BANCO_ADMIN });
  await cliente.connect();
  try {
    await cliente.query("BEGIN");
    // As senhas vão no texto do comando: nada desta transação pode ir para o log do Postgres.
    await cliente.query("SET LOCAL log_statement = 'none'");
    await cliente.query("SET LOCAL log_min_duration_statement = -1");
    await cliente.query("SET LOCAL log_min_error_statement = 'panic'");
    await cliente.query("SELECT pg_advisory_xact_lock(hashtext('edital.preparar'))");

    const { rows } = await cliente.query<{ banco: string }>("SELECT current_database() AS banco");
    const nome = rows[0]?.banco ?? "";
    for (const { variavel, banco } of [dono, app, worker]) {
      if (banco !== nome) throw new Error(`${variavel} aponta para um banco diferente de URL_BANCO_ADMIN`);
    }

    for (const credencial of [dono, app, worker]) await criarPapel(cliente, credencial);

    const banco = escapeIdentifier(nome);
    await cliente.query(`REVOKE ALL ON DATABASE ${banco} FROM PUBLIC`);
    await cliente.query("REVOKE ALL ON SCHEMA public FROM PUBLIC");
    await cliente.query(`GRANT CONNECT ON DATABASE ${banco} TO edital_dono, edital_app, edital_worker`);
    // Os bancos de manutenção liberam a entrada e tabelas temporárias para todos.
    for (const nomeDeFabrica of ["postgres", "template1"]) {
      const { rowCount } = await cliente.query("SELECT 1 FROM pg_database WHERE datname = $1 AND datname <> $2", [nomeDeFabrica, nome]);
      if (rowCount) await cliente.query(`REVOKE CONNECT, TEMP ON DATABASE ${nomeDeFabrica} FROM PUBLIC`);
    }
    // Objeto grande não passa por RLS nem por permissão de tabela, e ocuparia o disco. Não usamos.
    await cliente.query(
      "REVOKE EXECUTE ON FUNCTION pg_catalog.lo_create(oid), pg_catalog.lo_creat(integer), pg_catalog.lo_from_bytea(oid, bytea) FROM PUBLIC",
    );
    // As migrations criam os schemas, que assim nascem como propriedade do dono.
    await cliente.query(`GRANT CREATE ON DATABASE ${banco} TO edital_dono`);
    // O Postgres libera a execução de toda função nova para PUBLIC. Aqui cada uma é concedida à mão.
    await cliente.query("ALTER DEFAULT PRIVILEGES FOR ROLE edital_dono REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC");
    await cliente.query("COMMIT");
  } finally {
    // Fechar a conexão desfaz a transação que não chegou ao COMMIT.
    await cliente.end();
  }
  console.log("Papéis e privilégios do banco prontos.");
}

await executarComando("banco:preparar", preparar);
