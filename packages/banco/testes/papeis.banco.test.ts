import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LIMITES } from "../src/limites.ts";
import { abrirPool, apagarContas, codigoDe, criarContas, PAPEIS, PAPEIS_DE_SERVICO, SEM_PERMISSAO, url } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
const app = abrirPool("URL_BANCO_APP");
const worker = abrirPool("URL_BANCO_WORKER");
const servicos = [
  ["app", app],
  ["worker", worker],
] as const;

let tabelasDeMigration: string[] = [];

beforeAll(async () => {
  const { rows } = await admin.query<{ nome: string }>(`
    select format('%I.%I', n.nspname, c.relname) as nome
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'r' and c.relname like '%migrations%' and n.nspname not in ('pg_catalog', 'information_schema')`);
  tabelasDeMigration = rows.map((r) => r.nome);
});

afterAll(() => Promise.all([admin.end(), app.end(), worker.end()]));

describe.each(PAPEIS)("atributos de %s", (papel) => {
  it("entra, mas não tem poder especial", async () => {
    const { rows } = await admin.query(
      `select rolcanlogin, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolreplication
       from pg_roles where rolname = $1`,
      [papel],
    );
    expect(rows).toEqual([
      {
        rolcanlogin: true,
        rolsuper: false,
        rolbypassrls: false,
        rolcreatedb: false,
        rolcreaterole: false,
        rolreplication: false,
      },
    ]);
  });

  it("tem teto de conexões e prazos, e nada mais gravado", async () => {
    const { rows } = await admin.query(
      `select r.rolconnlimit as conexoes, s.setdatabase::int as banco, s.setconfig as ajustes
       from pg_roles r join pg_db_role_setting s on s.setrole = r.oid where r.rolname = $1`,
      [papel],
    );
    const { conexoes, consulta, transacaoParada } = LIMITES[papel];
    expect(rows).toEqual([
      {
        conexoes,
        banco: 0,
        ajustes: [`statement_timeout=${consulta}`, `idle_in_transaction_session_timeout=${transacaoParada}`],
      },
    ]);
  });

  it("não é membro de outro papel", async () => {
    const { rows } = await admin.query(
      `select pg_get_userbyid(roleid) as de from pg_auth_members where member = $1::regrole`,
      [papel],
    );
    expect(rows).toEqual([]);
  });
});

describe.each(PAPEIS_DE_SERVICO)("%s não é dono de nada e não cria nada", (papel) => {
  it("não é dono de schema, tabela, função ou banco", async () => {
    const { rows } = await admin.query(
      `select 'schema ' || nspname as objeto from pg_namespace where nspowner = $1::regrole
       union all select 'relação ' || relname from pg_class where relowner = $1::regrole and relpersistence <> 't'
       union all select 'função ' || proname from pg_proc where proowner = $1::regrole
       union all select 'banco ' || datname from pg_database where datdba = $1::regrole`,
      [papel],
    );
    expect(rows).toEqual([]);
  });

  it("não tem CREATE em schema nem no banco", async () => {
    const { rows } = await admin.query(
      `select 'schema ' || nspname as onde from pg_namespace where has_schema_privilege($1, oid, 'CREATE')
       union all select 'banco' where has_database_privilege($1, current_database(), 'CREATE')`,
      [papel],
    );
    expect(rows).toEqual([]);
  });

  it("não tem TEMP no banco", async () => {
    const { rows } = await admin.query("select has_database_privilege($1, current_database(), 'TEMP') as pode", [papel]);
    expect(rows[0].pode).toBe(false);
  });

  it("não tem TRUNCATE, REFERENCES nem TRIGGER em tabela alguma", async () => {
    const { rows } = await admin.query(
      `select format('%I.%I', n.nspname, c.relname) as tabela
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where c.relkind in ('r', 'p') and n.nspname not in ('pg_catalog', 'information_schema')
         and has_table_privilege($1, c.oid, 'TRUNCATE, REFERENCES, TRIGGER')`,
      [papel],
    );
    expect(rows).toEqual([]);
  });

  it("não escreve nem lê as migrations", async () => {
    expect(tabelasDeMigration.length).toBeGreaterThan(0);
    for (const tabela of tabelasDeMigration) {
      const { rows } = await admin.query("select has_table_privilege($1, $2, 'SELECT, INSERT, UPDATE, DELETE') as pode", [
        papel,
        tabela,
      ]);
      expect(rows[0].pode, tabela).toBe(false);
    }
  });
});

