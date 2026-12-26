import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { abrirPool, apagarContas, codigoDe, comContexto, criarContas, desfazendo, SEM_PERMISSAO, tabelasDesprotegidas } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
const app = abrirPool("URL_BANCO_APP");
const worker = abrirPool("URL_BANCO_WORKER");
const [ana, bia] = [randomUUID(), randomUUID()];
let daAna: string;
let daBia: string;

type Conexao = Parameters<Parameters<typeof comContexto>[2]>[0];
const INSERIR = `insert into edital.progresso (edital_id, usuario_id, tarefa, data, minutos, terminou_assunto, tipo, materia, assunto)
  values ($1, $2, $3, '2027-01-12', 60, false, 'estudo', 'm', 'a')`;
const marcar = (c: Conexao, edital: string, usuario: string, tarefa = "t1") => c.query(INSERIR, [edital, usuario, tarefa]);
const FALTA_O_EDITAL = "23503";

async function criarEdital(usuario: string): Promise<string> {
  const id = randomUUID();
  await admin.query("insert into edital.editais (id, usuario_id, dados, versao) values ($1, $2, '{}', 1)", [id, usuario]);
  await admin.query(INSERIR, [id, usuario, "t0"]);
  return id;
}
const donos = async (edital: string) =>
  (await admin.query("select usuario_id, tarefa from edital.progresso where edital_id = $1 order by tarefa", [edital])).rows.map((r) => `${r.usuario_id} ${r.tarefa}`);

beforeAll(() => criarContas(admin, [ana, bia]));
beforeEach(async () => {
  await admin.query("delete from edital.editais where usuario_id in ($1, $2)", [ana, bia]);
  [daAna, daBia] = [await criarEdital(ana), await criarEdital(bia)];
});
afterAll(async () => {
  await apagarContas(admin, [ana, bia]);
  await Promise.all([admin.end(), app.end(), worker.end()]);
});

describe("progresso: acesso cruzado no banco", () => {
  it("cada pessoa só lê o seu, mesmo pedindo pelo id ou sem contexto", async () => {
    const ler = async (quem: string | null, filtro = "") => (await comContexto(app, quem, (c) => c.query(`select usuario_id from edital.progresso ${filtro}`))).rows;
    expect(await ler(ana)).toEqual([{ usuario_id: ana }]);
    expect(await ler(ana, `where edital_id = '${daBia}'`)).toEqual([]);
    expect(await ler(null)).toEqual([]);
  });

  it("apagar sem filtro só alcança o próprio", async () => {
    expect((await comContexto(app, ana, (c) => c.query("delete from edital.progresso"))).rowCount).toBe(1);
    expect(await donos(daBia)).toEqual([`${bia} t0`]);
  });

  it("não liga progresso ao edital de outra pessoa, com o próprio nome nem com o dela", async () => {
    expect(await codigoDe(comContexto(app, ana, (c) => marcar(c, daBia, ana)))).toBe(FALTA_O_EDITAL);
    expect(await codigoDe(comContexto(app, ana, (c) => marcar(c, daBia, bia)))).toBe(SEM_PERMISSAO);
    // Nem quem ignora a RLS consegue.
    expect(await codigoDe(admin.query(INSERIR, [daBia, ana, "t1"]))).toBe(FALTA_O_EDITAL);
    expect(await donos(daBia)).toEqual([`${bia} t0`]);
  });

  it("o erro de edital alheio é igual ao de edital que não existe", async () => {
    expect(await codigoDe(comContexto(app, ana, (c) => marcar(c, randomUUID(), ana)))).toBe(FALTA_O_EDITAL);
  });

  it("o edital com progresso não troca de dono nem pelo superusuário", async () => {
    expect(await codigoDe(admin.query("update edital.editais set usuario_id = $1 where id = $2", [bia, daAna]))).toBe(FALTA_O_EDITAL);
  });

  it("o app não altera linha pronta, e o worker não chega à tabela", async () => {
    expect(await codigoDe(comContexto(app, ana, (c) => c.query("update edital.progresso set minutos = 1")))).toBe(SEM_PERMISSAO);
    for (const comando of ["select 1 from edital.progresso", "delete from edital.progresso", "update edital.progresso set minutos = 1"]) {
      expect(await codigoDe(comContexto(worker, ana, (c) => c.query(comando))), comando).toBe(SEM_PERMISSAO);
    }
    expect(await codigoDe(comContexto(worker, ana, (c) => marcar(c, daAna, ana)))).toBe(SEM_PERMISSAO);
  });

  it("o worker lê e muda a situação do edital, mas não vê o que a pessoa respondeu", async () => {
    expect((await comContexto(worker, ana, (c) => c.query("select id, situacao from edital.editais"))).rowCount).toBe(1);
    for (const coluna of ["dados", "dados_antes", "inicio", "versao"]) {
      expect(await codigoDe(comContexto(worker, ana, (c) => c.query(`select ${coluna} from edital.editais`))), coluna).toBe(SEM_PERMISSAO);
      expect(await codigoDe(comContexto(worker, ana, (c) => c.query(`update edital.editais set ${coluna} = null`))), coluna).toBe(SEM_PERMISSAO);
    }
  });
});

describe("regras das tabelas", () => {
  it("a mesma tarefa não entra duas vezes", async () => {
    expect(await codigoDe(comContexto(app, ana, (c) => marcar(c, daAna, ana, "t0")))).toBe("23505");
  });
  it.each([
    ["dados que não são objeto", "dados = '[]'"],
    ["dados grandes demais", `dados = jsonb_build_object('x', repeat('a', 1000001))`],
    ["dados sem versão", "versao = 0"],
    ["mudança sem o dia", "dados_antes = '{}'"],
  ])("recusa %s", async (_caso, mudanca) => {
    expect(await codigoDe(comContexto(app, ana, (c) => c.query(`update edital.editais set ${mudanca}`)))).toBe("23514");
  });
  it("apagar o edital ou a conta apaga o progresso", async () => {
    await comContexto(app, ana, (c) => c.query("delete from edital.editais"));
    expect(await donos(daAna)).toEqual([]);
    expect(await donos(daBia)).toHaveLength(1);
  });
});

describe("retirando cada proteção, o ataque passa ou o teste acusa", () => {
  // Tudo é desfeito no fim. `set local role` põe a sessão do superusuário no papel do site.
  const comoAna = async (c: Conexao) => {
    await c.query("set local role edital_app");
    await c.query("select set_config('app.usuario_id', $1, true)", [ana]);
  };

  it("sem RLS, a Ana lê o progresso da Bia", () =>
    desfazendo(admin, async (c) => {
      await c.query("alter table edital.progresso disable row level security");
      expect(await tabelasDesprotegidas(c)).toEqual(["progresso"]);
      await comoAna(c);
      expect((await c.query("select 1 from edital.progresso where edital_id = $1", [daBia])).rowCount).toBe(1);
    }));

  it("sem FORCE, a conferência das tabelas acusa", () =>
    desfazendo(admin, async (c) => {
      await c.query("alter table edital.progresso no force row level security");
      expect(await tabelasDesprotegidas(c)).toEqual(["progresso"]);
    }));

  it("com chave estrangeira simples, a Ana liga progresso ao edital da Bia", () =>
    desfazendo(admin, async (c) => {
      await c.query("alter table edital.progresso drop constraint progresso_do_edital, add foreign key (edital_id) references edital.editais (id)");
      await comoAna(c);
      expect((await marcar(c, daBia, ana)).rowCount).toBe(1);
    }));
});
