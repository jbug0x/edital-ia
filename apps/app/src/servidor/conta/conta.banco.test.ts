import { createHash, randomBytes, randomInt } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { editais } from "@edital/banco";
import { NextRequest, type NextResponse } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirPool } from "../../../../../packages/banco/testes/ajudas.ts";
import { obterBanco } from "../banco";
import * as acoes from "./acoes";
import { comContaLogada, obterConta } from "./sessao";

const { tarefas, navegador } = vi.hoisted(() => ({
  tarefas: [] as Promise<void>[],
  navegador: { cookies: {} as Record<string, string> },
}));
vi.mock("server-only", () => ({}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (tarefa: () => Promise<void>) => void tarefas.push(new Promise((ok) => setImmediate(ok)).then(tarefa)),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (nome: string) => (navegador.cookies[nome] === undefined ? undefined : { value: navegador.cookies[nome] }) }),
}));

const SITE = "https://site.exemplo.test";
const DOMINIO = "@rotas.exemplo.test";
const SENHA = "correta cavalo bateria";
const NOVA = "outra frase bem comprida";
const admin = abrirPool("URL_BANCO_ADMIN");
const novoEmail = () => `${randomBytes(6).toString("hex")}${DOMINIO}`;
const novoIp = () => `10.${[...randomBytes(3)].join(".")}`;
/** Grupo de IPv6 sem zero à esquerda, como o servidor escreve: com "0a3f", o contador teria outro nome. */
const novoGrupo = () => randomInt(0x1000, 0x10000).toString(16);
const mediana = (valores: number[]) => [...valores].sort((a, b) => a - b)[Math.floor(valores.length / 2)] ?? 0;

let pasta: string;
let ip: string;
const console_ = { saida: [] as unknown[][] };

