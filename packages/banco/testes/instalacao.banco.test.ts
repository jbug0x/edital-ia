import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { abrirPool, rodarScript, tabelasDesprotegidas, url } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
afterAll(() => admin.end());

/** Retrato do que a instalação cria: estrutura, permissões, políticas e papéis. */
async function retrato(pool: pg.Pool): Promise<unknown> {
  const consultas = [
    `select table_schema, table_name, column_name, data_type, is_nullable, column_default
       from information_schema.columns where table_schema not in ('pg_catalog', 'information_schema') order by 1, 2, 3`,
    `select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies order by 1, 2, 3`,
    `select n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner) as dono, c.relrowsecurity, c.relforcerowsecurity,
            (select array_agg(x::text order by x::text) from unnest(c.relacl) x) as acl
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname !~ '^pg_' and n.nspname <> 'information_schema' order by 1, 2`,
    `select nspname, pg_get_userbyid(nspowner) as dono, (select array_agg(x::text order by x::text) from unnest(nspacl) x) as acl
       from pg_namespace where nspname !~ '^pg_' order by 1`,
    `select rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole, rolcanlogin from pg_roles where rolname like 'edital%' order by 1`,
    `select name from fila.queue order by 1`,
  ];
  const partes: unknown[] = [];
  for (const consulta of consultas) partes.push((await pool.query(consulta)).rows);
  return partes;
}

async function rodarTudo(ambiente: Record<string, string> = {}): Promise<void> {
  for (const script of ["banco:preparar", "banco:migrar"] as const) {
    const saida = await rodarScript(script, ambiente);
    expect(saida.codigo, `${script}:\n${saida.texto}`).toBe(0);
  }
}

describe("preparar e migrar", () => {
  it("rodar de novo não muda nada e preserva os dados", async () => {
    const id = randomUUID();
    await admin.query("insert into edital.editais (id, usuario_id) values ($1, $1)", [id]);
    try {
      const antes = await retrato(admin);
      await rodarTudo();
      await rodarTudo();
      expect(await retrato(admin)).toEqual(antes);
      expect((await admin.query("select 1 from edital.editais where id = $1", [id])).rowCount).toBe(1);
    } finally {
      await admin.query("delete from edital.editais where id = $1", [id]);
    }
  }, 120_000);

  it("desfaz o que um papel gravou para si mesmo", async () => {
    const app = abrirPool("URL_BANCO_APP", 1);
    const gravados = async () => (await admin.query("select setdatabase, setconfig from pg_db_role_setting order by setrole, setdatabase")).rows;
    const antes = await gravados();
    try {
      await app.query("alter role edital_app set statement_timeout = 0");
      await app.query(`alter role edital_app in database ${pg.escapeIdentifier(new URL(url("URL_BANCO_APP")).pathname.slice(1))} set work_mem = '1GB'`);
      expect(await gravados()).not.toEqual(antes);
    } finally {
      await app.end();
      const saida = await rodarScript("banco:preparar");
      expect(saida.codigo, saida.texto).toBe(0);
    }
    expect(await gravados()).toEqual(antes);
  }, 60_000);

  it("instala do zero em um banco vazio", async () => {
    const nome = `edital_teste_${randomBytes(4).toString("hex")}`;
    const trocar = (original: string) => {
      const nova = new URL(original);
      nova.pathname = `/${nome}`;
      return nova.toString();
    };
    const ambiente = {
      URL_BANCO_ADMIN: trocar(url("URL_BANCO_ADMIN")),
      URL_BANCO_DONO: trocar(url("URL_BANCO_DONO")),
      URL_BANCO_APP: trocar(url("URL_BANCO_APP")),
      URL_BANCO_WORKER: trocar(url("URL_BANCO_WORKER")),
    };
    await admin.query(`create database ${nome}`);
    const novo = new pg.Pool({ connectionString: ambiente.URL_BANCO_ADMIN, max: 1 });
    try {
      await rodarTudo(ambiente);
      expect(await tabelasDesprotegidas(novo)).toEqual([]);
      expect(await retrato(novo)).toEqual(await retrato(admin));
    } finally {
      await novo.end();
      await admin.query(`drop database ${nome} with (force)`);
    }
  }, 120_000);

  it("a senha trocada na URL passa a valer", async () => {
    const original = url("URL_BANCO_APP");
    const nova = new URL(original);
    nova.password = `troca-${randomBytes(6).toString("hex")}`;
    const entrar = async (conexao: string) => {
      const cliente = new pg.Client({ connectionString: conexao });
      await cliente.connect();
      await cliente.end();
    };
    try {
      const saida = await rodarScript("banco:preparar", { URL_BANCO_APP: nova.toString() });
      expect(saida.codigo, saida.texto).toBe(0);
      await entrar(nova.toString());
      // No próprio servidor a imagem do Postgres confia em 127.0.0.1; pela porta publicada, exige senha.
      await expect(entrar(original)).rejects.toThrow();
    } finally {
      const saida = await rodarScript("banco:preparar");
      expect(saida.codigo, saida.texto).toBe(0);
    }
    await entrar(original);
  }, 120_000);

  it.each([
    ["banco:preparar", "URL_BANCO_ADMIN"],
    ["banco:preparar", "URL_BANCO_APP"],
    ["banco:migrar", "URL_BANCO_DONO"],
  ] as const)("%s sem %s falha dizendo o nome da variável", async (script, variavel) => {
    const saida = await rodarScript(script, { [variavel]: "" });
    expect(saida.codigo).not.toBe(0);
    expect(saida.texto).toContain(variavel);
  });

  it.each([
    ["banco:preparar", "URL_BANCO_ADMIN", "postgresql://postgres:senha-que-nao-pode-vazar@127.0.0.1:1/edital"],
    ["banco:preparar", "URL_BANCO_ADMIN", "isto nao e url senha-que-nao-pode-vazar"],
    ["banco:preparar", "URL_BANCO_APP", "isto nao e url senha-que-nao-pode-vazar"],
    ["banco:migrar", "URL_BANCO_DONO", "postgresql://edital_dono:senha-que-nao-pode-vazar@127.0.0.1:1/edital"],
    ["banco:migrar", "URL_BANCO_DONO", "isto nao e url senha-que-nao-pode-vazar"],
  ] as const)("%s com %s errada (%#) falha sem mostrar a senha", async (script, variavel, valor) => {
    const saida = await rodarScript(script, { [variavel]: valor });
    expect(saida.codigo).not.toBe(0);
    expect(saida.texto).not.toContain("senha-que-nao-pode-vazar");
  });
});
