/* Apoio dos testes de conta: lê as mensagens gravadas em arquivo e mexe no banco no lugar do tempo. */
import { randomUUID } from "node:crypto";
import { readdir, readFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { criarBanco } from "@edital/banco";
import { expect, type APIRequestContext } from "@playwright/test";
import { APP_COM_CONTAS } from "./ambiente.ts";

export const SENHA = "uma frase longa de teste";
export const OUTRA_SENHA = "outra frase bem diferente";

const DOMINIO = "e2e.example";
export const novoEmail = () => `pessoa-${randomUUID()}@${DOMINIO}`;

const app = (caminho: string) => fileURLToPath(new URL(`../apps/app/${caminho}/`, import.meta.url));
/** O build roda dentro de .next/standalone; o `next dev`, em apps/app. */
const PASTAS = [app(".next/standalone/apps/app/emails-locais"), app("emails-locais")];

async function mensagensPara(email: string): Promise<{ arquivo: string; texto: string }[]> {
  const achadas: { arquivo: string; texto: string }[] = [];
  for (const pasta of PASTAS) {
    for (const nome of (await readdir(pasta).catch(() => [])).sort()) {
      const texto = await readFile(pasta + nome, "utf8").catch(() => "");
      if (texto.includes(`Para: ${email}\n`)) achadas.push({ arquivo: pasta + nome, texto });
    }
  }
  return achadas;
}

/** Espera a mensagem de número `quantas` e devolve o texto. Ela sai depois da resposta da rota. */
export async function lerMensagem(email: string, quantas = 1): Promise<string> {
  await expect.poll(async () => (await mensagensPara(email)).length, { message: `mensagem ${quantas} para a pessoa` }).toBe(quantas);
  return (await mensagensPara(email)).at(-1)?.texto ?? "";
}
/** O caminho com o token, como está na mensagem. */
export async function lerLink(email: string, quantas = 1): Promise<string> {
  const [link = ""] = /http:\/\/localhost:\d+\/\S+#token=\S+/.exec(await lerMensagem(email, quantas)) ?? [];
  expect(link, "a mensagem tem um link com token").not.toBe("");
  return link;
}

const postar = async (pedidos: APIRequestContext, rota: string, data: object) =>
  (await pedidos.post(`${APP_COM_CONTAS}/api/conta/${rota}`, { data, headers: { Origin: APP_COM_CONTAS } })).status();
export const pedirPelaApi = postar;

/** Cria uma conta confirmada. Os cookies ficam em `pedidos`: use os de um contexto para ele começar logado. */
export async function criarConta(pedidos: APIRequestContext): Promise<string> {
  const email = novoEmail();
  expect(await postar(pedidos, "cadastrar", { email, senha: SENHA })).toBe(202);
  const token = (await lerLink(email)).split("#token=")[1];
  expect(await postar(pedidos, "confirmar", { token, senha: SENHA })).toBe(204);
  return email;
}

async function noBanco(consulta: string, valores: unknown[] = []) {
  const url = process.env["URL_BANCO_ADMIN"];
  if (!url) throw new Error("Defina URL_BANCO_ADMIN: os testes de conta vencem links e zeram contadores no banco.");
  const { db, encerrar } = criarBanco(url);
  try {
    return await db.$client.query(consulta, valores);
  } finally {
    await encerrar();
  }
}
/**
 * Zera só os limites por endereço, que todos os testes dividem. Os de cada e-mail ficam, para não atrapalhar o
 * teste de limite que roda ao mesmo tempo. Os nomes vêm de servidor/conta/limites.ts.
 */
export const zerarLimitesDoEndereco = () =>
  noBanco("DELETE FROM edital.tentativas WHERE chave = ANY (SELECT sha256(convert_to(nome || ':ip:local', 'UTF8')) FROM unnest($1::text[]) nome)", [
    ["cadastrar", "esqueci", "link", "entrar", "calculo"],
  ]);
export async function vencerLinks(email: string) {
  const { rowCount } = await noBanco("UPDATE edital.links_de_conta SET expira_em = now() - interval '1 minute' WHERE email = $1", [email]);
  expect(rowCount, "havia link para vencer").toBeGreaterThan(0);
}
/** Como se a pessoa já tivesse enviado `quantos` PDFs, o mais antigo há `horas`. */
export const gastarEnvios = (email: string, quantos: number, horas: number) =>
  noBanco(
    "INSERT INTO edital.envios (edital_id, usuario_id, enviado_em) SELECT gen_random_uuid(), id, now() - $3 * interval '1 hour' + n * interval '1 minute' FROM edital.contas, generate_series(0, $2::int - 1) n WHERE email = $1",
    [email, quantos, horas],
  );
/** Apaga só o que os testes criaram. */
export async function limparContasDeTeste() {
  const daqui = [`%@${DOMINIO}`];
  await noBanco("DELETE FROM edital.links_de_conta WHERE email LIKE $1", daqui);
  await noBanco("DELETE FROM edital.contas WHERE email LIKE $1", daqui);
  for (const pasta of PASTAS) {
    for (const nome of await readdir(pasta).catch(() => [])) {
      if ((await readFile(pasta + nome, "utf8").catch(() => "")).includes(`@${DOMINIO}\n`)) await rm(pasta + nome, { force: true });
    }
  }
}