/** O que o site enviou por e-mail desde a última leitura. */
async function emails(): Promise<{ para: string; texto: string; token: string }[]> {
  await Promise.all(tarefas.splice(0));
  const dir = path.join(pasta, "emails-locais");
  const nomes = (await readdir(dir).catch(() => [])).sort();
  const lidos = await Promise.all(nomes.map((n) => readFile(path.join(dir, n), "utf8")));
  await rm(dir, { recursive: true, force: true });
  return lidos.map((texto) => ({ para: /^Para: (.*)$/m.exec(texto)?.[1] ?? "", texto, token: /#token=([\w-]{43})/.exec(texto)?.[1] ?? "" }));
}

type Cookies = Record<string, string>;
function chamar(rota: (p: NextRequest) => Promise<NextResponse>, dados: object | null, cookies: Cookies = {}, extra: Record<string, string> = {}) {
  return rota(
    new NextRequest(`${SITE}/api/conta`, {
      method: "POST",
      headers: {
        origin: SITE,
        "cf-connecting-ip": ip,
        cookie: Object.entries(cookies).map(([n, v]) => `${n}=${v}`).join("; "),
        ...(dados && { "content-type": "application/json" }),
        ...extra,
      },
      body: dados && JSON.stringify(dados),
    }),
  );
}
const cookiesDe = (r: NextResponse): Cookies => Object.fromEntries(r.cookies.getAll().map((c) => [c.name, c.value]));
const quem = async (cookies: Cookies) => {
  navegador.cookies = cookies;
  return obterConta();
};
const retrato = async (r: NextResponse) => ({ status: r.status, corpo: await r.text(), cabecalhos: [...r.headers].filter(([n]) => n !== "set-cookie"), cookies: r.cookies.getAll().map((c) => c.name) });

async function criarConta(email = novoEmail()) {
  expect((await chamar(acoes.cadastrar, { email, senha: SENHA })).status).toBe(202);
  const [mensagem] = await emails();
  const resposta = await chamar(acoes.confirmar, { token: mensagem?.token, senha: SENHA });
  expect(resposta.status).toBe(204);
  return { email, cookies: cookiesDe(resposta) };
}
const contagem = async (nome: string) =>
  (await admin.query<{ quantidade: number }>("select quantidade from edital.tentativas where chave = $1", [createHash("sha256").update(nome).digest()])).rows[0]?.quantidade ?? 0;
/** Deixa um contador como se já tivesse sido usado. */
const gastar = (nome: string, quantidade: number) =>
  admin.query(
    "insert into edital.tentativas values ($1, $2, now() + interval '15 minutes') on conflict (chave) do update set quantidade = excluded.quantidade",
    [createHash("sha256").update(nome).digest(), quantidade],
  );
const linhasDeContadores = async () => Number((await admin.query<{ n: string }>("select count(*) as n from edital.tentativas")).rows[0]?.n);
/** Quatro por vez, o máximo que um endereço pode ter em andamento. */
async function emLotes(vezes: number, fn: (i: number) => Promise<NextResponse>): Promise<number[]> {
  const status: number[] = [];
  for (let i = 0; i < vezes; i += 4) status.push(...(await Promise.all(Array.from({ length: Math.min(4, vezes - i) }, (_, j) => fn(i + j)))).map((r) => r.status));
  return status;
}
const entrar = (email: string, senha = SENHA, cookies: Cookies = {}) => chamar(acoes.entrar, { email, senha }, cookies);

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "conta-"));
  vi.spyOn(process, "cwd").mockReturnValue(pasta);
  for (const nivel of ["log", "info", "warn", "error"] as const) vi.spyOn(console, nivel).mockImplementation((...a) => void console_.saida.push(a));
});
beforeEach(async () => {
  ip = novoIp();
  // Produção de verdade, com IP do Cloudflare. Só o envio é trocado, porque nenhum serviço foi escolhido.
  vi.stubEnv("URL_DO_SITE", SITE);
  vi.stubEnv("CONFIAR_CF_CONNECTING_IP", "1");
  vi.stubEnv("ENVIO_DE_EMAIL", "");
  await emails();
});
vi.mock("./email", async (original) => {
  const modulo = await original<typeof import("./email")>();
  return { ...modulo, obterEnvio: (c: Parameters<typeof modulo.obterEnvio>[0]) => (process.env["SEM_ENVIO"] ? modulo.obterEnvio(c) : modulo.obterEnvio({ ...c, emailEmArquivo: true })) };
});
afterAll(async () => {
  vi.restoreAllMocks();
  await rm(pasta, { recursive: true, force: true });
  await admin.query("delete from edital.contas where email like $1", [`%${DOMINIO}`]);
  await admin.query("delete from edital.links_de_conta where email like $1", [`%${DOMINIO}`]);
  await Promise.all([admin.end(), obterBanco().$client.end()]);
});

describe("caminho principal", () => {
  it("cadastra, confirma, entra, troca a senha, esquece, redefine e sai", async () => {
    const { email, cookies } = await criarConta();
    expect(await quem(cookies)).toMatchObject({ email });

    const outra = await entrar(email);
    expect(outra.status).toBe(204);
    const troca = await chamar(acoes.trocar, { senhaAtual: SENHA, senhaNova: NOVA }, cookies);
    expect(troca.status).toBe(204);
    expect(await quem(cookies)).toBeUndefined();
    expect(await quem(cookiesDe(outra))).toBeUndefined();
    expect(await quem(cookiesDe(troca))).toMatchObject({ email });
    expect((await emails())[0]?.texto).toContain("acabou de mudar");
    expect((await entrar(email)).status).toBe(401);

    expect((await chamar(acoes.esqueciASenha, { email })).status).toBe(202);
    const [mensagem] = await emails();
    const redefinida = await chamar(acoes.redefinir, { token: mensagem?.token, senha: SENHA });
    expect(redefinida.status).toBe(204);
    expect(await quem(cookiesDe(troca))).toBeUndefined();
    expect(redefinida.cookies.get("__Host-sessao")?.value).toBe("");
    expect((await chamar(acoes.redefinir, { token: mensagem?.token, senha: NOVA })).status).toBe(400);

    const [um, dois] = [cookiesDe(await entrar(email)), cookiesDe(await entrar(email))];
    expect((await chamar(acoes.sair, null, um)).status).toBe(204);
    expect(await quem(um)).toBeUndefined();
    expect(await quem(dois)).toMatchObject({ email });
    const tres = cookiesDe(await entrar(email));
    expect((await chamar(acoes.sairDeTodos, null, dois)).status).toBe(204);
    expect(await quem(tres)).toBeUndefined();
  });

  it("os cookies saem com todas as proteções", async () => {
    const { email } = await criarConta();
    const cabecalhos = (await entrar(email)).headers.getSetCookie();
    expect(cabecalhos).toHaveLength(2);
    for (const c of cabecalhos) {
      expect(c).toMatch(/^__Host-(sessao|aparelho)=[\w-]{43}; Path=\/; /);
      expect(c).toMatch(/; Secure/);
      expect(c).toMatch(/; HttpOnly/);
      expect(c).toMatch(/; SameSite=lax/i);
      expect(c).not.toMatch(/Domain/i);
    }
  });
});

