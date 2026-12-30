import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { APP, APP_COM_CONTAS, APP_SEM_BANCO, APP_SEM_ENVIO, PASTA_DOS_PDFS } from "./ambiente.ts";

// No PC, as variáveis vêm do .env da raiz. O que já está no ambiente tem preferência.
const arquivoEnv = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(arquivoEnv)) process.loadEnvFile(arquivoEnv);

const emCi = Boolean(process.env["CI"]);
// Só para máquinas com um Chromium já instalado em outro lugar.
const executablePath = process.env["CHROMIUM_E2E"];

function servidor(url: string, urlBanco: string, urlDoSite: string, envio: "0" | "1" = "0") {
  return {
    command: "node --import tsx servidor.ts",
    url,
    env: {
      PORT: new URL(url).port,
      HOSTNAME: "127.0.0.1",
      URL_BANCO_APP: urlBanco,
      URL_DO_SITE: urlDoSite,
      ENVIO_DE_EMAIL: "arquivo",
      ENVIO_DE_PDF: envio,
      PASTA_DOS_PDFS,
    },
    reuseExistingServer: false,
    timeout: 60_000,
  };
}

const urlBanco = process.env["URL_BANCO_APP"];
if (!urlBanco) throw new Error("Defina URL_BANCO_APP: os testes de ponta a ponta usam um Postgres real.");

/** Os que usam a pasta dos PDFs, a fila, o worker e o leitor, que são um só para todos. */
const DO_PDF = /pdf.*\.spec\.ts/;

export default defineConfig({
  testDir: "testes",
  globalTeardown: "./limpar.ts",
  forbidOnly: emCi,
  fullyParallel: true,
  retries: 0,
  reporter: emCi ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: APP,
    locale: "pt-BR",
    // Trace, vídeo e captura guardam o conteúdo da tela, que terá dado de usuário nas próximas etapas.
    trace: "off",
    video: "off",
    screenshot: "off",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  projects: [
    { name: "celular", testIgnore: DO_PDF, use: { ...devices["Pixel 7"] } },
    { name: "desktop", testIgnore: DO_PDF, use: { ...devices["Desktop Chrome"] } },
    // Um por vez: o worker de um arquivo pegaria o PDF do outro.
    { name: "pdf", testMatch: DO_PDF, workers: 1, use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: [
    servidor(APP, urlBanco, APP_COM_CONTAS, "1"),
    servidor(APP_SEM_ENVIO.replace("localhost", "127.0.0.1"), urlBanco, APP_SEM_ENVIO),
    servidor(APP_SEM_BANCO, "postgresql://edital_app:ficticia@127.0.0.1:1/edital", ""),
  ],
});
