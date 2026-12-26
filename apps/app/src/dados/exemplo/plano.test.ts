import { describe, expect, it } from "vitest";

import { somarMinutos } from "../../lib/progresso";

import { EDITAL, EDITAL_COM_14_MATERIAS } from "./edital";
import { ESTADOS, preenchido, vazio } from "./estados";
import { montarPlano, type Variante } from "./plano";

const VARIANTES: Variante[] = ["comum", "refeita", "assunto_longo", "revisao_geral", "muitas_materias", "nao_cabe", "deixou_de_caber"];
const montar = (v: Variante) => {
  const edital = v === "muitas_materias" ? EDITAL_COM_14_MATERIAS : EDITAL;
  return montarPlano(edital, preenchido(edital).respostas, v);
};

it("sem a data confirmada, não há plano (D21)", () => {
  expect(montarPlano(EDITAL, vazio(EDITAL).respostas, "comum")).toBeNull();
});

describe.each(VARIANTES)("semana %s", (variante) => {
  const plano = montar(variante);
  const tarefas = plano?.semana.dias.flatMap((d) => d.tarefas) ?? [];
  it("tem sete dias, ids únicos e só matérias do edital", () => {
    expect(plano?.semana.dias).toHaveLength(7);
    expect(new Set(tarefas.map((t) => t.id)).size).toBe(tarefas.length);
    expect(tarefas.filter((t) => !plano?.materias.some((m) => m.id === t.materia))).toEqual([]);
  });
});

it("os números da tela fecham: 13 h na semana, 191h30 no total e 40 assuntos", () => {
  const plano = montar("comum");
  expect(somarMinutos(plano?.semana.dias.flatMap((d) => d.tarefas) ?? [])).toBe(780);
  expect((plano?.materias.reduce((s, m) => s + m.minutos, 0) ?? 0) + (plano?.revisaoGeral.minutos ?? 0)).toBe(plano?.minutos);
  expect(EDITAL.materias.flatMap((m) => m.assuntos)).toHaveLength(plano?.totalDeAssuntos ?? 0);
});

it("todo estado que precisa de plano consegue montar um", () => {
  for (const [nome, { cena }] of Object.entries(ESTADOS)) {
    if (cena.inicio.planoMontado) expect(montarPlano(cena.edital, cena.inicio.respostas, cena.variante), nome).not.toBeNull();
  }
});