describe.each(servicos)("na prática, o %s", (_nome, pool) => {
  it.each([
    ["criar tabela em edital", "create table edital.invasora (id int)"],
    ["criar tabela em public", "create table public.invasora (id int)"],
    ["criar tabela na fila", "create table fila.invasora (id int)"],
    ["criar schema", "create schema invasor"],
    ["alterar tabela", "alter table edital.editais add column invasora int"],
    ["desligar a RLS", "alter table edital.editais disable row level security"],
    ["criar política", "create policy invasora on edital.editais using (true)"],
    ["apagar tabela", "drop table edital.editais"],
    ["virar dono", "set role edital_dono"],
    ["criar objeto grande", "select lo_create(0)"],
    ["criar objeto grande pela função antiga", "select lo_creat(0)"],
    ["criar objeto grande com conteúdo", "select lo_from_bytea(0, 'x')"],
    ["mudar o próprio teto de conexões", "alter role current_user connection limit 90"],
    ["ler senhas dos papéis", "select rolpassword from pg_authid"],
  ])("não consegue %s", async (_caso, comando) => {
    expect(await codigoDe(pool.query(comando))).toBe(SEM_PERMISSAO);
  });

  it("não consegue ler as migrations", async () => {
    for (const tabela of tabelasDeMigration) {
      expect(await codigoDe(pool.query(`select * from ${tabela}`)), tabela).toBe(SEM_PERMISSAO);
    }
  });
});

describe("limites do servidor", () => {
  it("todos os papéis no teto ainda deixam conexão livre", async () => {
    const { rows } = await admin.query(
      `select current_setting('max_connections')::int - current_setting('superuser_reserved_connections')::int
         - current_setting('reserved_connections')::int as vagas`,
    );
    expect(Object.values(LIMITES).reduce((soma, l) => soma + l.conexoes, 0)).toBeLessThanOrEqual(rows[0].vagas);
  });

  it("o app no teto é recusado, e o worker continua entrando", async () => {
    const lotado = abrirPool("URL_BANCO_APP", LIMITES.edital_app.conexoes + 1);
    lotado.on("error", () => undefined);
    try {
      const tentativas = await Promise.allSettled(Array.from({ length: LIMITES.edital_app.conexoes + 1 }, () => lotado.connect()));
      const abertas = tentativas.flatMap((t) => (t.status === "fulfilled" ? [t.value] : []));
      const recusas = tentativas.flatMap((t) => (t.status === "rejected" ? [t.reason.code] : []));
      expect((await worker.query("select 1")).rowCount).toBe(1);
      for (const conexao of abertas) conexao.release();
      expect(recusas.length).toBeGreaterThan(0);
      expect(new Set(recusas)).toEqual(new Set(["53300"]));
    } finally {
      await lotado.end();
    }
  });

  it.each(["postgres", "template1"])("app e worker não entram no banco %s", async (banco) => {
    for (const nome of ["URL_BANCO_APP", "URL_BANCO_WORKER"] as const) {
      const endereco = new URL(url(nome));
      endereco.pathname = `/${banco}`;
      const cliente = new pg.Client({ connectionString: endereco.toString() });
      expect(await codigoDe(cliente.connect())).toBe(SEM_PERMISSAO);
    }
  });
});

describe("dono e PUBLIC", () => {
  it("o dono das tabelas é edital_dono e ele também obedece à RLS", async () => {
    const { rows } = await admin.query("select tableowner from pg_tables where schemaname = 'edital'");
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.tableowner))).toEqual(new Set(["edital_dono"]));

    const usuario = randomUUID();
    const dono = abrirPool("URL_BANCO_DONO");
    try {
      await criarContas(admin, [usuario]);
      await admin.query("insert into edital.editais (id, usuario_id) values ($1, $1)", [usuario]);
      expect((await dono.query("select 1 from edital.editais")).rowCount).toBe(0);
    } finally {
      await apagarContas(admin, [usuario]);
      await dono.end();
    }
  });

  it("PUBLIC não tem acesso ao banco nem aos schemas do projeto", async () => {
    const { rows } = await admin.query(`
      select 'banco: ' || a.privilege_type as acesso
        from pg_database d, aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a
        where d.datname = current_database() and a.grantee = 0
      union all
      select 'schema ' || n.nspname || ': ' || a.privilege_type
        from pg_namespace n, aclexplode(n.nspacl) a
        where n.nspname in ('edital', 'fila', 'drizzle') and a.grantee = 0
      union all
      select 'schema public: CREATE' where exists (
        select 1 from pg_namespace n, aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a
        where n.nspname = 'public' and a.grantee = 0 and a.privilege_type = 'CREATE')`);
    expect(rows.map((r) => r.acesso)).toEqual([]);
  });

  it("função que roda com o poder do dono tem search_path fixo", async () => {
    const { rows } = await admin.query(`
      select format('%I.%I', n.nspname, p.proname) as funcao
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where p.prosecdef and n.nspname not in ('pg_catalog', 'information_schema')
        and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')`);
    expect(rows).toEqual([]);
  });
});
