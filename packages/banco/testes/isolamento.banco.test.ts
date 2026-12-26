import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { abrirPool, apagarContas, codigoDe, criarContas, comContexto, desfazendo, SEM_PERMISSAO, tabelasDesprotegidas } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
const app = abrirPool("URL_BANCO_APP");
const worker = abrirPool("URL_BANCO_WORKER");

const ana = randomUUID();
const bia = randomUUID();
let editalDaAna: string;
let editalDaBia: string;

async function criarEdital(usuarioId: string): Promise<string> {
  const id = randomUUID();
  await admin.query("insert into edital.editais (id, usuario_id) values ($1, $2)", [id, usuarioId]);
  return id;
}

async function lerComoAdmin(id: string) {
  const { rows } = await admin.query("select usuario_id, situacao from edital.editais where id = $1", [id]);
  return rows[0];
}

beforeAll(async () => {
  // Sem esta conferência, um admin sujeito à RLS faria os testes passarem sem dado nenhum.
  const { rows } = await admin.query("select rolsuper from pg_roles where rolname = current_user");
  expect(rows[0].rolsuper).toBe(true);
  await criarContas(admin, [ana, bia]);
});

beforeEach(async () => {
  await admin.query("delete from edital.editais where usuario_id in ($1, $2)", [ana, bia]);
  editalDaAna = await criarEdital(ana);
  editalDaBia = await criarEdital(bia);
});

afterAll(async () => {
  await apagarContas(admin, [ana, bia]);
  await Promise.all([admin.end(), app.end(), worker.end()]);
});

describe.each([
  ["app", app],
  ["worker", worker],
])("papel do %s", (_nome, pool) => {
  it("conecta com o papel certo", async () => {
    const { rows } = await pool.query("select current_user as papel, session_user as sessao");
    expect(rows[0]).toEqual({ papel: `edital_${_nome}`, sessao: `edital_${_nome}` });
  });

  it("lê só as linhas do próprio usuário, mesmo sem filtro", async () => {
    const { rows } = await comContexto(pool, ana, (c) => c.query("select id from edital.editais"));
    expect(rows).toEqual([{ id: editalDaAna }]);
  });

  it("não lê a linha de outra pessoa nem pedindo pelo id", async () => {
    const { rows } = await comContexto(pool, ana, (c) =>
      c.query("select id from edital.editais where id = $1", [editalDaBia]),
    );
    expect(rows).toEqual([]);
  });

  it("não vê nenhuma linha sem contexto", async () => {
    const { rows } = await comContexto(pool, null, (c) => c.query("select id from edital.editais"));
    expect(rows).toEqual([]);
  });

  it("não vê nenhuma linha com contexto vazio", async () => {
    const { rows } = await comContexto(pool, "", (c) => c.query("select id from edital.editais"));
    expect(rows).toEqual([]);
  });

  it("não altera a linha de outra pessoa", async () => {
    const { rowCount } = await comContexto(pool, ana, (c) =>
      c.query("update edital.editais set situacao = 'falhou' where id = $1", [editalDaBia]),
    );
    expect(rowCount).toBe(0);
    expect(await lerComoAdmin(editalDaBia)).toEqual({ usuario_id: bia, situacao: "recebido" });
  });

  it("altera a própria linha, e um update sem filtro só alcança ela", async () => {
    const { rowCount } = await comContexto(pool, ana, (c) =>
      c.query("update edital.editais set situacao = 'processando'"),
    );
    expect(rowCount).toBe(1);
    expect((await lerComoAdmin(editalDaAna)).situacao).toBe("processando");
    expect((await lerComoAdmin(editalDaBia)).situacao).toBe("recebido");
  });

  it("não altera nada sem contexto", async () => {
    const { rowCount } = await comContexto(pool, null, (c) =>
      c.query("update edital.editais set situacao = 'falhou'"),
    );
    expect(rowCount).toBe(0);
  });

  it("não entrega a própria linha para outra pessoa", async () => {
    const tentativa = comContexto(pool, ana, (c) =>
      c.query("update edital.editais set usuario_id = $1 where id = $2", [bia, editalDaAna]),
    );
    expect(await codigoDe(tentativa)).toBe(SEM_PERMISSAO);
    expect((await lerComoAdmin(editalDaAna)).usuario_id).toBe(ana);
  });

  it("não insere linha em nome de outra pessoa", async () => {
    const id = randomUUID();
    const tentativa = comContexto(pool, ana, (c) =>
      c.query("insert into edital.editais (id, usuario_id) values ($1, $2)", [id, bia]),
    );
    expect(await codigoDe(tentativa)).toBe(SEM_PERMISSAO);
    expect(await lerComoAdmin(id)).toBeUndefined();
  });

  it("não insere sem contexto", async () => {
    const tentativa = comContexto(pool, null, (c) =>
      c.query("insert into edital.editais (id, usuario_id) values ($1, $2)", [randomUUID(), ana]),
    );
    expect(await codigoDe(tentativa)).toBe(SEM_PERMISSAO);
  });

  it("não desliga a RLS na sessão para ver mais linhas", async () => {
    const tentativa = comContexto(pool, ana, async (c) => {
      await c.query("set local row_security = off");
      return c.query("select id from edital.editais");
    });
    expect(await codigoDe(tentativa)).toBe(SEM_PERMISSAO);
  });

  it("não esvazia a tabela com TRUNCATE, que ignora a RLS", async () => {
    const tentativa = comContexto(pool, ana, (c) => c.query("truncate edital.editais"));
    expect(await codigoDe(tentativa)).toBe(SEM_PERMISSAO);
  });
});

