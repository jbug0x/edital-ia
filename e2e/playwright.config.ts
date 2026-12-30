import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { APP, APP_COM_CONTAS, APP_SEM_BANCO, PASTA_DOS_PDFS } from "./ambiente.ts";

// No PC, as variáveis vêm do .env da raiz. O que já está no ambiente tem preferência.
const arquivoEnv = fileURLToPath(new URL("../.env", import.meta.url));
if (existsSync(arquivoEnv)) process.loadEnvFile(arquivoEnv);

const emCi = Boolean(process.env["CI"]);
// Só para máquinas com um Chromium já instalado em outro lugar.
const executablePath = process.env["CHROMIUM_E2E"];

function servidor(url: string, urlBanco: string, urlDoSite: string) {
  return {
    command: "node --import tsx servidor.ts",
    url,
    env: {
      PORT: new URL(url).port,
      HOSTNAME: "127.0.0.1",
      URL_BANCO_APP: urlBanco,
      URL_DO_SITE: urlDoSite,
      ENVIO_DE_EMAIL: "arquivo",
      // Só o site com contas recebe PDF. O outro mostra o que a API responde com o envio desligado.
      ENVIO_DE_PDF: urlDoSite ? "1" : "0",
      PASTA_DOS_PDFS,
    },
    reuseExistingServer: false,
    timeout: 60_000,
  };
}

const urlBanco = process.env["URL_BANCO_APP"];
if (!urlBanco) throw new Error("Defina URL_BANCO_APP: os testes de ponta a ponta usam um Postgres real.");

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
    { name: "celular", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: [servidor(APP, urlBanco, APP_COM_CONTAS), servidor(APP_SEM_BANCO, "postgresql://edital_app:ficticia@127.0.0.1:1/edital", "")],
});
