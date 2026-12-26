import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as esperar } from "node:timers/promises";
import { expect, test } from "vitest";
import { exigirContainer, limparContainer } from "./isolamento.ts";

// As barreiras de verdade só existem na imagem: sem elas, o leitor nem sobe lá (ver exigirContainer).
test("fora do container, recusa rodar e não mata processo nenhum", async () => {
  expect(exigirContainer).toThrow();
  const outro = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
  await once(outro, "spawn");
  try {
    await expect(limparContainer()).rejects.toThrow();
    await esperar(100);
    expect([outro.exitCode, outro.signalCode]).toEqual([null, null]);
  } finally {
    outro.kill("SIGKILL");
  }
});
