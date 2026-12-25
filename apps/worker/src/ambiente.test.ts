import { expect, test } from "vitest";
import { lerAmbienteDoWorker } from "./ambiente.ts";

const base = {
  URL_BANCO_WORKER: "postgres://edital_worker:senha@localhost:5432/edital",
  URL_LEITOR: "http://localhost:4000",
};

test("usa a porta 4001 quando PORTA_SAUDE não existe", () => {
  expect(lerAmbienteDoWorker(base).PORTA_SAUDE).toBe(4001);
});

test.each(["1", "65535"])("aceita a porta %s", (valor) => {
  expect(lerAmbienteDoWorker({ ...base, PORTA_SAUDE: valor }).PORTA_SAUDE).toBe(Number(valor));
});

test.each(["0", "-1", "65536", "99999", "40.5", "abc987"])("recusa a porta %s sem mostrar o valor", (valor) => {
  // Mensagem exata: prova que o valor recebido não aparece.
  expect(() => lerAmbienteDoWorker({ ...base, PORTA_SAUDE: valor })).toThrow(
    /^Variáveis de ambiente inválidas:\n- PORTA_SAUDE: deve (ficar entre 1 e 65535|ser um número inteiro|ser um número de porta)$/,
  );
});
