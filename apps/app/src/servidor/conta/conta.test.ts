import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { avisarSobreContas, enderecoDe, examinarConfiguracao, type ConfiguracaoDeConta } from "./configuracao";
import { mensagens, obterEnvio } from "./email";
import { acao, vazia } from "./rota";
import { conferirSenha, gerarHash, Vagas } from "./senha";
import { cadastro, entrada, redefinicao } from "./validacao";

vi.mock("server-only", () => ({}));

const PRODUCAO = { URL_DO_SITE: "https://site.exemplo.test", CONFIAR_CF_CONNECTING_IP: "1" };
const LOCAL = { URL_DO_SITE: "http://localhost:3000", ENVIO_DE_EMAIL: "arquivo" };
const SENHA = "correta cavalo bateria";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("configuração", () => {
  it("aceita produção com túnel e desenvolvimento em localhost", () => {
    expect(examinarConfiguracao(PRODUCAO).configuracao).toEqual({ origem: PRODUCAO.URL_DO_SITE, local: false, confiarNoCloudflare: true, emailEmArquivo: false });
    expect(examinarConfiguracao(LOCAL).configuracao).toEqual({ origem: LOCAL.URL_DO_SITE, local: true, confiarNoCloudflare: false, emailEmArquivo: true });
  });

  it.each([
    ["sem endereço", {}, "URL_DO_SITE"],
    ["http fora de localhost", { ...PRODUCAO, URL_DO_SITE: "http://site.exemplo.test" }, "URL_DO_SITE"],
    ["nome que imita localhost", { ...PRODUCAO, URL_DO_SITE: "http://localhost.exemplo.test" }, "URL_DO_SITE"],
    ["endereço com caminho", { ...PRODUCAO, URL_DO_SITE: "https://site.exemplo.test/x" }, "URL_DO_SITE"],
    ["endereço com usuário", { ...PRODUCAO, URL_DO_SITE: "https://a:segredo@site.exemplo.test" }, "URL_DO_SITE"],
    ["produção sem o IP do Cloudflare", { URL_DO_SITE: PRODUCAO.URL_DO_SITE }, "CONFIAR_CF_CONNECTING_IP"],
    ["produção com e-mail em arquivo", { ...PRODUCAO, ENVIO_DE_EMAIL: "arquivo" }, "ENVIO_DE_EMAIL"],
  ])("recusa %s", (_caso, variaveis, culpada) => {
    const { configuracao, problemas } = examinarConfiguracao(variaveis);
    expect(configuracao).toBeUndefined();
    expect(problemas.join()).toContain(culpada);
    expect(problemas.join()).not.toContain("segredo");
  });

  it.each([
    [{}, "Contas desligadas"],
    [LOCAL, "Nenhum e-mail é enviado"],
    [PRODUCAO, "Cadastro e redefinição de senha desligados"],
  ])("avisa ao subir (%#)", (variaveis, aviso) => {
    const avisos = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    for (const nome of ["URL_DO_SITE", "CONFIAR_CF_CONNECTING_IP", "ENVIO_DE_EMAIL"]) vi.stubEnv(nome, undefined);
    for (const [nome, valor] of Object.entries(variaveis)) vi.stubEnv(nome, valor);
    avisarSobreContas();
    expect(avisos.mock.calls[0]?.[0]).toContain(aviso);
  });

  it("sem envio configurado, falha fechado", () => {
    const configuracao = examinarConfiguracao(PRODUCAO).configuracao as ConfiguracaoDeConta;
    expect(() => obterEnvio(configuracao)).toThrow("envio_indisponivel");
  });
});

describe("endereço de quem pede", () => {
  const de = (ip: string | undefined, confiar = true) =>
    enderecoDe(new Headers(ip === undefined ? {} : { "cf-connecting-ip": ip, "x-forwarded-for": "9.9.9.9" }), {
      origem: "https://site.exemplo.test", local: !confiar, confiarNoCloudflare: confiar, emailEmArquivo: false,
    });

  it.each([
    ["203.0.113.7", "203.0.113.7"],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002::9", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
    ["::ffff:203.0.113.7", "203.0.113.7"],
  ])("%s conta como %s", (ip, esperado) => expect(de(ip)).toBe(esperado));

  it.each([undefined, "", "abc", "203.0.113.7, 1.1.1.1", "fe80::1%eth0"])("recusa cabeçalho ausente ou inválido: %j", (ip) => {
    expect(() => de(ip)).toThrow("conta_indisponivel");
  });

  it("sem confiança configurada, ignora o cabeçalho que qualquer um pode mandar", () => {
    expect(de("203.0.113.7", false)).toBe(de("198.51.100.1", false));
  });
});

