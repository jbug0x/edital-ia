import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { afterAll, expect, test } from "vitest";
import { executar, type OpcoesDeExecucao } from "./processo.ts";

const pasta = mkdtempSync(join(tmpdir(), "teste-processo-"));
afterAll(() => rmSync(pasta, { recursive: true, force: true }));

/** Roda um trecho de JavaScript no lugar do poppler. */
const rodar = (codigo: string, opcoes: Partial<OpcoesDeExecucao> = {}) =>
  executar(process.execPath, ["-e", codigo], {
    pasta,
    sinal: new AbortController().signal,
    tempoMs: 10_000,
    saidaMaxima: 1_000_000,
    ...opcoes,
  });

test("devolve código, saída e erros", async () => {
  const { codigo, saida, erros } = await rodar("console.log('a'); console.error('b'); process.exitCode = 3");
  expect([codigo, saida.toString(), erros]).toEqual([3, "a\n", "b\n"]);
});

test("não repassa o ambiente do leitor", async () => {
  process.env.SEGREDO_DE_TESTE = "x";
  const { saida } = await rodar("console.log(JSON.stringify(process.env))");
  delete process.env.SEGREDO_DE_TESTE;
  const ambiente = JSON.parse(saida.toString()) as Record<string, string>;
  expect(ambiente).toMatchObject({ OMP_THREAD_LIMIT: "1", TMPDIR: pasta });
  expect(ambiente).not.toHaveProperty("SEGREDO_DE_TESTE");
});

test("mata quem passa do tempo", async () => {
  await expect(rodar("setInterval(() => {}, 1000)", { tempoMs: 200 })).rejects.toThrow("tempo_esgotado");
});

test("mata quem escreve demais", async () => {
  const codigo = "const b = Buffer.alloc(65536); const f = () => process.stdout.write(b, f); f()";
  await expect(rodar(codigo)).rejects.toThrow("grande_demais");
});

test("não trava com erros sem fim", async () => {
  const { codigo, erros } = await rodar("process.stderr.write('x'.repeat(5_000_000))");
  expect(codigo).toBe(0);
  expect(erros.length).toBeLessThan(200_000);
});

test.runIf(process.platform === "linux")("abortar mata também o processo neto", async () => {
  const cancelar = new AbortController();
  const arquivo = join(pasta, "neto");
  const espera = rodar(
    `const { spawn } = require("node:child_process");
     const neto = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" });
     require("node:fs").writeFileSync(${JSON.stringify(arquivo)}, String(neto.pid));
     setInterval(() => {}, 1000);`,
    { sinal: cancelar.signal },
  );
  const lerNeto = () => {
    try {
      return Number(readFileSync(arquivo, "utf8"));
    } catch {
      return 0;
    }
  };
  while (!lerNeto()) await esperar(10);
  cancelar.abort(new Error("motivo do aborto"));
  await expect(espera).rejects.toThrow("motivo do aborto");
  await expect.poll(() => estaVivo(lerNeto())).toBe(false);
});

/** Um processo morto que ninguém recolheu (Z) já não roda. */
function estaVivo(pid: number) {
  try {
    return !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, "utf8"));
  } catch {
    return false;
  }
}

test("processo morto pelo sistema vira grande_demais, e não resposta parcial", async () => {
  await expect(rodar("process.kill(process.pid, 'SIGKILL')")).rejects.toThrow("grande_demais");
});

test("programa ausente tem mensagem clara", async () => {
  const opcoes = { pasta, sinal: new AbortController().signal, tempoMs: 1_000, saidaMaxima: 1 };
  await expect(executar("programa-que-nao-existe", [], opcoes)).rejects.toThrow("programa ausente");
});
