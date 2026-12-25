import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { PORTAS_DE_SUBIDA } from "../ambiente.ts";

test.skip(({ isMobile }) => isMobile, "já conferido no projeto desktop");

/** Sobe o app com esta URL_BANCO_APP e espera ele sair. Se não sair, `codigo` é null. */
function subir(porta: number, urlBanco: string | undefined): Promise<{ codigo: number | null; saida: string }> {
  const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(porta), HOSTNAME: "127.0.0.1" };
  delete env["URL_BANCO_APP"];
  if (urlBanco !== undefined) env["URL_BANCO_APP"] = urlBanco;
  return new Promise((resolver, rejeitar) => {
    const app = spawn(process.execPath, ["--import", "tsx", "servidor.ts"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env,
      timeout: 15_000,
      killSignal: "SIGKILL",
    });
    let saida = "";
    app.stdout.on("data", (parte) => (saida += parte));
    app.stderr.on("data", (parte) => (saida += parte));
    app.on("error", rejeitar);
    app.on("close", (codigo) => resolver({ codigo, saida }));
  });
}

test("sem URL_BANCO_APP o app não sobe e diz qual variável falta", async () => {
  const { codigo, saida } = await subir(PORTAS_DE_SUBIDA[0], undefined);
  expect(codigo, saida).toBe(1);
  expect(saida).toContain("URL_BANCO_APP");
});

test("com URL_BANCO_APP inválida o app não sobe e não mostra o valor", async () => {
  const { codigo, saida } = await subir(PORTAS_DE_SUBIDA[1], "isto nao e url senha-que-nao-pode-vazar");
  expect(codigo, saida).toBe(1);
  expect(saida).toContain("URL_BANCO_APP");
  expect(saida).not.toContain("senha-que-nao-pode-vazar");
});
