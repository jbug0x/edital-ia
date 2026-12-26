import { readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { novoToken } from "@edital/banco/contas";
import { CODIGOS } from "../servidor/conta/erros";

import { destinoSeguro, dizerCampo, dizerFalha, lerToken, pedir } from "./conta";

describe("textos dos erros", () => {
  const falha = (codigo: string, esperarS = 90) => dizerFalha({ codigo: codigo as "ocupado", esperarS });
  it("todo código do servidor tem título e o que fazer, sem palavra proibida", () => {
    for (const codigo of [...Object.keys(CODIGOS), "sem_internet"]) {
      const { titulo, texto } = falha(codigo);
      expect(titulo && texto, codigo).toBeTruthy();
      expect(`${titulo} ${texto}`, codigo).not.toMatch(/ops|desculp|inválid|_/i);
    }
  });
  it("diz a espera em minutos, para cima", () => {
    expect([0, 1, 60, 61, 899].map((s) => falha("muitas_tentativas", s).texto)).toEqual([
      "Espere 1 minuto e tente de novo.",
      "Espere 1 minuto e tente de novo.",
      "Espere 1 minuto e tente de novo.",
      "Espere 2 minutos e tente de novo.",
      "Espere 15 minutos e tente de novo.",
    ]);
  });
  it("não diz se o e-mail tem conta", () => {
    expect(falha("credenciais_invalidas").titulo).toBe("E-mail e senha não conferem");
    expect(dizerCampo("senha_curta", "senha", { minimo: 15, maximo: 128 })).toBe("Use pelo menos 15 caracteres.");
  });
});

describe("pedir", () => {
  afterEach(() => vi.unstubAllGlobals());
  const responder = (resposta: Response | Error) =>
    vi.stubGlobal("fetch", vi.fn(() => (resposta instanceof Error ? Promise.reject(resposta) : Promise.resolve(resposta))));
  it("traduz a resposta", async () => {
    responder(new Response(null, { status: 204 }));
    expect(await pedir("sair")).toBeNull();
    responder(Response.json({ erro: "muitas_tentativas" }, { status: 429, headers: { "Retry-After": "61" } }));
    expect(await pedir("entrar", {})).toEqual({ codigo: "muitas_tentativas", campos: {}, esperarS: 61 });
    responder(Response.json({ erro: "dados_invalidos", campos: { email: "email_invalido" } }, { status: 400 }));
    expect(await pedir("entrar", {})).toMatchObject({ campos: { email: "email_invalido" } });
  });
  it("aguenta rede caída, HTML no lugar do JSON e código desconhecido", async () => {
    responder(new TypeError("Failed to fetch"));
    expect((await pedir("sair"))?.codigo).toBe("sem_internet");
    responder(new Response("<html>", { status: 502 }));
    expect((await pedir("sair"))?.codigo).toBe("erro_interno");
    responder(Response.json({ erro: "toString" }, { status: 500 }));
    expect((await pedir("sair"))?.codigo).toBe("erro_interno");
  });
});

it("lê o token do link e recusa o que não é token", () => {
  const token = novoToken();
  expect(lerToken(`#token=${token}`)).toBe(token);
  for (const ruim of ["", "#", "#token=", `#token=${token}x`, `#token=${token.slice(1)}`, "#token=<script>", "#conteudo"]) expect(lerToken(ruim), ruim).toBeNull();
});

it("a volta só aceita caminho da lista", () => {
  for (const volta of [undefined, "", "https://exemplo.test", "//exemplo.test", "/\\exemplo.test", "/conta?x=1", "/api/saude", ["/conta", "//x"]]) {
    expect(destinoSeguro(volta)).toBe("/conta");
  }
});

it("toda página de (conta) passa pelo proxy que põe o nonce", async () => {
  const { config } = await import("../proxy");
  const pastas = readdirSync(new URL("../app/(conta)", import.meta.url), { withFileTypes: true }).filter((x) => x.isDirectory());
  expect(pastas.map((p) => `/${p.name}`).sort()).toEqual(config.matcher.filter((c) => c !== "/").sort());
});
