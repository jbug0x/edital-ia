import { expect, it } from "vitest";

import { comSiglas } from "./siglas";

const siglas = (...nomes: string[]) => comSiglas(nomes.map((nome) => ({ nome }))).map((m) => m.sigla);

it("usa a primeira palavra que distingue a matéria, sem acento", () => {
  expect(siglas("Língua Portuguesa", "Noções de Direito", "Ética Pública", "Conhecimentos Específicos")).toEqual(["POR", "DIR", "ETI", "ESP"]);
});
it("passa para a palavra seguinte quando a sigla repete", () => {
  expect(siglas("Direito Administrativo", "Direito Constitucional", "Gestão de Riscos", "Gestão Pública")).toEqual(["DIR", "CON", "GES", "PUB"]);
});
it("nunca repete, mesmo com nomes iguais ou sem palavra que sirva", () => {
  const lista = siglas("Direito", "Direito", "Direito", "Noções de", "123");
  expect(new Set(lista).size).toBe(lista.length);
});
