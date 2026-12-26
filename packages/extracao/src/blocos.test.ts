import { expect, test } from "vitest";
import { dividirEmBlocos, estimarTokens } from "./blocos.ts";
import { numerarPagina } from "./linhas.ts";

const pagina = (numero: number, letras: number) => ({ numero, texto: "a".repeat(letras) });

test.each([
  ["", 0],
  ["abcd", 2],
  ["ção", 3],
  ["2027", 4],
  ["a a a a", 4],
  ["ab    12\n", 1 + 2 + 2 + 1],
  [" ".repeat(1_000_000), 500_000],
  ["😀".repeat(10), 40],
  ["\u00A0\u2003".repeat(10), 50],
  ["漢字", 6],
  ["1 1 1", 5],
])("estima por cima: %#", (texto, tokens) => {
  expect(estimarTokens(texto)).toBe(tokens);
});

test("agrupa sem passar do limite, e a estimativa é do texto que vai para a IA", () => {
  const paginas = [40, 40, 30, 120, 20, 20].map((letras, i) => pagina(i + 1, letras));
  const blocos = dividirEmBlocos(paginas, 90);
  expect(blocos.map((b) => b.paginas)).toEqual([[1, 2], [3], [4], [5, 6]]);
  expect(blocos.map((b) => b.texto).join("")).toBe(paginas.map(numerarPagina).join(""));
  for (const bloco of blocos) {
    expect(bloco.tokens).toBe(estimarTokens(bloco.texto));
    expect(bloco.tokens).toBeLessThanOrEqual(90);
  }
});

test("nenhuma página, nenhum bloco", () => {
  expect(dividirEmBlocos([])).toEqual([]);
});

test("página maior que o limite é erro, e não corte", () => {
  expect(() => dividirEmBlocos([pagina(7, 1_000)], 100)).toThrow("a página 7");
});

test("página só de espaços não gasta bloco", () => {
  expect(dividirEmBlocos([{ numero: 1, texto: " ".repeat(1_000_000) }])[0]?.tokens).toBeLessThan(30);
});
