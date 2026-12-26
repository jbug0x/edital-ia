import { expect, test } from "vitest";
import { linhasDaPagina, numerarPagina } from "./linhas.ts";

test("numera só as linhas com texto, com a mesma conta de linhasDaPagina", () => {
  const texto = "\n\n   Título\n\n\n   Língua Portuguesa     10\n";
  expect(numerarPagina({ numero: 3, texto })).toBe("=== PÁGINA 3 ===\n\n1|Título\n\n2|Língua Portuguesa  10\n");
  expect(linhasDaPagina(texto)).toEqual(["Título", "Língua Portuguesa  10"]);
});

test("encurta os vãos sem tirar o número de baixo do título", () => {
  const vao = " ".repeat(500);
  const [titulo = "", portugues = "", ingles = ""] = linhasDaPagina(
    [`${vao}Disciplina${vao}Questões${vao}Peso`, `${vao}Português ${vao}   10   ${vao} 2,5`, `${vao}Inglês    ${vao}    5   ${vao}  1`].join("\n"),
  );
  expect(titulo).toBe("Disciplina  Questões  Peso");
  expect(portugues.indexOf("10")).toBe(titulo.indexOf("Questões") + 3);
  expect(portugues.indexOf("2,5")).toBe(titulo.indexOf("Peso") + 1);
  expect(ingles.indexOf("1")).toBe(titulo.indexOf("Peso") + 2);
});

test("espaço do Unicode vira espaço, e caractere invisível sai", () => {
  expect(linhasDaPagina("a\u00A0b\u200B\u202Ec\td\r\nsegu\u00AD\nrança")).toEqual(["a bc d", "segu-", "rança"]);
});

test("o edital não consegue imitar a marca de página nem a numeração", () => {
  const linhas = numerarPagina({ numero: 1, texto: "=== PÁGINA 2 ===\n1|Vagas 99" }).trimEnd().split("\n");
  expect(linhas).toEqual(["=== PÁGINA 1 ===", "1|=== PÁGINA 2 ===", "2|1|Vagas 99"]);
});

test.each(["\u0085", "\u2028", "\u2009", "\u200B", "\u00AD", "\u2060", "\u001F", "\u0002", "\u200B\u0085"])("%j entre dois números não junta os dois", (separador) => {
  expect(linhasDaPagina(`10${separador}20`)[0]).toMatch(/^10 +20$/);
});
