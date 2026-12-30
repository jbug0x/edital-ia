import { describe, expect, it } from "vitest";

import { esquemaEntrada, LIMITES } from "@edital/cronograma";

import { avisoDePeso, erroNosAssuntos, escreverNumero, lerAssuntos, lerMateria, lerPeso } from "./conferencia";
import { recusarArquivo } from "./erros-de-pdf";
import { LIMITES as DO_SITE } from "./limites";
import { limparTexto } from "./texto";

it("lê e escreve peso com vírgula", () => {
  expect(lerPeso("1,5")).toEqual({ peso: 1.5 });
  expect(escreverNumero(1.5)).toBe("1,5");
  expect(lerPeso(" ")).toEqual({ erro: "Informe o peso." });
  for (const ruim of ["0", "-1", "dois", "1e3", "1,"]) expect(lerPeso(ruim)).toHaveProperty("erro");
});

it("aceita até o que o motor aceita", () => {
  const MAXIMO = LIMITES.peso;
  expect(LIMITES.questoes).toBe(MAXIMO);
  const aceita = (n: number) => esquemaEntrada.shape.materias.element.safeParse({ id: "a", nome: "A", questoes: n, peso: n, nivel: null, topicos: [] }).success;
  expect([aceita(MAXIMO), aceita(MAXIMO + 1)]).toEqual([true, false]);
  expect(lerPeso(String(MAXIMO))).toEqual({ peso: MAXIMO });
  expect(lerPeso(String(MAXIMO + 1))).toHaveProperty("erro");
  expect(Object.keys(lerMateria({ nome: "A", questoes: "1001", peso: "1001" }).erros ?? {})).toEqual(["questoes", "peso"]);
});

describe("assuntos, um por linha", () => {
  const antigos = [{ id: "1", nome: "Crase" }, { id: "2", nome: "Regencia" }, { id: "3", nome: "Pontuação" }];
  const ids = (texto: string) => {
    let n = 0;
    return lerAssuntos(texto, antigos, () => `novo${++n}`).map((a) => a.id);
  };
  it("mudar a ordem, tirar ou juntar outro não troca o id dos que ficaram", () => {
    expect(ids("Pontuação\n\n Crase \nRegencia")).toEqual(["3", "1", "2"]);
    expect(ids("Crase\nPontuação")).toEqual(["1", "3"]);
    expect(ids("Crase\nVerbos\nRegencia\nPontuação")).toEqual(["1", "novo1", "2", "3"]);
  });
  it("corrigir o nome mantém o id", () => expect(ids("Crase\nRegência\nPontuação")).toEqual(["1", "2", "3"]));
  it("linha repetida ganha id próprio", () => expect(ids("Crase\nCrase\nRegencia\nPontuação")).toEqual(["1", "novo1", "2", "3"]));
});

it("assunto longo ou demais é recusado antes de enviar, e o texto que o banco recusa é limpo", () => {
  expect(erroNosAssuntos("a\nb", 998)).toBeUndefined();
  expect(erroNosAssuntos("a\nb", 999)).toContain("São 1.001 assuntos no edital, e cabem 1.000");
  expect(erroNosAssuntos("b".repeat(DO_SITE.letrasDoAssunto), 0)).toBeUndefined();
  expect(erroNosAssuntos(`a\n${"b".repeat(DO_SITE.letrasDoAssunto + 1)}`, 0)).toMatch(/linha 2 .*cabem 1\.500 letras/);
  expect(limparTexto(" a\0b\u0007\ud800 ")).toBe("ab");
  expect(limparTexto("Lei\t8.069\r\nde 1990\u2028x")).toBe("Lei 8.069 de 1990 x");
});

describe("formulário da matéria", () => {
  const campos = { nome: " Crase ", questoes: "", peso: "" };
  it("em branco vira não informado, e a falta de peso fica respondida", () => {
    expect(lerMateria(campos)).toEqual({ valor: { nome: "Crase", questoes: null, peso: null, pesoDispensado: true } });
  });
  it("aponta cada campo errado", () => {
    expect(Object.keys(lerMateria({ ...campos, nome: "", questoes: "1,5", peso: "x" }).erros ?? {})).toEqual(["nome", "questoes", "peso"]);
  });
});

it("o aviso de peso muda com uma, algumas ou todas", () => {
  const m = (nome: string, peso: number | null) => ({ nome, peso });
  expect(avisoDePeso([m("A", 1)])).toBeNull();
  expect(avisoDePeso([m("A", 1), m("B", null)])).toBe("O edital não informa o peso de B. No plano, ela conta igual às outras matérias.");
  expect(avisoDePeso([m("A", 1), m("B", null), m("C", null)])).toContain("de B e C. No plano, elas contam");
  expect(avisoDePeso([m("A", null)])).toContain("não informa pesos");
});

it("recusa antes de enviar o que não é PDF ou passa do limite", () => {
  const limites = { megabytes: 50, paginas: 300 };
  const mb = 1024 * 1024;
  expect(recusarArquivo({ name: "foto.png", size: 10 }, limites)).toBe("nao_e_pdf");
  expect(recusarArquivo({ name: "EDITAL.PDF", size: 50 * mb }, limites)).toBeNull();
  expect(recusarArquivo({ name: "edital.pdf", size: 50 * mb + 1 }, limites)).toBe("grande_demais");
});
