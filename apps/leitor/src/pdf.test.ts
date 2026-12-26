import { expect, test } from "vitest";
import { contarCaracteres, juntar, lerAreas, lerCoberturas, lerTotalDePaginas, limpar } from "./pdf.ts";

test("título que imita a linha de páginas não muda o total", () => {
  expect(lerTotalDePaginas("Title:           x\nPages:           1\nTagged:          no\nPages:           12\nEncrypted:       no\n")).toBe(12);
});

test.each(["", "Pages:           0\n", "Pages:           -3\n"])("sem total de páginas válido, está corrompido: %j", (saida) => {
  expect(() => lerTotalDePaginas(saida)).toThrow("corrompido");
});

test("conta só letras e números", () => {
  expect(contarCaracteres("Ação 12.\n")).toBe(6);
  // Fonte sem mapa de texto: o poppler devolve símbolos de uso privado.
  expect(contarCaracteres("\uE001\uE002\uFFFD")).toBe(0);
});

test("soma as imagens da página e ignora máscara, resolução zero e página desconhecida", () => {
  const areas = lerAreas("Page    1 size:  720 x 720 pts\nPage    1 rot:   0\nPage    2 size:  595.32 x 841.92 pts (A4)\n");
  expect(areas.get(1)).toBe(518_400);
  const listagem = [
    "page   num  type   width height color comp bpc  enc interp  object ID x-ppi y-ppi size ratio",
    "--------------------------------------------------------------------------------------------",
    "   1     0 image    1000   250  rgb     3   8  jpeg   no         3  0   100   100  776K 3.2%",
    "   1     1 image    1000   250  gray    1   8  image  no   [inline]     100   100  776B 3.2%",
    "   1     2 smask    1000  1000  gray    1   8  image  no         3  0   100   100  776K 3.2%",
    "   1     3 image    1000  1000  gray    1   8  image  no         3  0     0     0  776K 3.2%",
    "   9     4 image    1000  1000  gray    1   8  image  no         3  0   100   100  776K 3.2%",
  ].join("\n");
  expect([...lerCoberturas(listagem, areas)]).toEqual([[1, expect.closeTo(0.5)]]);
});

test("junta o texto digital com o que só o OCR viu, sem repetir o que os dois leram", () => {
  const digital = "Assinado por teste em 01/02";
  expect(juntar(digital, "Primeira linha nova\nAssinado por testc em 01/02\nSegunda linha")).toEqual({
    origem: "ocr",
    texto: `${digital}\n\nPrimeira linha nova\nSegunda linha`,
  });
  expect(juntar(digital, "Linha nova")).toEqual({ origem: "texto", texto: `${digital}\n\nLinha nova` });
  expect(juntar(digital, "LOGOTIPO\nAssinado por testc em 01/02")).toEqual({ origem: "texto", texto: digital });
  expect(juntar("", "Texto lido")).toEqual({ origem: "ocr", texto: "Texto lido" });
  expect(juntar("", ". ,x")).toEqual({ origem: "vazia", texto: "" });
});

test("limpa controles e pontas, e não congela com repetição enorme", () => {
  expect(limpar("\n\n  a\u0000b  \n\n\tc \n\n")).toBe("  ab\n\n\tc");
  const inicio = performance.now();
  expect(limpar(`a${" ".repeat(5_000_000)}b${"\n".repeat(5_000_000)}c`)).toHaveLength(10_000_003);
  expect(performance.now() - inicio).toBeLessThan(5_000);
});
