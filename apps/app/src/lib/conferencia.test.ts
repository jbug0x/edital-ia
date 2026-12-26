import { describe, expect, it } from "vitest";

import { avisoDePeso, escreverNumero, lerMateria, lerPeso } from "./conferencia";
import { recusarArquivo } from "./erros-de-pdf";

it("lê e escreve peso com vírgula", () => {
  expect(lerPeso("1,5")).toEqual({ peso: 1.5 });
  expect(escreverNumero(1.5)).toBe("1,5");
  expect(lerPeso(" ")).toEqual({ erro: "Informe o peso." });
  for (const ruim of ["0", "-1", "dois", "1e3", "1,"]) expect(lerPeso(ruim)).toHaveProperty("erro");
});

describe("formulário da matéria", () => {
  const campos = { nome: " Crase ", questoes: "", peso: "", assuntos: "a\n\n b " };
  it("em branco vira não informado, e a falta de peso fica respondida", () => {
    expect(lerMateria(campos)).toEqual({ valor: { nome: "Crase", questoes: null, peso: null, pesoDispensado: true, assuntos: ["a", "b"] } });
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
