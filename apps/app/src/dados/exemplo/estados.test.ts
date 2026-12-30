import { expect, it } from "vitest";

import { montarPlano } from "../plano/tela";
import { COMECO, ESTADOS, preenchido, type NomeDoEstado } from "./estados";
import { EDITAL, EDITAL_COM_14_MATERIAS, EDITAL_COM_18_MATERIAS, PROVA } from "./edital";

const plano = (nome: NomeDoEstado) => montarPlano(ESTADOS[nome].cena().inicio);

it("os dois editais cabem com as horas do exemplo, e os ids não se repetem", () => {
  for (const edital of [EDITAL, EDITAL_COM_14_MATERIAS, EDITAL_COM_18_MATERIAS]) {
    expect(montarPlano(preenchido(edital))?.situacao).toBe("cabe");
    const ids = edital.materias.flatMap((m) => m.assuntos.map((a) => a.id));
    expect(new Set(ids).size).toBe(ids.length);
  }
});

it("cada estado da faixa sai do motor com o que o nome promete", () => {
  expect(plano("comum")?.mudanca).toBeNull();
  expect(plano("nao-cabe")?.falta).toMatchObject({ porAtraso: false });
  expect(plano("deixou-de-caber")?.falta).toMatchObject({ porAtraso: true });
  expect(plano("depois-do-atraso")?.mudanca?.diasAbertos.map((d) => d.data)).toEqual(["2027-01-14"]);
  expect(plano("semana-parada")?.mudanca?.diasAbertos).toHaveLength(6);
  expect(plano("mudou-horas")?.mudanca).toMatchObject({ diasAbertos: [] });
  expect(plano("data-estimada")?.prova.estimativa).toBe(true);
  expect([plano("dia-da-prova")?.situacao, plano("depois-da-prova")?.situacao]).toEqual(["encerrado", "encerrado"]);
  const geral = plano("revisao-geral");
  expect(geral?.semanas[geral.semanaDeHoje]?.dias.some((d) => d.tarefas.some((t) => t.tipo === "revisao_geral"))).toBe(true);
  const comRevisao = ESTADOS.revisao.cena().inicio;
  expect(montarPlano(comRevisao)?.semanas.flatMap((s) => s.dias).find((d) => d.data === comRevisao.hoje)?.tarefas[0]?.tipo).toBe("revisao");
  const primeira = (nome: NomeDoEstado, dia: number) => plano(nome)?.semanas[0]?.dias[dia]?.tarefas[0];
  expect(primeira("assunto-longo", 0)?.assunto.length).toBeGreaterThan(90);
  expect(plano("folga")?.semanas[0]?.dias[3]?.tarefas).toEqual([]);
  expect([COMECO < PROVA, plano("sem-plano")]).toEqual([true, null]);
});

it("os estados de esforço têm o tamanho que prometem", () => {
  const cheio = plano("dia-cheio");
  expect(new Set(cheio?.materias.map((m) => m.capa)).size).toBe(18);
  expect(cheio?.semanas[0]?.dias[4]?.tarefas.length).toBeGreaterThanOrEqual(12);
  expect(plano("40-semanas")?.semanas).toHaveLength(40);
  expect(plano("uma-semana")?.semanas).toHaveLength(1);
});
it("a capa é a mesma quando o plano é refeito", () => {
  const capas = (nome: NomeDoEstado) => plano(nome)?.materias.map((m) => m.capa);
  expect(capas("depois-do-atraso")).toEqual(capas("comum"));
  expect(capas("mudou-horas")).toEqual(capas("comum"));
});
