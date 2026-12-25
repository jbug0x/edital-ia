import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comUsuario, criarBanco, editais, verificarBanco } from "../src/index.ts";
import { abrirPool, codigoDe, SEM_PERMISSAO, url } from "./ajudas.ts";

const admin = abrirPool("URL_BANCO_ADMIN");
const banco = criarBanco(url("URL_BANCO_APP"));
const usuarios = Array.from({ length: 8 }, () => randomUUID());
const [ana, bia] = usuarios as [string, string];

beforeAll(async () => {
  for (const usuario of usuarios) {
    await admin.query("insert into edital.editais (id, usuario_id) values ($1, $2)", [randomUUID(), usuario]);
  }
});

afterAll(async () => {
  await admin.query("delete from edital.editais where usuario_id = any($1::uuid[])", [usuarios]);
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
