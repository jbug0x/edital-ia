import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { limparDeHoraEmHora } from "./limpeza.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("roda ao começar e a cada hora, continua depois de falha e para com o sinal", async () => {
  const erros = vi.spyOn(console, "error").mockImplementation(() => undefined);
  const parar = new AbortController();
  const limpar = vi.fn().mockRejectedValueOnce(new Error("segredo na mensagem")).mockResolvedValue(undefined);
  limparDeHoraEmHora("contas", limpar, parar.signal);
  expect(limpar).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(2 * 3_600_000);
  expect(limpar).toHaveBeenCalledTimes(3);
  expect(erros.mock.calls).toEqual([["Limpeza de contas falhou (Error)"]]);
  parar.abort();
  await vi.advanceTimersByTimeAsync(3 * 3_600_000);
  expect(limpar).toHaveBeenCalledTimes(3);
});
