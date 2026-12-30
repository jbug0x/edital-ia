import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { capaDe, CAPAS_SEM_REPETIR, tam, tamRelativo, unidades } from "./capas";

const css = ["livros", "base"].map((n) => readFileSync(new URL(`../estilos/${n}.css`, import.meta.url), "utf8")).join("");
const capas = (n: number) => Array.from({ length: n }, (_, i) => capaDe(i));

describe("capas", () => {
  it("18 matérias, 18 capas diferentes", () => expect(new Set(capas(18)).size).toBe(18));
  it("só repete depois de usar todas as combinações", () => {
    expect(new Set(capas(CAPAS_SEM_REPETIR)).size).toBe(CAPAS_SEM_REPETIR);
    expect(capaDe(CAPAS_SEM_REPETIR)).toBe(capaDe(0));
  });
  it("matérias vizinhas nunca têm a mesma cor", () => {
    const cores = capas(40).map((c) => c.split(" ")[0]);
    expect(cores.every((c, i) => c !== cores[i + 1])).toBe(true);
  });
  it("incluir uma matéria no fim não muda a capa das outras", () => expect(capas(19).slice(0, 18)).toEqual(capas(18)));
  it("toda classe tem desenho no CSS", () => {
    for (const classe of new Set(capas(CAPAS_SEM_REPETIR).flatMap((c) => c.split(" ")))) expect(css).toContain(`.${classe} `);
  });
});

describe("medida do tempo", () => {
  it("cresce junto com os minutos", () => expect([15, 30, 45, 60, 240].map(unidades)).toEqual([1, 2, 3, 4, 16]));
  it("tempo curto não some, e zero é zero", () => expect([1, 0].map(unidades)).toEqual([1, 0]));
  it("não passa das classes que existem", () => expect([tam(5_040), tam(99_999)]).toEqual(["tam-336", "tam-336"]));
  it("compara o que passa de uma semana", () => expect([tamRelativo(3_000, 6_000), tamRelativo(1, 0)]).toEqual(["tam-50", "tam-0"]));
});
