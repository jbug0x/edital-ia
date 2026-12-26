import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, request, test, type Browser, type Page } from "@playwright/test";
import { APP } from "../ambiente.ts";

/*
 * As telas do fluxo, com os dados de exemplo. Eles só ligam no `next dev`, então este arquivo sobe o seu.
 * O Next aceita um `next dev` por pasta: feche o `npm run dev` antes. Por isso também tudo roda num só processo, uma vez, nas duas larguras.
 */
test.describe.configure({ mode: "default" });
test.skip(({ isMobile }) => isMobile, "o arquivo já cobre celular e computador no projeto desktop");

const porta = Number(new URL(APP).port);
const APP_DEV = `http://127.0.0.1:${porta + 4}`;
const APP_FORCADO = `http://127.0.0.1:${porta + 5}`;
const ROTAS = ["enviar", "lendo", "cargo", "conferir", "horas", "quanto-ja-sabe", "plano-pronto", "nao-cabe", "hoje", "plano", "edital"].map((r) => `/${r}`);
const APARELHOS = { celular: devices["Pixel 7"], computador: devices["Desktop Chrome"] };

let servidor: ChildProcess | undefined;
async function subir(comando: string[], pasta: string, url: string, env: NodeJS.ProcessEnv) {
  const novo = spawn(process.execPath, comando, {
    cwd: fileURLToPath(new URL(pasta, import.meta.url)),
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", PORT: new URL(url).port, HOSTNAME: "127.0.0.1", ...env },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true, // para encerrar também os filhos do Next
  });
  servidor = novo;
  let saida = "";
  for (const canal of [novo.stdout, novo.stderr]) canal.on("data", (parte) => (saida += parte));
  const limite = Date.now() + 60_000;
  // Se sair antes de responder, a saída diz o motivo. O mais comum: um `npm run dev` já aberto.
  while (!(await fetch(url).then((r) => r.ok, () => false))) {
    if (novo.exitCode !== null || Date.now() > limite) throw new Error(`O servidor de ${url} não subiu:\n${saida.slice(-2_000)}`);
    await new Promise((pronto) => setTimeout(pronto, 300));
  }
}
async function descer() {
  const atual = servidor;
  servidor = undefined;
  if (!atual?.pid || atual.exitCode !== null) return;
  const saiu = new Promise((pronto) => atual.once("exit", pronto));
  if (process.platform === "win32") spawn("taskkill", ["/pid", String(atual.pid), "/t", "/f"]);
  else process.kill(-atual.pid, "SIGTERM");
  await saiu;
}
const subirDev = (exemplo: string | undefined) =>
  subir([fileURLToPath(new URL("../../node_modules/next/dist/bin/next", import.meta.url)), "dev", "-H", "127.0.0.1", "-p", String(porta + 4)], "../../apps/app", APP_DEV, {
    NODE_ENV: "development",
    DADOS_DE_EXEMPLO: exemplo,
  });
test.afterAll(descer);

async function esperar404(base: string) {
  const pedidos = await request.newContext({ baseURL: base });
  for (const rota of ROTAS) {
    const resposta = await pedidos.get(`${rota}?exemplo=comum`);
    expect(resposta.status(), rota).toBe(404);
    expect(await resposta.text(), rota).not.toMatch(/Exempl[óo]polis|Banca Exemplo/);
  }
  const inicio = await (await pedidos.get("/")).text();
  expect(inicio).toContain("em construção");
  expect(inicio).not.toMatch(/Enviar meu edital|dados fictícios/);
  await pedidos.dispose();
}