describe("só o app cria e apaga editais", () => {
  it("o app insere a própria linha", async () => {
    const id = randomUUID();
    await comContexto(app, ana, (c) =>
      c.query("insert into edital.editais (id, usuario_id) values ($1, $2)", [id, ana]),
    );
    expect(await lerComoAdmin(id)).toEqual({ usuario_id: ana, situacao: "recebido" });
  });

  it("o app apaga só a própria linha, mesmo sem filtro", async () => {
    const { rowCount } = await comContexto(app, ana, (c) => c.query("delete from edital.editais"));
    expect(rowCount).toBe(1);
    expect(await lerComoAdmin(editalDaAna)).toBeUndefined();
    expect(await lerComoAdmin(editalDaBia)).toBeDefined();
  });

  it("o app não apaga a linha de outra pessoa pelo id", async () => {
    const { rowCount } = await comContexto(app, ana, (c) =>
      c.query("delete from edital.editais where id = $1", [editalDaBia]),
    );
    expect(rowCount).toBe(0);
    expect(await lerComoAdmin(editalDaBia)).toBeDefined();
  });

  it("o app não apaga nada sem contexto", async () => {
    const { rowCount } = await comContexto(app, null, (c) => c.query("delete from edital.editais"));
    expect(rowCount).toBe(0);
  });

  it("o worker não insere nem na conta do usuário do contexto", async () => {
    const tentativa = comContexto(worker, ana, (c) =>
      c.query("insert into edital.editais (id, usuario_id) values ($1, $2)", [randomUUID(), ana]),
    );
    expect(await codigoDe(tentativa)).toBe(SEM_PERMISSAO);
  });

  it("o worker não apaga nem a linha do usuário do contexto", async () => {
    const tentativa = comContexto(worker, ana, (c) => c.query("delete from edital.editais"));
    expect(await codigoDe(tentativa)).toBe(SEM_PERMISSAO);
  });
});

describe("regras da tabela", () => {
  it("recusa situação fora da lista", async () => {
    const tentativa = comContexto(app, ana, (c) => c.query("update edital.editais set situacao = 'inventada'"));
    expect(await codigoDe(tentativa)).toBe("23514");
  });

  it("recusa edital sem dono", async () => {
    expect(await codigoDe(admin.query("insert into edital.editais (id, usuario_id) values ($1, null)", [randomUUID()]))).toBe(
      "23502",
    );
  });
});

describe("toda tabela com usuario_id tem RLS ligada e forçada", () => {
  it("nenhuma está desprotegida", async () => {
    const { rows } = await admin.query("select to_regclass('edital.editais') is not null as existe");
    expect(rows[0].existe).toBe(true);
    expect(await tabelasDesprotegidas(admin)).toEqual([]);
  });

  // As políticas só do edital_dono são das tabelas de conta, a que app e worker não têm acesso (contas.banco.test.ts).
  it("toda política de app e worker compara o dono com o contexto, na leitura e na escrita", async () => {
    const { rows } = await admin.query<{ tabela: string; politica: string; usando: string | null; conferindo: string | null; cmd: string }>(`
      select p.tablename as tabela, p.policyname as politica, p.cmd, p.qual as usando, p.with_check as conferindo
      from pg_policies p
      join information_schema.columns c
        on c.table_schema = p.schemaname and c.table_name = p.tablename and c.column_name = 'usuario_id'
      where p.schemaname = 'edital' and p.permissive = 'PERMISSIVE' and p.roles <> '{edital_dono}'`);
    expect(rows.length).toBeGreaterThan(0);
    for (const { cmd, usando, conferindo, ...quem } of rows) {
      if (cmd !== "INSERT") expect(usando, JSON.stringify(quem)).toMatch(/usuario_id = .*'app\.usuario_id'/);
      // Sem WITH CHECK, o Postgres reaproveita o USING; no INSERT não há USING.
      if (cmd === "INSERT" || conferindo !== null) {
        expect(conferindo, JSON.stringify(quem)).toMatch(/usuario_id = .*'app\.usuario_id'/);
      }
    }
  });

  // Provas de que os testes acima percebem o problema. Tudo é desfeito no fim.
  it.each([
    ["tabela nova sem RLS", "create table edital.nova (usuario_id uuid)", ["nova"]],
    ["RLS ligada, mas não forçada", "alter table edital.editais no force row level security", ["editais"]],
    ["RLS desligada", "alter table edital.editais disable row level security", ["editais"]],
  ])("a conferência acusa: %s", async (_caso, estrago, esperado) => {
    const achadas = await desfazendo(admin, async (c) => {
      await c.query(estrago);
      return tabelasDesprotegidas(c);
    });
    expect(achadas).toEqual(expect.arrayContaining(esperado));
  });

  it("sem RLS o app veria as linhas de todos, então é ela que protege", async () => {
    const vistas = await desfazendo(admin, async (c) => {
      await c.query("alter table edital.editais disable row level security");
      await c.query("set local role edital_app");
      const { rows } = await c.query("select id from edital.editais where id in ($1, $2)", [editalDaAna, editalDaBia]);
      return rows.length;
    });
    expect(vistas).toBe(2);
  });
});
