import { expect, it } from "vitest";

import { dizerAbertos, dizerDiaCurto, explicarMudanca } from "./mudanca";

const SABADO = "2027-01-16";
const aberto = (data: string, minutos = 60) => ({ data, tarefas: [{ minutos }] });
const dizer = (...datas: string[]) => dizerAbertos(datas.map((d) => aberto(d)), SABADO);

it("diz quais dias ficaram abertos, no gênero certo", () => {
  expect(dizer("2027-01-14")).toBe("Quinta ficou aberta");
  expect(dizer("2027-01-13", "2027-01-14")).toBe("Quarta e quinta ficaram abertas");
  expect(dizer("2027-01-10")).toBe("Domingo ficou aberto");
  expect(dizer("2027-01-10", "2027-01-14")).toBe("Domingo e quinta ficaram abertos");
  expect(dizer("2027-01-12", "2027-01-13", "2027-01-14")).toBe("3 dias ficaram abertos");
});
it("não usa o nome do dia para mais de uma semana atrás", () => {
  expect(dizer("2027-01-09")).toBe("O dia 09/01 ficou aberto");
  expect(dizer("2027-01-08", "2027-01-14")).toBe("2 dias ficaram abertos");
});
it("explica pelo atraso, pela falta de tempo ou pela resposta", () => {
  const explicar = (diasAbertos: ReturnType<typeof aberto>[], voltouTudo = true) =>
    explicarMudanca({ diasAbertos: diasAbertos.map((d) => ({ ...d, tarefas: d.tarefas as never })), voltouTudo }, SABADO);
  expect(explicar([aberto("2027-01-14", 120)])).toBe("As tarefas de quinta, 2h, voltaram para o plano.");
  expect(explicar([aberto("2027-01-13"), aberto("2027-01-14")])).toBe("As tarefas desses dias, 2h, voltaram para o plano.");
  expect(explicar([aberto("2027-01-14")], false)).toBe("Quinta ficou aberta, e o tempo que resta foi dividido de novo.");
  expect(explicar([])).toContain("suas respostas de agora");
});
it("encurta o dia", () => expect([dizerDiaCurto(SABADO, SABADO), dizerDiaCurto("2027-01-17", SABADO)]).toEqual(["hoje", "dom 17/01"]));
