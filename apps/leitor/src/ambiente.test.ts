import { expect, test } from "vitest";
import { lerAmbiente } from "./ambiente.ts";

test("usa a porta 4000 quando PORTA não existe", () => {
  expect(lerAmbiente({})).toEqual({ PORTA: 4000 });
});

test("converte a porta informada", () => {
  expect(lerAmbiente({ PORTA: "4100" })).toEqual({ PORTA: 4100 });
});

test.each(["", "abc987", "70000", "40.5"])("recusa a porta %j sem mostrar o valor", (valor) => {
  expect(() => lerAmbiente({ PORTA: valor })).toThrow(/^Variáveis de ambiente inválidas:\n- PORTA: deve/);
  if (valor === "abc987") expect(() => lerAmbiente({ PORTA: valor })).not.toThrow(/abc987/);
});
