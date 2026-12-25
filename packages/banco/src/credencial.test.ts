import { expect, test } from "vitest";
import { lerCredencial } from "./credencial.ts";

const ler = (url: string) => lerCredencial("URL_BANCO_APP", url, "edital_app");

test("decodifica a senha", () => {
  expect(ler("postgres://edital_app:a%40b'%5C@localhost/edital")).toEqual({
    variavel: "URL_BANCO_APP",
    usuario: "edital_app",
    senha: "a@b'\\",
    banco: "edital",
  });
});

test.each([
  ["postgres://outro:segredo@localhost/edital", "deve usar o papel edital_app"],
  ["postgres://edital_app@localhost/edital", "está sem senha"],
  ["postgres://edital_app:segredo%zz@localhost/edital", "caractere especial"],
])("recusa credencial inválida sem mostrar a senha (%#)", (url, mensagem) => {
  expect(() => ler(url)).toThrow(mensagem);
  expect(() => ler(url)).not.toThrow(/segredo/);
});
