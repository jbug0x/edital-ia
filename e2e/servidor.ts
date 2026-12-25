// Sobe o build de produção como o container faz: o servidor standalone, com os estáticos ao lado.
import { cpSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const app = fileURLToPath(new URL("../apps/app", import.meta.url));
const pronto = `${app}/.next/standalone/apps/app`;

if (!existsSync(`${pronto}/server.js`)) {
  throw new Error("Não há build de produção. Rode `npm run build` antes dos testes de ponta a ponta.");
}
cpSync(`${app}/.next/static`, `${pronto}/.next/static`, { recursive: true });
if (existsSync(`${app}/public`)) cpSync(`${app}/public`, `${pronto}/public`, { recursive: true });

process.env = { ...process.env, NODE_ENV: "production" };
await import(new URL(`file://${pronto}/server.js`).href);