describe("não revela se o e-mail tem conta", () => {
  it("cadastro, entrada e esqueci a senha respondem igual, byte a byte", async () => {
    const { email } = await criarConta();
    const ninguem = novoEmail();
    for (const [rota, senha] of [[acoes.cadastrar, NOVA], [acoes.entrar, NOVA], [acoes.esqueciASenha, undefined]] as const) {
      const [com, sem] = [await chamar(rota, { email, senha }), await chamar(rota, { email: ninguem, senha })];
      expect(await retrato(com)).toEqual(await retrato(sem));
    }
    const enviados = await emails();
    expect(enviados.filter((e) => e.para === email).map((e) => e.texto.includes("já existe"))).toEqual([true, false]);
    // Quem não tem conta recebe a confirmação do cadastro e, como o cadastro espera, a redefinição.
    expect(enviados.filter((e) => e.para === ninguem)).toHaveLength(2);
  });

  it("esqueci a senha não envia nada a quem não tem conta", async () => {
    expect((await chamar(acoes.esqueciASenha, { email: novoEmail() })).status).toBe(202);
    expect(await emails()).toEqual([]);
  });

  it("o tempo é igual, dentro da variação normal", async () => {
    const { email } = await criarConta();
    const casos: [string, (email: string) => Promise<NextResponse>][] = [
      ["entrar", (e) => entrar(e, NOVA)],
      ["cadastrar", (e) => chamar(acoes.cadastrar, { email: e, senha: NOVA })],
      ["esqueci", (e) => chamar(acoes.esqueciASenha, { email: e })],
    ];
    for (const [nome, pedir] of casos) {
      const tempos = { com: [] as number[], sem: [] as number[] };
      for (let i = 0; i < 40; i++) {
        for (const qual of i % 2 ? (["com", "sem"] as const) : (["sem", "com"] as const)) {
          ip = novoIp();
          const inicio = performance.now();
          await pedir(qual === "com" ? email : novoEmail());
          tempos[qual].push(performance.now() - inicio);
          await Promise.all(tarefas.splice(0));
        }
      }
      const [com, sem] = [mediana(tempos.com), mediana(tempos.sem)];
      process.stdout.write(`tempo ${nome}: com conta ${com.toFixed(2)} ms, sem conta ${sem.toFixed(2)} ms\n`);
      // Sem o cálculo de mentira, a diferença em "entrar" seria de dezenas de milissegundos.
      expect(Math.abs(com - sem), nome).toBeLessThan(8);
    }
    await emails();
  }, 60_000);
});