describe("senha", () => {
  it("usa Argon2id com os parâmetros da OWASP e um sal por senha", async () => {
    const [um, dois] = await Promise.all([gerarHash(SENHA), gerarHash(SENHA)]);
    expect(um).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[\w+/]{22}\$[\w+/]{43}$/);
    expect(um).not.toBe(dois);
    expect(await conferirSenha(SENHA, um)).toBe(true);
    expect(await conferirSenha(`${SENHA} `, um)).toBe(false);
  });

  it("aceita a mesma letra acentuada digitada de outra forma", async () => {
    const hash = await gerarHash("coração de estudante".normalize("NFD"));
    expect(await conferirSenha("coração de estudante".normalize("NFC"), hash)).toBe(true);
  });

  it("sem conta, faz o mesmo cálculo e nunca aceita", async () => {
    const calculo = vi.spyOn(crypto, "argon2");
    const hash = await gerarHash(SENHA);
    calculo.mockClear();
    await conferirSenha(SENHA, hash);
    expect(await conferirSenha(SENHA, undefined)).toBe(false);
    const custos = calculo.mock.calls.map(([tipo, p]) => [tipo, p.memory, p.passes, p.parallelism, p.tagLength, Buffer.from(p.nonce as Buffer).length]);
    expect(custos).toHaveLength(2);
    expect(custos[0]).toEqual(custos[1]);
  });

  it("nunca passa de dois cálculos ao mesmo tempo e recusa fila sem fim", async () => {
    const vagas = new Vagas(2, 5);
    let agora = 0;
    let pico = 0;
    const tarefa = () =>
      vagas.usar(async () => {
        pico = Math.max(pico, ++agora);
        await new Promise((ok) => setTimeout(ok, 5));
        agora--;
        if (pico === 1) throw new Error("falha que também devolve a vaga");
      });
    const primeira = await Promise.allSettled(Array.from({ length: 20 }, tarefa));
    expect(pico).toBe(2);
    expect(primeira.filter((r) => r.status === "rejected" && r.reason.message === "ocupado")).toHaveLength(13);
    expect((await Promise.allSettled(Array.from({ length: 7 }, tarefa))).every((r) => r.status === "fulfilled")).toBe(true);
  });

  it("usa o limite de verdade: 60 de uma vez deixam no máximo 2 calculando", async () => {
    let agora = 0;
    let pico = 0;
    vi.spyOn(crypto, "argon2").mockImplementation((_tipo, _parametros, pronto) => {
      pico = Math.max(pico, ++agora);
      setTimeout(() => {
        agora--;
        pronto(null, Buffer.alloc(32));
      }, 1);
    });
    const respostas = await Promise.allSettled(Array.from({ length: 60 }, () => gerarHash(SENHA)));
    expect(pico).toBe(2);
    expect(respostas.filter((r) => r.status === "rejected")).toHaveLength(18);
  });
});

describe("validação", () => {
  const codigos = (dados: unknown, formato: typeof cadastro | typeof redefinicao | typeof entrada = cadastro) =>
    formato.safeParse(dados).error?.issues.map((i) => i.message) ?? [];
  const email = "ana@exemplo.test";

  it("normaliza o e-mail", () => {
    expect(cadastro.parse({ email: "  Ana@Exemplo.TEST ", senha: SENHA }).email).toBe(email);
  });

  it.each([
    ["curta", "a".repeat(14), ["senha_curta"]],
    ["no mínimo", "a".repeat(15), []],
    ["emoji conta como um caractere", "😀".repeat(14), ["senha_curta"]],
    ["no máximo", "é".repeat(128), []],
    ["longa", "a".repeat(129), ["senha_longa"]],
    ["igual ao e-mail", "ANA@exemplo.test", ["senha_obvia"]],
  ])("senha %s", (_caso, senha, esperado) => expect(codigos({ email, senha })).toEqual(esperado));

  it.each(["", "ana", "ana@", `${"a".repeat(250)}@x.test`, "ana@exemplo.test\nBcc: x@x.test", 5, null, ["ana@exemplo.test"]])("recusa o e-mail %j", (ruim) => {
    expect(codigos({ email: ruim, senha: SENHA })).toContain("email_invalido");
  });

  it("recusa campo a mais e token fora do formato", () => {
    expect(codigos({ email, senha: SENHA, admin: true })).toHaveLength(1);
    expect(codigos({ token: "x", senha: SENHA }, redefinicao)).toEqual(["invalido"]);
  });
});

