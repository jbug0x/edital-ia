import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { comUsuario, criarBanco, editais, verificarBanco, type Transacao } from "../src/index.ts";
import { abrirPool, apagarContas, codigoDe, criarContas, SEM_PERMISSAO, url } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
const banco = criarBanco(url("URL_BANCO_APP"));
const usuarios = Array.from({ length: 8 }, () => randomUUID());
const [ana, bia] = usuarios as [string, string];

beforeAll(async () => {
  await criarContas(admin, usuarios);
  for (const usuario of usuarios) {
    await admin.query("insert into edital.editais (id, usuario_id) values ($1, $2)", [randomUUID(), usuario]);
  }
});

afterAll(async () => {
  await admin.query("delete from edital.editais where usuario_id = any($1::uuid[])", [usuarios]);
  await apagarContas(admin, usuarios);
  await Promise.all([admin.end(), banco.encerrar()]);
});

/** Ocupa várias conexões do pool ao mesmo tempo, para olhar todas e não só uma. */
async function contextosNoPool(): Promise<string[]> {
  const respostas = await Promise.all(
    Array.from({ length: 30 }, () =>
      banco.db.execute<{ contexto: string | null }>(
        sql`select current_setting('app.usuario_id', true) as contexto, pg_sleep(0.01)::text`,
      ),
    ),
  );
  return respostas.map((r) => r.rows[0]?.contexto ?? "");
}

describe("comUsuario", () => {
  it("devolve o resultado da função e só as linhas do usuário", async () => {
    const linhas = await comUsuario(banco.db, ana, (tx) => tx.select().from(editais));
    expect(linhas.map((l) => l.usuarioId)).toEqual([ana]);
  });

  it("sem comUsuario, a consulta direta não vê nada", async () => {
    expect(await banco.db.select().from(editais)).toEqual([]);
  });

  it("o contexto não sobra no pool depois do sucesso", async () => {
    await comUsuario(banco.db, ana, (tx) => tx.select().from(editais));
    expect(new Set(await contextosNoPool())).toEqual(new Set([""]));
    expect(await banco.db.select().from(editais)).toEqual([]);
  });

  it("o contexto não sobra no pool depois de erro da função, e a transação é desfeita", async () => {
    const id = randomUUID();
    const tentativa = comUsuario(banco.db, ana, async (tx) => {
      await tx.insert(editais).values({ id, usuarioId: ana });
      throw new Error("falha de propósito");
    });
    await expect(tentativa).rejects.toThrow("falha de propósito");
    expect(new Set(await contextosNoPool())).toEqual(new Set([""]));
    expect((await admin.query("select 1 from edital.editais where id = $1", [id])).rowCount).toBe(0);
  });

  it("o contexto não sobra no pool depois de erro do banco", async () => {
    const tentativa = comUsuario(banco.db, ana, (tx) => tx.insert(editais).values({ usuarioId: bia }));
    expect(await codigoDe(tentativa)).toBe(SEM_PERMISSAO);
    expect(new Set(await contextosNoPool())).toEqual(new Set([""]));
  });

  it("chamadas simultâneas não trocam de usuário entre si", async () => {
    const chamadas = Array.from({ length: 80 }, (_, i) => usuarios[i % usuarios.length] as string);
    const vistos = await Promise.all(
      chamadas.map((usuario, i) =>
        comUsuario(banco.db, usuario, async (tx) => {
          await tx.execute(sql`select pg_sleep(${(i % 5) / 200})`);
          const linhas = await tx.select().from(editais);
          if (i % 7 === 0) throw new Error("falha no meio das outras");
          return linhas.map((l) => l.usuarioId);
        }).catch(() => [usuario]),
      ),
    );
    expect(vistos).toEqual(chamadas.map((usuario) => [usuario]));
    expect(new Set(await contextosNoPool())).toEqual(new Set([""]));
  });

  it.each(["", " ", "abc", "00000000-0000-0000-0000-00000000000", `${ana}'; reset role; --`, ` ${ana}`])(
    "recusa identificador que não é UUID: %j",
    async (invalido) => {
      let rodou = false;
      const tentativa = (async () =>
        comUsuario(banco.db, invalido, async () => {
          rodou = true;
        }))();
      await expect(tentativa).rejects.toThrow();
      expect(rodou).toBe(false);
    },
  );
});

