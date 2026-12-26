import { expect, it } from "vitest";

import { cadastro, SENHA_MAXIMA, SENHA_MINIMA } from "../servidor/conta/validacao";

import { dizerTamanho, tamanhoErrado } from "./senha";

const LIMITES = { minimo: SENHA_MINIMA, maximo: SENHA_MAXIMA };

it("mede a senha igual ao servidor", () => {
  const doServidor = (senha: string) => cadastro.safeParse({ email: "a@exemplo.test", senha }).error?.issues[0]?.message ?? null;
  // Emoji, letra com acento separado e espaço contam como a pessoa vê.
  for (const letra of ["a", " ", "🙂", "e\u0301"]) {
    for (const total of [SENHA_MINIMA - 1, SENHA_MINIMA, SENHA_MAXIMA, SENHA_MAXIMA + 1]) {
      const senha = letra.repeat(total);
      expect(tamanhoErrado(senha, LIMITES), `${letra} x ${total}`).toBe(doServidor(senha));
    }
  }
});
it("diz só o tamanho", () => {
  expect(["abc", "a".repeat(15), "a".repeat(129)].map((s) => dizerTamanho(s, { minimo: 15, maximo: 128 }))).toEqual([
    "3 de 15 caracteres", "15 caracteres, tamanho suficiente", "129 caracteres. O máximo é 128.",
  ]);
});