async function semViolacao(page: Page, onde: string) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => ({ regra: v.id, onde: v.nodes.map((n) => n.target.join(" ")) })), `${onde}, ${colorScheme}`).toEqual([]);
  }
}
/** Confere a tela em que o fluxo chegou: foco no título, sem rolagem de lado e sem violação. */
async function conferirTela(page: Page, rota: string, titulo: RegExp) {
  await expect(page).toHaveURL(new RegExp(`${rota}(\\?.*)?$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(titulo);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page.getByRole("region", { name: "Dados de exemplo" })).toBeVisible();
  await semViolacao(page, rota);
}
const naoRola = async (page: Page, onde: string) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), onde).toBeLessThanOrEqual(0);

async function abrir(browser: Browser, aparelho: (typeof APARELHOS)[keyof typeof APARELHOS]) {
  const contexto = await browser.newContext({ ...aparelho, baseURL: APP_DEV, locale: "pt-BR", reducedMotion: "reduce" });
  const page = await contexto.newPage();
  page.setDefaultTimeout(15_000);
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && erros.push(m.text()));
  return { page, erros, contexto };
}

test("sem a variável, as rotas do fluxo não existem na produção", () => esperar404(APP));

test("em produção, a variável não liga o exemplo", async () => {
  await subir(["--import", "tsx", "servidor.ts"], "..", APP_FORCADO, { DADOS_DE_EXEMPLO: "1" });
  await esperar404(APP_FORCADO);
  await descer();
});

test("no desenvolvimento sem a variável, as rotas também não existem", async () => {
  test.setTimeout(120_000);
  await subirDev(undefined);
  await esperar404(APP_DEV);
  await descer();
});

test.describe("com os dados de exemplo", () => {
  test.beforeAll(async ({ isMobile }) => {
    if (isMobile) return; // o skip do arquivo não segura este gancho
    test.setTimeout(180_000);
    await subirDev("1");
    // Compila as rotas antes, para o tempo de cada teste não depender disso.
    for (const rota of ROTAS) await fetch(APP_DEV + rota);
  });
  test.afterAll(descer);

  for (const [nome, aparelho] of Object.entries(APARELHOS)) {
    test(`do envio até Hoje no ${nome}`, async ({ browser }) => {
      test.setTimeout(180_000);
      const { page, erros, contexto } = await abrir(browser, aparelho);
      const enviados: string[] = [];
      page.on("request", (r) => r.method() !== "GET" && enviados.push(`${r.method()} ${r.url()}`));
      const main = page.getByRole("main");

      await page.goto("/");
      await semViolacao(page, "início");
      await main.getByRole("link", { name: "Enviar meu edital" }).click();

      await conferirTela(page, "/enviar", /Envie o edital/);
      const arquivo = main.locator("input[type=file]");
      await arquivo.setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from("x") });
      await expect(main.getByRole("alert")).toContainText("não é um PDF");
      await arquivo.setInputFiles({ name: "edital.pdf", mimeType: "application/pdf", buffer: Buffer.from("isto nem é um PDF") });

      await conferirTela(page, "/lendo", /Lendo seu edital/);
      await main.getByRole("button", { name: /Pular a espera/ }).click();
      await main.getByRole("link", { name: "Escolher meu cargo" }).click();

      await conferirTela(page, "/cargo", /Para qual cargo/);
      await main.getByRole("button", { name: "Usar este cargo" }).click();
      await expect(main.getByRole("alert")).toContainText("Escolha um cargo");
      await main.getByLabel("Buscar cargo").fill("tecnico");
      await expect(main.getByRole("radio")).toHaveCount(1);
      await main.getByLabel("Buscar cargo").fill("assistente adm");
      await main.getByRole("radio").check();
      await main.getByRole("button", { name: "Usar este cargo" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Buscando as matérias/);
      await main.getByRole("button", { name: /Pular a espera/ }).click();

      await conferirTela(page, "/conferir", /Confira o que lemos/);
      await main.getByRole("button", { name: "Continuar" }).click();
      await expect(main.getByRole("alert")).toContainText("Faltam 2 respostas");
      await expect(main.getByRole("alert")).toBeFocused();
      await main.getByRole("button", { name: "Ver a página 7 inteira" }).click();
      await expect(page.getByRole("dialog")).toContainText("aparelhos eletrônicos");
      await semViolacao(page, "página do edital aberta");
      await page.keyboard.press("Escape");
      await main.getByRole("button", { name: "Sim, é esta" }).click();
      await expect(main.getByRole("heading", { name: "Qual é o peso de Informática?" })).toBeFocused();
      await main.getByRole("button", { name: "O edital não diz o peso" }).click();
      await expect(main.getByText("O edital não informa o peso de Informática")).toBeVisible();
      await main.getByRole("button", { name: /^Matemática/ }).click();
      await main.getByLabel("Questões").fill("doze");
      await main.getByRole("button", { name: "Salvar" }).click();
      await expect(main.getByLabel("Questões")).toBeFocused();
      await semViolacao(page, "matéria aberta com erro");
      await main.getByLabel("Questões").fill("12");
      await main.getByRole("button", { name: "Salvar" }).click();
      await expect(main.getByRole("button", { name: /^Matemática.*12 questões.*Corrigido por você/ })).toBeFocused();
      await main.getByRole("button", { name: "Está tudo certo" }).click();

      await conferirTela(page, "/horas", /Quanto tempo você tem/);
      await main.getByRole("button", { name: "Continuar" }).click();
      await expect(main.getByRole("alert")).toContainText("pelo menos um dia");
      for (let i = 0; i < 3; i++) await main.getByRole("button", { name: "Pôr 30 minutos em Segunda" }).click();
      await main.getByRole("button", { name: "Repetir segunda até sexta" }).click();
      await expect(main.getByText("7h30")).toBeVisible();
      await main.getByRole("button", { name: "Continuar" }).click();

      await conferirTela(page, "/quanto-ja-sabe", /Quanto você já sabe/);
      await expect(main.getByRole("radio", { checked: true })).toHaveCount(0);
      await main.getByRole("group", { name: "Matemática" }).getByLabel("Sei bem").check();
      await main.getByRole("button", { name: "Montar meu plano" }).click();

      await conferirTela(page, "/plano-pronto", /Cabe tudo até 25\/04/);
      await expect(main.getByText("12 questões, peso 1. Sei bem")).toBeVisible();
      await main.getByRole("link", { name: "Começar por hoje" }).click();

      await conferirTela(page, "/hoje", /Terça, 12 de janeiro/);
      const agora = page.locator("#agora");
      await expect(agora).toHaveText("Princípios da administração pública");
      await main.getByRole("button", { name: /Fazer agora.*Direitos e deveres individuais/ }).click();
      await expect(agora).toHaveText("Direitos e deveres individuais");
      // Toque duplo não marca duas.
      await main.getByRole("button", { name: "Marcar como feita" }).dblclick();
      await expect(agora).toHaveText("Princípios da administração pública");
      await expect(agora).toBeFocused();
      await expect(page.locator("#aviso-vivo")).toHaveText(/Direitos e deveres individuais, feita/);
      await expect(main.getByRole("heading", { name: "Feitas, 1 de 3" })).toBeVisible();

      await page.reload();
      await expect(main.getByRole("heading", { name: "Feitas, 1 de 3" })).toBeVisible();
      await main.getByRole("button", { name: /Desfazer.*Direitos e deveres individuais/ }).click();
      await expect(agora).toHaveText("Direitos e deveres individuais");
      for (const falta of [2, 1, 0]) {
        await main.getByRole("button", { name: "Marcar como feita" }).click();
        await expect(main.getByRole("button", { name: /^Fazer agora/ })).toHaveCount(Math.max(0, falta - 1));
      }
      await expect(agora).toHaveText("Por hoje é só");
      await semViolacao(page, "dia terminado");

      const abas = page.getByRole("navigation", { name: "Principal" });
      await abas.getByRole("link", { name: "Plano" }).click();
      await conferirTela(page, "/plano", /Semana 1 de 15/);
      await expect(main.getByRole("cell", { name: "50 minutos, feita" })).toBeVisible();
      await main.getByRole("button", { name: /quinta/ }).click();
      await expect(main.getByRole("heading", { name: "Quinta, 14/01" })).toBeVisible();
      await expect(main.getByText("Revisão. Você estudou ontem")).toBeVisible();
      await semViolacao(page, "outro dia no mapa");
      await abas.getByRole("link", { name: "Edital" }).click();
      await conferirTela(page, "/edital", /Prefeitura de Exemplópolis/);
      await expect(main.getByText("não encontrado no edital")).toBeVisible();

      expect(erros).toEqual([]);
      expect(enviados.filter((e) => !e.includes("__nextjs")), "nada sai do navegador").toEqual([]);
      await contexto.close();
    });
  }

  test("a data da pessoa é conferida e segue marcada como estimativa", async ({ browser }) => {
    const { page, contexto } = await abrir(browser, APARELHOS.celular);
    const main = page.getByRole("main");
    await page.goto("/conferir?exemplo=sem-data");
    const digitar = async (dia: string, mes: string, ano: string) => {
      await main.getByLabel("Dia").fill(dia);
      await main.getByLabel("Mês").fill(mes);
      await main.getByLabel("Ano", { exact: true }).fill(ano);
      await main.getByRole("button", { name: "Usar esta data" }).click();
    };
    await digitar("31", "2", "2027");
    await expect(main.getByText("Essa data não existe.")).toBeVisible();
    await expect(main.getByLabel("Dia")).toBeFocused();
    await expect(main.getByLabel("Dia")).toHaveValue("31");
    await digitar("30", "5", "2027");
    await expect(main.getByText("30/05/2027")).toBeVisible();
    await expect(main.getByText("estimativa sua")).toBeVisible();
    await contexto.close();
  });

  test("quando não salva, a tarefa continua aberta e dá para tentar de novo", async ({ browser }) => {
    const { page, contexto } = await abrir(browser, APARELHOS.celular);
    const main = page.getByRole("main");
    await page.goto("/hoje?exemplo=falha-ao-salvar");
    await main.getByRole("button", { name: "Marcar como feita" }).click();
    await expect(main.getByRole("alert")).toContainText("Não deu para salvar");
    await semViolacao(page, "falha ao salvar");
    await main.getByRole("button", { name: "Tentar de novo" }).click();
    await expect(main.getByRole("heading", { name: "Feitas, 1 de 3" })).toBeVisible();
    await expect(main.getByRole("alert")).toHaveCount(0);
    await contexto.close();
  });

  test("só com o teclado dá para escolher um dia, marcar e desfazer", async ({ browser }) => {
    const { page, contexto } = await abrir(browser, APARELHOS.computador);
    await page.goto("/plano?exemplo=comum");
    const irAte = async (nome: RegExp) => {
      const alvo = page.getByRole("main").getByRole("button", { name: nome }).first();
      await expect(alvo).toBeVisible();
      for (let i = 0; i < 40 && !(await alvo.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
      await expect(alvo).toBeFocused();
      await expect(alvo).toBeInViewport({ ratio: 1 });
    };
    await irAte(/sábado/);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Sábado, 16/01" })).toBeVisible();
    await page.goto("/hoje?exemplo=comum");
    await irAte(/Marcar como feita/);
    await page.keyboard.press("Space");
    await expect(page.getByRole("heading", { name: "Feitas, 1 de 3" })).toBeVisible();
    await irAte(/^Desfazer/);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: /^Feitas/ })).toHaveCount(0);
    await contexto.close();
  });

  const ESTADOS: Record<string, string[]> = {
    "/enviar": ["enviando", "com-senha"],
    "/lendo": ["escaneado", "fila", "lido", "lendo-cargo"],
    "/conferir": ["a-responder", "sem-data", "sem-pesos", "sem-imagens", "comum"],
    "/horas": ["comum"],
    "/nao-cabe": ["nao-cabe", "deixou-de-caber"],
    "/plano-pronto": ["comum"],
    "/hoje": ["comum", "revisao", "depois-do-atraso", "data-estimada", "assunto-longo", "folga", "dia-da-prova", "sem-plano", "carregando", "nao-abriu"],
    "/plano": ["comum", "depois-do-atraso", "data-estimada", "revisao-geral", "14-materias", "sem-plano", "carregando", "nao-abriu"],
    "/edital": ["comum", "data-estimada"],
  };
  for (const [rota, estados] of Object.entries(ESTADOS)) {
    test(`estados de ${rota}: sem violação, sem rolar de lado e sem style no HTML`, async ({ browser }) => {
      test.setTimeout(180_000);
      const { page, erros, contexto } = await abrir(browser, APARELHOS.computador);
      for (const estado of estados) {
        const onde = `${rota}?exemplo=${estado}`;
        const resposta = await page.goto(onde);
        // A CSP de produção barra style no HTML, e a do desenvolvimento não acusa.
        expect((await resposta?.text()) ?? "", onde).not.toMatch(/<(main|header|section|table|div|p|progress)[^>]* style="/);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page.getByRole("link", { name: "Voltar às minhas respostas" }), "o estado foi aplicado").toBeVisible();
        for (const width of [320, 768, 1280]) {
          await page.setViewportSize({ width, height: 800 });
          await naoRola(page, `${onde} em ${width}`);
        }
        await semViolacao(page, onde);
        await page.setViewportSize({ width: 390, height: 800 });
        await semViolacao(page, `${onde} no celular`);
      }
      expect(erros).toEqual([]);
      await contexto.close();
    });
  }
});
