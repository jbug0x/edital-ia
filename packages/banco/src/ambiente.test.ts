import { expect, test } from "vitest";
import { lerAmbiente, urlPostgres } from "./ambiente.ts";

const formato = { URL_BANCO_APP: urlPostgres };

test("devolve as variáveis válidas", () => {
  const url = "postgres://edital_app:senha@localhost:5432/edital";
  expect(lerAmbiente(formato, { URL_BANCO_APP: url, OUTRA: "x" })).toEqual({ URL_BANCO_APP: url });
});

test.each([undefined, ""])("diz qual variável falta (%j)", (valor) => {
  expect(() => lerAmbiente(formato, { URL_BANCO_APP: valor })).toThrow("- URL_BANCO_APP: não foi definida");
});

test.each(["segredo-solto", "http://edital_app:segredo@localhost/edital"])(
  "recusa %j sem mostrar o valor",
  (valor) => {
    const ler = () => lerAmbiente(formato, { URL_BANCO_APP: valor });
    expect(ler).toThrow("- URL_BANCO_APP: deve ser uma URL");
    expect(ler).not.toThrow(/segredo/);
  },
);

test("lista todos os problemas de uma vez", () => {
  expect(() => lerAmbiente({ A: urlPostgres, B: urlPostgres }, {})).toThrow(/- A: .*\n- B: /);
});
