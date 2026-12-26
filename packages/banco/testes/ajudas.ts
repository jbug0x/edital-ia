import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import pg from "pg";

const RAIZ = fileURLToPath(new URL("../../..", import.meta.url));

// No PC, as URLs vêm do .env da raiz. O que já está no ambiente tem preferência.
if (existsSync(`${RAIZ}/.env`)) process.loadEnvFile(`${RAIZ}/.env`);

/** Papéis que atendem usuários. Nenhum deles pode mandar no banco. */
export const PAPEIS_DE_SERVICO = ["edital_app", "edital_worker"] as const;
export const PAPEIS = ["edital_dono", ...PAPEIS_DE_SERVICO] as const;

type NomeUrl = "URL_BANCO_ADMIN" | "URL_BANCO_DONO" | "URL_BANCO_APP" | "URL_BANCO_WORKER";

export function url(nome: NomeUrl): string {
  const valor = process.env[nome];
  if (!valor) {
    throw new Error(
      `Defina ${nome} para rodar os testes de banco. Eles exigem um Postgres 18 real, já com banco:preparar e banco:migrar.`,
    );
  }
  return valor;
}

export function abrirPool(nome: NomeUrl, max = 2): pg.Pool {
  return new pg.Pool({ connectionString: url(nome), max });
}

type Consulta = Pick<pg.PoolClient, "query">;

/** Roda em transação, com o contexto do usuário, sem passar pelo código do produto. */
export async function comContexto<T>(
  pool: pg.Pool,
  usuarioId: string | null,
  fn: (conexao: Consulta) => Promise<T>,
): Promise<T> {
  const conexao = await pool.connect();
  try {
    await conexao.query("begin");
    if (usuarioId !== null) {
      await conexao.query("select set_config('app.usuario_id', $1, true)", [usuarioId]);
    }
    const resultado = await fn(conexao);
    await conexao.query("commit");
    return resultado;
  } catch (erro) {
    await conexao.query("rollback");
    throw erro;
  } finally {
    conexao.release();
  }
}

/** Roda e desfaz sempre. Serve para estragar o banco de propósito sem deixar rastro. */
export async function desfazendo<T>(pool: pg.Pool, fn: (conexao: Consulta) => Promise<T>): Promise<T> {
  const conexao = await pool.connect();
  try {
    await conexao.query("begin");
    return await fn(conexao);
  } finally {
    await conexao.query("rollback");
    conexao.release();
  }
}

/** Código SQLSTATE do erro, mesmo quando o Drizzle o embrulha em `cause`. */
export function codigoDoErro(erro: unknown): string | undefined {
  for (let atual = erro; atual instanceof Error; atual = atual.cause) {
    if ("code" in atual && typeof atual.code === "string") return atual.code;
  }
  return undefined;
}

/** SQLSTATE da falha da promessa, ou "sem erro" se ela não falhou. */
export async function codigoDe(promessa: Promise<unknown>): Promise<string | undefined> {
  try {
    await promessa;
    return "sem erro";
  } catch (erro) {
    return codigoDoErro(erro) ?? String(erro);
  }
}

/** insufficient_privilege: vale para falta de permissão e para WITH CHECK da RLS. */
export const SEM_PERMISSAO = "42501";

export interface Saida {
  codigo: number;
  texto: string;
}

export function rodarScript(script: "banco:preparar" | "banco:migrar", ambiente: Record<string, string> = {}): Promise<Saida> {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  return new Promise((resolver) => {
    execFile(
      npm,
      ["run", script],
      { cwd: RAIZ, env: { ...process.env, ...ambiente }, shell: process.platform === "win32", timeout: 60_000 },
      (erro, stdout, stderr) => {
        const codigo = erro ? (typeof erro.code === "number" ? erro.code : 1) : 0;
        resolver({ codigo, texto: `${stdout}\n${stderr}` });
      },
    );
  });
}

/** Tabelas do schema `edital` com dono de linha que não estão protegidas por RLS. */
export async function tabelasDesprotegidas(conexao: Consulta): Promise<string[]> {
  const { rows } = await conexao.query<{ tabela: string }>(`
    select c.relname as tabela
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'usuario_id' and not a.attisdropped
    where n.nspname = 'edital'
      and c.relkind in ('r', 'p')
      and not (
        c.relrowsecurity
        and c.relforcerowsecurity
        and exists (select 1 from pg_policy p where p.polrelid = c.oid)
      )
    order by 1`);
  return rows.map((linha) => linha.tabela);
}

/** Cria contas de teste com estes ids. comUsuario recusa quem não tem conta. */
export async function criarContas(admin: pg.Pool, ids: string[]): Promise<void> {
  await admin.query("insert into edital.contas (id, email, senha_hash) select id, id || '@exemplo.test', 'sem-senha' from unnest($1::uuid[]) id", [ids]);
}

export async function apagarContas(admin: pg.Pool, ids: string[]): Promise<void> {
  await admin.query("delete from edital.contas where id = any($1::uuid[])", [ids]);
}
