import { once } from "node:events";
import { createServer, type AddressInfo, type Socket } from "node:net";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { expect, test, vi } from "vitest";
import { comUsuario, criarBanco, validarUsuarioId, verificarBanco, type Banco } from "./banco.ts";
import { resumirErro } from "./erros.ts";

test("aceita UUID", () => {
  const id = "0b159e18-d8d3-48e5-b88b-8d97df5e771d";
  expect(validarUsuarioId(id)).toBe(id);
});

test.each(["", "123", "0b159e18-d8d3-48e5-b88b-8d97df5e771d'; --", "0b159e18d8d348e5b88b8d97df5e771d"])(
  "recusa %j",
  (id) => {
    expect(() => validarUsuarioId(id)).toThrow("O id do usuário não é um UUID válido");
  },
);

test("comUsuario não abre transação com id inválido", async () => {
  const connect = vi.fn();
  await expect(comUsuario({ $client: { connect } } as unknown as Banco, "123", async () => 1)).rejects.toThrow("UUID");
  expect(connect).not.toHaveBeenCalled();
});

test("o resumo do erro não traz consulta nem parâmetros", () => {
  const causa = Object.assign(new Error("valor segredo"), { code: "23514" });
  expect(resumirErro(new DrizzleQueryError("insert", ["segredo"], causa))).toBe("23514");
});

test("verificarBanco desiste de um Postgres congelado e descarta a conexão", async () => {
  const conexoes: Socket[] = [];
  const congelado = createServer((conexao) => {
    conexoes.push(conexao);
    // Aceita o login (AuthenticationOk e ReadyForQuery) e nunca responde às consultas.
    conexao.once("data", () => conexao.write(Buffer.from("R\0\0\0\x08\0\0\0\0Z\0\0\0\x05I", "latin1")));
  }).listen(0, "127.0.0.1");
  await once(congelado, "listening");
  const { port } = congelado.address() as AddressInfo;
  const { db, encerrar } = criarBanco(`postgres://u:s@127.0.0.1:${port}/b`);

  await expect(verificarBanco(db)).rejects.toThrow("Query read timeout");
  expect(conexoes).toHaveLength(1);
  expect(db.$client.totalCount).toBe(0);

  await encerrar();
  congelado.close();
}, 6_000);