/** Um pool de uma conexão só: a próxima conta usa com certeza a mesma conexão. */
describe("comUsuario depois que a função termina", () => {
  let unico: ReturnType<typeof criarBanco>;
  const JA_TERMINOU = { cause: expect.objectContaining({ message: expect.stringContaining("já terminou") }) };
  const donos = (linhas: { usuarioId: string }[]) => linhas.map((l) => l.usuarioId);

  beforeEach(() => {
    unico = criarBanco(url("URL_BANCO_APP"));
    unico.db.$client.options.max = 1;
  });
  afterEach(() => unico.encerrar());

  it.each<[string, (tx: Transacao) => () => Promise<unknown>]>([
    ["tx guardado", (tx) => async () => tx.select().from(editais)],
    ["consulta montada antes", (tx) => {
      const consulta = tx.select().from(editais);
      return async () => consulta;
    }],
    ["consulta preparada", (tx) => {
      const consulta = tx.select().from(editais).prepare("editais_da_conta");
      return () => consulta.execute();
    }],
    ["SQL direto", (tx) => async () => tx.execute(sql`select usuario_id from edital.editais`)],
    ["transação aninhada nova", (tx) => () => tx.transaction((interna) => interna.select().from(editais))],
  ])("recusa %s, com outra conta na mesma conexão", async (_caso, preparar) => {
    let tardia: () => Promise<unknown> = () => Promise.resolve();
    await comUsuario(unico.db, ana, async (tx) => {
      tardia = preparar(tx);
    });
    await comUsuario(unico.db, bia, async (tx) => {
      await expect(tardia()).rejects.toMatchObject(JA_TERMINOU);
      expect(donos(await tx.select().from(editais))).toEqual([bia]);
    });
  });

  it("recusa o tx de uma transação aninhada que terminou junto com a de fora", async () => {
    let guardado: Transacao | undefined;
    await comUsuario(unico.db, ana, (tx) =>
      tx.transaction(async (interna) => {
        guardado = interna;
        expect(donos(await interna.select().from(editais))).toEqual([ana]);
      }),
    );
    await comUsuario(unico.db, bia, async () => {
      await expect((async () => guardado?.select().from(editais))()).rejects.toMatchObject(JA_TERMINOU);
    });
  });

  it("com consulta sem await, falha, desfaz tudo e não atende a conta seguinte antes de ela acabar", async () => {
    const id = randomUUID();
    let solta: Promise<{ usuarioId: string }[]> | undefined;
    const primeira = comUsuario(unico.db, ana, async (tx) => {
      await tx.insert(editais).values({ id, usuarioId: ana });
      void tx.execute(sql`select pg_sleep(0.1)`).then(() => undefined);
      solta = tx.select().from(editais).execute();
    });
    const segunda = comUsuario(unico.db, bia, (tx) => tx.select().from(editais));
    await expect(primeira).rejects.toThrow("falta await");
    expect(new Set(donos((await solta) ?? []))).toEqual(new Set([ana]));
    expect(donos(await segunda)).toEqual([bia]);
    expect((await admin.query("select 1 from edital.editais where id = $1", [id])).rowCount).toBe(0);
  });

  it("erro ignorado dentro da função não passa por gravação feita", async () => {
    const tentativa = comUsuario(unico.db, ana, async (tx) => {
      await tx.execute(sql`select 1/0`).catch(() => undefined);
    });
    await expect(tentativa).rejects.toThrow("Nada foi gravado");
  });

  it("limpa o que foi gravado na sessão: contexto, prazo, cursor e trava", async () => {
    await comUsuario(unico.db, ana, async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${bia}, false), pg_advisory_lock(4321)`);
      await tx.execute(sql`set statement_timeout = 0`);
      await tx.execute(sql`declare sobra cursor with hold for select * from edital.editais`);
    });
    const { rows } = await unico.db.execute(sql`
      select coalesce(current_setting('app.usuario_id', true), '') as contexto,
        current_setting('statement_timeout') as prazo,
        (select count(*)::int from pg_cursors where name = 'sobra') as cursores,
        (select count(*)::int from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()) as travas`);
    expect(rows).toEqual([{ contexto: "", prazo: "15s", cursores: 0, travas: 0 }]);
    expect(await unico.db.select().from(editais)).toEqual([]);
  });

  it("consulta preparada continua valendo na mesma conexão depois da limpeza", async () => {
    for (const usuario of [ana, bia, ana]) {
      const linhas = await comUsuario(unico.db, usuario, (tx) => tx.select().from(editais).prepare("editais_repetida").execute());
      expect(donos(linhas)).toEqual([usuario]);
    }
  });

  it("não aceita cursor do driver, que leria fora do controle da transação", async () => {
    const tentativa = comUsuario(unico.db, ana, async (tx) => {
      const { client } = (tx as unknown as { session: { client: { query(c: unknown): Promise<unknown> } } }).session;
      await client.query({ submit: () => undefined });
    });
    await expect(tentativa).rejects.toThrow("não aceita cursor");
  });
});

describe("comUsuario dentro de comUsuario", () => {
  it("falha na hora, sem prender o pool", async () => {
    const inicio = performance.now();
    const respostas = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        comUsuario(banco.db, ana, async () => {
          await new Promise((ok) => setTimeout(ok, 20));
          return comUsuario(banco.db, bia, async () => 1);
        }),
      ),
    );
    for (const r of respostas) expect(r).toMatchObject({ status: "rejected", reason: { message: expect.stringContaining("comUsuario dentro de comUsuario") } });
    expect(performance.now() - inicio).toBeLessThan(2_000);
  });

  it("uma tarefa iniciada na função pode abrir a sua depois que a primeira terminou", async () => {
    let tarefa: Promise<number> | undefined;
    await comUsuario(banco.db, ana, async () => {
      tarefa = new Promise((ok) => setTimeout(ok, 100)).then(() => comUsuario(banco.db, bia, async () => 1));
    });
    expect(await tarefa).toBe(1);
  });
});

describe("verificarBanco", () => {
  it("passa com o banco no ar", async () => {
    await expect(verificarBanco(banco.db)).resolves.toBeUndefined();
  });

  it("falha com o banco fora do ar", async () => {
    const fora = criarBanco("postgresql://ninguem:nada@127.0.0.1:1/nada");
    await expect(verificarBanco(fora.db)).rejects.toThrow();
    await fora.encerrar();
  });
});
