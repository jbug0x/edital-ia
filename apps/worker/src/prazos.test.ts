import { FILA_LEITURA, FILAS } from "@edital/banco/fila";
import { expect, it } from "vitest";
import { lerAmbiente } from "../../leitor/src/ambiente.ts";
import { PRAZO_MS } from "./leitor.ts";

it("cada prazo da leitura cabe no de quem espera por ele", () => {
  const { TEMPO_PAGINA_OCR_S, TEMPO_OCR_S, TEMPO_LIMITE_S } = lerAmbiente({});
  const fila = FILAS.find((f) => f.name === FILA_LEITURA)?.expireInSeconds ?? 0;
  const prazos = [TEMPO_PAGINA_OCR_S, TEMPO_OCR_S, TEMPO_LIMITE_S, PRAZO_MS / 1000, fila];
  expect(prazos).toEqual([...prazos].sort((a, b) => a - b));
  expect(new Set(prazos).size).toBe(prazos.length);
});
