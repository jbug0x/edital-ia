import { describe, expect, it } from "vitest";

import type { Dia, Tarefa } from "@/dados/tipos";

import { minutosPorMateria, separarDia, somarMinutos, soRevisao } from "./progresso";

const t = (id: string, minutos: number, tipo: Tarefa["tipo"] = "estudo", materia = "por"): Tarefa => ({
  id, minutos, tipo, materia, assunto: id, continuacao: false, estudadoEm: null,
});
const DIA = [t("a", 50), t("b", 40), t("c", 30)];
const ids = (p: Parameters<typeof separarDia>[1]) => {
  const { faltam, feitas } = separarDia(DIA, p);
  return [faltam.map((x) => x.id).join(""), feitas.map((x) => x.id).join("")];
};

describe("dia", () => {
  it("começa na ordem do plano", () => expect(ids({ feitas: [], naFrente: [] })).toEqual(["abc", ""]));
  it("a pedida vem na frente, e as feitas na ordem em que foram", () => {
    expect(ids({ feitas: [], naFrente: ["c"] })).toEqual(["cab", ""]);
    expect(ids({ feitas: ["c", "a"], naFrente: ["a"] })).toEqual(["b", "ca"]);
  });
  it("ignora progresso de tarefa que não é deste dia", () => {
    expect(ids({ feitas: ["outra", "b"], naFrente: ["outra"] })).toEqual(["ac", "b"]);
  });
  it("soma os minutos", () => expect(somarMinutos(DIA)).toBe(120));
});

describe("semana na estante", () => {
  const dia = (...tarefas: Tarefa[]): Dia => ({ data: "2027-01-12", tarefas, livre: false });
  const semana = [dia(), dia(t("a", 40)), dia(t("r", 15, "revisao"), t("b", 45)), dia(t("x", 30, "estudo", "mat"))];

  it("soma estudo e revisão de cada matéria, na ordem do edital, sem as que não aparecem", () => {
    expect(minutosPorMateria(semana, [{ id: "mat" }, { id: "inf" }, { id: "por" }])).toEqual([
      { materia: { id: "mat" }, minutos: 30 },
      { materia: { id: "por" }, minutos: 100 },
    ]);
  });
  it("a soma das matérias é a soma da semana", () => {
    const total = minutosPorMateria(semana, [{ id: "por" }, { id: "mat" }]).reduce((n, m) => n + m.minutos, 0);
    expect(total).toBe(somarMinutos(semana.flatMap((d) => d.tarefas)));
  });
  it("só chama o dia de revisão quando tudo é revisão", () => {
    expect([soRevisao([]), soRevisao([t("r", 15, "revisao")]), soRevisao([t("r", 15, "revisao"), t("b", 45)])]).toEqual([false, true, false]);
  });
});