describe("ataques", () => {
  it("força bruta de um IP: 10 tentativas, e a senha certa também é recusada depois", async () => {
    const { email } = await criarConta();
    const status = await emLotes(40, (i) => entrar(email, `errada número ${i}`));
    expect(status.filter((s) => s === 401)).toHaveLength(10);
    expect(status.filter((s) => s === 429)).toHaveLength(30);
    const certa = await entrar(email);
    expect(certa.status).toBe(429);
    expect(Number(certa.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("um IP contra muitas contas para em 50", async () => {
    const status = await emLotes(60, () => entrar(novoEmail(), NOVA));
    expect(status.filter((s) => s === 401)).toHaveLength(50);
  });

  it("de muitos IPs para em 100 por conta, sem trancar o aparelho da dona nem o caminho por e-mail", async () => {
    const { email, cookies } = await criarConta();
    const status: number[] = [];
    for (let i = 0; i < 12; i++) {
      ip = novoIp();
      status.push(...(await emLotes(10, () => entrar(email, NOVA))));
    }
    expect(status.filter((s) => s === 401)).toHaveLength(100);
    ip = novoIp();
    expect((await entrar(email)).status).toBe(429);
    // A mesma resposta para um e-mail sem conta, atacado do mesmo jeito, está garantida: o contador é por nome.
    expect((await entrar(email, SENHA, { "__Host-aparelho": cookies["__Host-aparelho"] ?? "" })).status).toBe(204);

    // Em aparelho novo: a redefinição por e-mail devolve o acesso.
    await chamar(acoes.esqueciASenha, { email });
    const [mensagem] = await emails();
    const redefinida = await chamar(acoes.redefinir, { token: mensagem?.token, senha: NOVA });
    expect((await entrar(email, NOVA, cookiesDe(redefinida))).status).toBe(204);
  }, 30_000);

  it("um cookie de aparelho inventado ou de outra conta não escapa do limite", async () => {
    const [ana, bia] = [await criarConta(), await criarConta()];
    for (let i = 0; i < 10; i++) await entrar(ana.email, NOVA, bia.cookies);
    expect((await entrar(ana.email, NOVA, bia.cookies)).status).toBe(429);
    expect((await entrar(ana.email, NOVA, { "__Host-aparelho": "A".repeat(43) })).status).toBe(429);
  });

  it("aparelho conhecido também tem limite", async () => {
    const { email, cookies } = await criarConta();
    const status = await emLotes(15, () => entrar(email, NOVA, cookies));
    expect(status.filter((s) => s === 401)).toHaveLength(10);
  });

  it("entrar certo não gasta tentativa", async () => {
    const { email } = await criarConta();
    for (let i = 0; i < 12; i++) expect((await entrar(email)).status).toBe(204);
  });

  it("encher a caixa de alguém: 3 mensagens, e o cadastro de um estranho não prende o e-mail", async () => {
    const email = novoEmail();
    for (let i = 0; i < 6; i++) {
      ip = novoIp();
      expect((await chamar(acoes.cadastrar, { email, senha: "senha escolhida pelo estranho" })).status).toBe(202);
      await Promise.all(tarefas.splice(0));
    }
    const recebidos = await emails();
    expect(recebidos).toHaveLength(3);
    // A dona do e-mail não sabe a senha do estranho: o link sozinho não ativa a conta dele.
    expect((await chamar(acoes.confirmar, { token: recebidos[0]?.token, senha: SENHA })).status).toBe(401);
    // E consegue a própria conta por "esqueci a senha".
    await chamar(acoes.esqueciASenha, { email });
    const [mensagem] = await emails();
    expect((await chamar(acoes.redefinir, { token: mensagem?.token, senha: SENHA })).status).toBe(204);
    expect((await entrar(email)).status).toBe(204);
    expect((await entrar(email, "senha escolhida pelo estranho")).status).toBe(401);
  });

  it("o mesmo link usado 10 vezes ao mesmo tempo vale uma", async () => {
    const { email } = await criarConta();
    await chamar(acoes.esqueciASenha, { email });
    const [mensagem] = await emails();
    const usos = await Promise.all(
      Array.from({ length: 10 }, (_, i) => {
        ip = novoIp();
        return chamar(acoes.redefinir, { token: mensagem?.token, senha: `${NOVA} ${i}` });
      }),
    );
    expect(usos.map((r) => r.status).sort()).toEqual([204, ...Array<number>(9).fill(400)]);
  });

  it("fixação: a sessão que já estava no navegador não passa a valer", async () => {
    const { email } = await criarConta();
    const plantada = { "__Host-sessao": "F".repeat(43) };
    const depois = cookiesDe(await entrar(email, SENHA, plantada));
    expect(depois["__Host-sessao"]).not.toBe(plantada["__Host-sessao"]);
    expect(await quem(plantada)).toBeUndefined();
    const denovo = cookiesDe(await entrar(email, SENHA, depois));
    expect(await quem(depois)).toBeUndefined();
    expect(await quem(denovo)).toBeDefined();
  });

  it("Host forjado não muda o link do e-mail", async () => {
    const { email } = await criarConta();
    await chamar(acoes.esqueciASenha, { email }, {}, { host: "mau.exemplo.test", "x-forwarded-host": "mau.exemplo.test" });
    const [mensagem] = await emails();
    expect(mensagem?.texto).toContain(`${SITE}/redefinir-senha#token=`);
    expect(mensagem?.texto).not.toContain("mau.exemplo.test");
  });

  it.each(Object.entries(acoes))("%s recusa Origin errada e não faz nada", async (_nome, rota) => {
    const { cookies } = await criarConta();
    const resposta = await chamar(rota, null, cookies, { origin: "https://mau.exemplo.test" });
    expect(resposta.status).toBe(403);
    expect(resposta.cookies.getAll()).toEqual([]);
    expect(await quem(cookies)).toBeDefined();
  });

  it("trocar exige sessão e a senha atual, com limite", async () => {
    const { cookies } = await criarConta();
    expect((await chamar(acoes.trocar, { senhaAtual: SENHA, senhaNova: NOVA })).status).toBe(401);
    const status = [];
    for (let i = 0; i < 11; i++) status.push((await chamar(acoes.trocar, { senhaAtual: NOVA, senhaNova: SENHA }, cookies)).status);
    expect(status).toEqual([...Array<number>(10).fill(403), 429]);
  });
});

describe("cada endereço tem a sua parte do servidor", () => {
  it("60 entradas certas de um IP ao mesmo tempo não impedem as de outros", async () => {
    const [ana, bia] = [await criarConta(), await criarConta()];
    const deAna = Array.from({ length: 60 }, () => entrar(ana.email, SENHA, { "__Host-aparelho": ana.cookies["__Host-aparelho"] ?? "" }));
    await new Promise((ok) => setTimeout(ok, 60));
    const deOutros = Array.from({ length: 5 }, () => {
      ip = novoIp();
      return entrar(bia.email);
    });
    expect((await Promise.all(deOutros)).map((r) => r.status)).toEqual(Array(5).fill(204));
    const status = (await Promise.all(deAna)).map((r) => r.status);
    expect(status).toContain(204);
    expect(status.filter((s) => s === 429 || s === 503).length).toBeGreaterThan(40);
  });

  it("todo cálculo conta no IP, em qualquer rota, com senha certa ou errada", async () => {
    const calculos = async (fn: () => Promise<NextResponse>) => {
      ip = novoIp();
      const { status } = await fn();
      return [status, await contagem(`calculo:ip:${ip}`)];
    };
    const email = novoEmail();
    expect(await calculos(() => chamar(acoes.cadastrar, { email, senha: SENHA }))).toEqual([202, 1]);
    const [cadastro] = await emails();
    expect(await calculos(() => chamar(acoes.confirmar, { token: cadastro?.token, senha: NOVA }))).toEqual([401, 1]);
    expect(await calculos(() => chamar(acoes.confirmar, { token: cadastro?.token, senha: SENHA }))).toEqual([204, 1]);
    expect(await calculos(() => entrar(novoEmail()))).toEqual([401, 1]);
    const entrada = await entrar(email);
    expect(await calculos(() => entrar(email, SENHA, cookiesDe(entrada)))).toEqual([204, 1]);
    const cookies = cookiesDe(await entrar(email));
    // Trocar confere a senha atual e calcula a nova.
    expect(await calculos(() => chamar(acoes.trocar, { senhaAtual: SENHA, senhaNova: NOVA }, cookies))).toEqual([204, 2]);
    await emails();
    await chamar(acoes.esqueciASenha, { email });
    const [nova] = await emails();
    expect(await calculos(() => chamar(acoes.redefinir, { token: nova?.token, senha: SENHA }))).toEqual([204, 1]);
  });

  it("com o limite de cálculos cheio, só quem tem aparelho conhecido segue, até o dobro", async () => {
    const { email, cookies } = await criarConta();
    await gastar(`calculo:ip:${ip}`, 300);
    expect((await entrar(email)).status).toBe(429);
    expect((await chamar(acoes.cadastrar, { email: novoEmail(), senha: SENHA })).status).toBe(429);
    const conhecido = await entrar(email, SENHA, cookies);
    expect(conhecido.status).toBe(204);
    await gastar(`calculo:ip:${ip}`, 600);
    expect((await entrar(email, SENHA, cookiesDe(conhecido))).status).toBe(429);
    // A recusa não gastou o limite de senhas erradas do IP.
    expect(await contagem(`entrar:ip:${ip}`)).toBe(0);
    ip = novoIp();
    expect((await entrar(email)).status).toBe(204);
  });

  it("um /48 inteiro não enche o limite da conta de ninguém", async () => {
    const { email } = await criarConta();
    const bloco = novoGrupo();
    const status: number[] = [];
    for (let rede = 0; rede < 10; rede++) {
      ip = `2001:db8:${bloco}:${rede}::1`;
      status.push(...(await emLotes(10, () => entrar(email, NOVA))));
    }
    expect(status.filter((s) => s === 401)).toHaveLength(30);
    ip = novoIp();
    expect((await entrar(email)).status).toBe(204);
  });

  it("recusa não gasta o limite que outras pessoas do mesmo IP usam", async () => {
    const { email } = await criarConta();
    const alvo = novoEmail();
    const status = await emLotes(60, () => entrar(alvo, NOVA));
    expect(status.filter((s) => s === 401)).toHaveLength(10);
    expect(await contagem(`entrar:ip:${ip}`)).toBe(10);
    expect((await entrar(email)).status).toBe(204);
  });
});

describe("as tabelas não crescem com o que o pedido inventa", () => {
  it("token inventado gasta o limite do IP e não cria contador", async () => {
    const antes = await linhasDeContadores();
    const status = await emLotes(60, () => chamar(acoes.confirmar, { token: randomBytes(32).toString("base64url"), senha: NOVA }));
    expect(status.filter((s) => s === 400)).toHaveLength(50);
    expect(status.filter((s) => s === 429)).toHaveLength(10);
    expect(await linhasDeContadores()).toBe(antes + 1);
  });

  it("IP ou /48 bloqueado não cria contador com e-mail inventado", async () => {
    const bloco = novoGrupo();
    await gastar(`entrar:ip:${ip}`, 50);
    await gastar(`entrar:rede:2001:db8:${bloco}::/48`, 150);
    const antes = await linhasDeContadores();
    for (let i = 0; i < 5; i++) expect((await entrar(novoEmail())).status).toBe(429);
    for (let i = 0; i < 5; i++) {
      ip = `2001:db8:${bloco}:${i}::1`;
      expect((await entrar(novoEmail())).status).toBe(429);
    }
    expect(await linhasDeContadores()).toBe(antes);
  });

  it("entrar muitas vezes deixa as 10 sessões e os 10 aparelhos mais novos", async () => {
    const { email, cookies } = await criarConta();
    const entradas: Cookies[] = [];
    for (let i = 0; i < 12; i++) entradas.push(cookiesDe(await entrar(email)));
    for (const tabela of ["sessoes", "aparelhos"]) {
      expect((await admin.query(`select 1 from edital.${tabela} t join edital.contas c on c.id = t.usuario_id where c.email = $1`, [email])).rowCount, tabela).toBe(10);
    }
    expect(await quem(cookies)).toBeUndefined();
    expect(await quem(entradas[1] ?? {})).toBeUndefined();
    expect(await quem(entradas[2] ?? {})).toMatchObject({ email });
    expect(await quem(entradas[11] ?? {})).toMatchObject({ email });
  });
});

describe("quem é dono do e-mail sempre tem um caminho", () => {
  const ESTRANHO = "senha escolhida pelo estranho";
  const cadastrarComoEstranho = (email: string) => chamar(acoes.cadastrar, { email, senha: ESTRANHO });
  const esquecer = (email: string) => chamar(acoes.esqueciASenha, { email });

  it.each<[string, ((email: string) => Promise<NextResponse>)[]]>([
    ["esqueci e depois cadastrar", [esquecer, cadastrarComoEstranho]],
    ["cadastrar e depois esqueci", [cadastrarComoEstranho, esquecer]],
  ])("um estranho pede 3 vezes cada, %s", async (_ordem, passos) => {
    const email = novoEmail();
    const recebidos: Awaited<ReturnType<typeof emails>> = [];
    for (const passo of passos) {
      for (let i = 0; i < 3; i++) {
        expect((await passo(email)).status).toBe(202);
        recebidos.push(...(await emails()));
      }
    }
    ip = novoIp();
    await chamar(acoes.cadastrar, { email, senha: SENHA });
    await esquecer(email);
    recebidos.push(...(await emails()));
    // A caixa não enche: 3 de cadastro e no máximo 3 de senha nova.
    expect(recebidos.length).toBeLessThanOrEqual(6);
    const link = recebidos.filter((m) => m.texto.includes("/redefinir-senha#")).at(-1);
    expect((await chamar(acoes.redefinir, { token: link?.token, senha: SENHA })).status).toBe(204);
    expect((await entrar(email)).status).toBe(204);
    expect((await entrar(email, ESTRANHO)).status).toBe(401);
  });

  it("esqueci a senha sem conta não conta no limite do e-mail", async () => {
    const email = novoEmail();
    for (let i = 0; i < 4; i++) await esquecer(email);
    expect(await emails()).toEqual([]);
    expect(await contagem(`esqueci:email:${email}`)).toBe(0);
  });
});

describe("dados da pessoa logada", () => {
  it("comContaLogada só mostra as linhas da própria conta", async () => {
    const [ana, bia] = [await criarConta(), await criarConta()];
    const [idAna, idBia] = [(await quem(ana.cookies))?.id, (await quem(bia.cookies))?.id];
    await admin.query("insert into edital.editais (usuario_id) values ($1), ($2)", [idAna, idBia]);
    try {
      navegador.cookies = ana.cookies;
      const linhas = await comContaLogada((tx) => tx.select().from(editais));
      expect(linhas.map((l) => l.usuarioId)).toEqual([idAna]);
    } finally {
      await admin.query("delete from edital.editais where usuario_id in ($1, $2)", [idAna, idBia]);
    }
  });

  it("sem sessão, com sessão vencida ou com conta excluída, nada roda", async () => {
    const { email, cookies } = await criarConta();
    const fn = vi.fn();
    navegador.cookies = {};
    await expect(comContaLogada(fn)).rejects.toThrow("sem_sessao");
    navegador.cookies = cookies;
    await admin.query("update edital.sessoes set expira_em = now() where usuario_id = (select id from edital.contas where email = $1)", [email]);
    await expect(comContaLogada(fn)).rejects.toThrow("sem_sessao");
    navegador.cookies = cookiesDe(await entrar(email));
    await admin.query("delete from edital.contas where email = $1", [email]);
    await expect(comContaLogada(fn)).rejects.toThrow("sem_sessao");
    expect(fn).not.toHaveBeenCalled();
  });
});

it("produção sem envio: cadastro e esqueci respondem 503 e não gravam nada; entrar continua", async () => {
  const { email } = await criarConta();
  const novo = novoEmail();
  vi.stubEnv("SEM_ENVIO", "1");
  for (const [rota, dados] of [[acoes.cadastrar, { email: novo, senha: SENHA }], [acoes.esqueciASenha, { email }]] as const) {
    const resposta = await chamar(rota, dados);
    expect([resposta.status, await resposta.json()]).toEqual([503, { erro: "envio_indisponivel" }]);
  }
  expect((await admin.query("select 1 from edital.links_de_conta where email = any($1)", [[novo, email]])).rowCount).toBe(0);
  expect((await entrar(email)).status).toBe(204);
  vi.stubEnv("SEM_ENVIO", "");
});

it("nada do que passou pelos testes acima foi para o log", () => {
  expect(JSON.stringify(console_.saida)).not.toMatch(new RegExp(`${DOMINIO}|${SENHA}|${NOVA}|token=`));
});