describe("rota", () => {
  const rota = acao(entrada, async () => vazia(204));
  beforeEach(() => {
    vi.stubEnv("URL_DO_SITE", LOCAL.URL_DO_SITE);
    vi.stubEnv("ENVIO_DE_EMAIL", "arquivo");
  });
  const pedir = (cabecalhos: Record<string, string>, corpo: BodyInit | null = JSON.stringify({ email: "ana@exemplo.test", senha: "x" })) =>
    rota(new NextRequest("http://localhost:3000/api", { method: "POST", headers: { "content-type": "application/json", ...cabecalhos }, body: corpo, duplex: "half" } as ConstructorParameters<typeof NextRequest>[1]));
  const certa = { origin: LOCAL.URL_DO_SITE };

  it.each<[string, Record<string, string>]>([
    ["sem Origin", {}],
    ["Origin nula", { origin: "null" }],
    ["outro site", { origin: "https://mau.exemplo.test" }],
    ["outra porta", { origin: "http://localhost:3001" }],
    ["https no lugar de http", { origin: "https://localhost:3000" }],
    ["prefixo igual", { origin: "http://localhost:3000.mau.test" }],
    ["Host forjado para combinar com a Origin", { origin: "https://mau.exemplo.test", host: "mau.exemplo.test", "x-forwarded-host": "mau.exemplo.test" }],
  ])("recusa %s", async (_caso, cabecalhos) => {
    const resposta = await pedir(cabecalhos);
    expect(resposta.status).toBe(403);
    expect(await resposta.json()).toEqual({ erro: "origem_recusada" });
  });

  it("aceita a origem configurada, sem cache", async () => {
    const resposta = await pedir(certa);
    expect(resposta.status).toBe(204);
    expect(resposta.headers.get("cache-control")).toBe("no-store");
  });

  it("para de ler um corpo gigante logo no começo, mesmo sem Content-Length", async () => {
    let enviados = 0;
    const semFim = new ReadableStream<Uint8Array>({
      pull(controle) {
        enviados++;
        controle.enqueue(new Uint8Array(1_024).fill(97));
      },
    });
    const resposta = await pedir(certa, semFim);
    expect(resposta.status).toBe(413);
    expect(await resposta.json()).toEqual({ erro: "corpo_grande" });
    expect(enviados).toBeLessThan(10);
  });

  it.each([
    ["formulário", { "content-type": "application/x-www-form-urlencoded" }, "a=1", 415, "formato_recusado"],
    ["JSON quebrado", {}, "{", 400, "dados_invalidos"],
    ["corpo vazio", {}, null, 400, "dados_invalidos"],
    ["lista", {}, "[]", 400, "dados_invalidos"],
  ])("recusa %s", async (_caso, cabecalhos, corpo, status, erro) => {
    const resposta = await pedir({ ...certa, ...cabecalhos }, corpo);
    expect(resposta.status).toBe(status);
    expect(await resposta.json()).toMatchObject({ erro });
  });

  it("erro inesperado vira código, sem mensagem na resposta nem no log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const quebrada = acao(null, async () => Promise.reject(new Error("ana@exemplo.test")));
    const resposta = await quebrada(new NextRequest("http://localhost:3000/api", { method: "POST", headers: certa }));
    expect([resposta.status, await resposta.json()]).toEqual([500, { erro: "erro_interno" }]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("ana@");
  });

  it("sem configuração, responde 503", async () => {
    vi.stubEnv("URL_DO_SITE", "");
    expect((await pedir(certa)).status).toBe(503);
  });
});

it("o link leva o token depois do #, que não chega a servidor nem a Referer", () => {
  const { texto } = mensagens.redefinir("ana@exemplo.test", "https://site.exemplo.test", "T".repeat(43));
  const link = new URL(/https:\S+/.exec(texto)?.[0] ?? "");
  expect(link.origin).toBe("https://site.exemplo.test");
  expect(link.search).toBe("");
  expect(link.hash).toBe(`#token=${"T".repeat(43)}`);
});
