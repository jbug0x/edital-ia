import { describe, expect, it } from "vitest";

import { esquemaEntrada, LIMITES } from "@edital/cronograma";

import { lerData } from "./data-da-prova";
import { dataInteira, diaEMes, diasEntre, porExtenso, quandoEstudou, somarDias, tempo, tempoCurto } from "./tempo";

const HOJE = "2027-01-12";
const ler = (dia: string, mes: string, ano: string) => lerData({ dia, mes, ano }, HOJE);

describe("minutos", () => {
  it.each([[0, "0 min"], [45, "45 min"], [60, "1h"], [65, "1h05"], [90, "1h30"], [11_490, "191h30"]])("%i vira %s", (minutos, dito) => {
    expect(tempo(minutos)).toBe(dito);
  });
  it("encurta só os minutos no mapa", () => {
    expect([tempoCurto(45), tempoCurto(90)]).toEqual(["45m", "1h30"]);
  });
});

describe("datas", () => {
  it("escreve do jeito do design", () => {
    expect([diaEMes("2027-04-25"), dataInteira("2027-04-25"), porExtenso(HOJE)]).toEqual(["25/04", "25/04/2027", "Terça, 12 de janeiro"]);
  });
  it("soma dias na virada de mês, de ano e em ano bissexto", () => {
    expect([somarDias("2026-12-31", 1), somarDias("2028-02-28", 1), somarDias("2027-03-01", -1)]).toEqual(["2027-01-01", "2028-02-29", "2027-02-28"]);
    expect(diasEntre("2027-04-13", "2027-04-24")).toBe(11);
  });
  it("diz quando a pessoa estudou", () => {
    expect(["2027-01-15", "2027-01-14", "2027-01-10", "2027-01-09", "2027-01-16"].map((d) => quandoEstudou(d, "2027-01-16"))).toEqual([
      "ontem", "na quinta", "no domingo", "em 09/01", "em 16/01",
    ]);
  });
});

describe("data da prova digitada", () => {
  it("aceita dia e mês com um algarismo", () => {
    expect(ler("5", "4", "2027")).toEqual({ data: "2027-04-05" });
    expect(ler("29", "02", "2028")).toEqual({ data: "2028-02-29" });
  });
  it.each([["", "4", "2027"], ["25", " ", "2027"]])("pede o que falta em %s/%s/%s", (d, m, a) => {
    expect(ler(d, m, a)).toEqual({ erro: "Preencha dia, mês e ano." });
  });
  it.each([["31", "2", "2027"], ["29", "2", "2027"], ["0", "4", "2027"], ["10", "13", "2027"], ["a", "4", "2027"], ["25", "4", "27"], ["-1", "4", "2027"]])(
    "recusa %s/%s/%s, que não existe",
    (d, m, a) => {
      expect(ler(d, m, a)).toEqual({ erro: "Essa data não existe. Confira dia, mês e ano." });
    },
  );
  it("exige data depois de hoje", () => {
    expect(ler("12", "1", "2027")).toHaveProperty("erro", "A prova precisa ser depois de hoje.");
    expect(ler("13", "1", "2027")).toEqual({ data: "2027-01-13" });
  });
  it("vai só até onde o motor aceita", () => {
    const aceita = (data: string) =>
      esquemaEntrada.safeParse({
        hoje: HOJE, prova: { data, estimativa: false }, progresso: [], minutosPorDia: { dom: 0, seg: 0, ter: 0, qua: 0, qui: 0, sex: 0, sab: 0 },
        materias: [{ id: "a", nome: "A", questoes: null, peso: null, nivel: null, topicos: [] }],
      }).success;
    const ultima = somarDias(HOJE, LIMITES.diasAteAProva);
    expect([aceita(ultima), aceita(somarDias(ultima, 1))]).toEqual([true, false]);
    expect(ultima).toBe("2032-01-16");
    expect(ler("16", "1", "2032")).toEqual({ data: ultima });
    expect(ler("17", "1", "2032")).toHaveProperty("erro", "A prova precisa ser nos próximos 5 anos.");
  });
});
