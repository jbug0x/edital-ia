import { describe, expect, it } from "vitest";

import type { Dia, Tarefa } from "@/dados/tipos";

import { desfazer, fazerAgora, linhaDoMapa, marcar, SEM_PROGRESSO, separarDia, somarMinutos } from "./progresso";

const t = (id: string, minutos: number, tipo: Tarefa["tipo"] = "estudo", materia = "por"): Tarefa => ({
  id, minutos, tipo, materia, assunto: id, continuacao: false, estudadoEm: null,
});
const DIA = [t("a", 50), t("b", 40), t("c", 30)];
const ids = (p: Parameters<typeof separarDia>[1]) => {
  const { faltam, feitas } = separarDia(DIA, p);
  return [faltam.map((x) => x.id).join(""), feitas.map((x) => x.id).join("")];
};

describe("dia", () => {
  it("começa na ordem do plano", () => expect(ids(SEM_PROGRESSO)).toEqual(["abc", ""]));
  it("marcar passa para a próxima, e marcar de novo não conta duas vezes", () => {
    expect(ids(marcar(marcar(SEM_PROGRESSO, "a"), "a"))).toEqual(["bc", "a"]);
  });
  it("fazer agora põe na frente sem mexer no resto", () => {
    expect(ids(fazerAgora(SEM_PROGRESSO, "c"))).toEqual(["cab", ""]);
    expect(ids(marcar(fazerAgora(SEM_PROGRESSO, "c"), "c"))).toEqual(["ab", "c"]);
  });
  it("desfazer devolve a tarefa como a de agora", () => {
    const tudo = ["a", "b", "c"].reduce(marcar, SEM_PROGRESSO);
    expect(ids(tudo)).toEqual(["", "abc"]);
    expect(ids(desfazer(tudo, "b"))).toEqual(["b", "ac"]);
  });
  it("ignora progresso de tarefa que não é deste dia", () => {
    expect(ids({ feitas: ["outra", "b"], naFrente: ["outra"] })).toEqual(["ac", "b"]);
  });
  it("soma os minutos", () => expect(somarMinutos(DIA)).toBe(120));
});

describe("linha do mapa", () => {
  const dia = (...tarefas: Tarefa[]): Dia => ({ data: "2027-01-12", tarefas, livre: false });
  const semana = [dia(), dia(t("a", 40)), dia(), dia(t("r", 15, "revisao"), t("b", 45)), dia(t("r2", 15, "revisao")), dia(t("x", 30, "estudo", "mat"))];
  const linha = linhaDoMapa(semana, "por", ["a", "r"]);

  it("soma por dia e só chama de revisão quando tudo é revisão", () => {
    expect(linha.map((c) => c.minutos)).toEqual([0, 40, 0, 60, 15, 0]);
    expect(linha.map((c) => c.revisao)).toEqual([false, false, false, false, true, false]);
  });
  it("só está feita quando tudo no dia está feito", () => {
    expect(linha.map((c) => c.feita)).toEqual([false, true, false, false, false, false]);
  });
  it("a trilha vai do primeiro ao último dia da matéria", () => {
    expect(linha.map((c) => `${Number(c.antes)}${Number(c.segue)}`)).toEqual(["00", "01", "11", "11", "10", "00"]);
  });
});
