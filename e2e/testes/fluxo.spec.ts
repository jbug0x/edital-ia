import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { devices, expect, request, test, type Browser, type Page } from "@playwright/test";
import { APP, APP_SEM_BANCO } from "../ambiente.ts";
import { lerLink, novoEmail, SENHA } from "../contas.ts";

/*
 * As telas do fluxo, com os dados de exemplo. Eles só ligam no `next dev`, então este arquivo sobe o seu.
 * O Next aceita um `next dev` por pasta: feche o `npm run dev` antes. Por isso também tudo roda num só processo, uma vez, nas duas larguras.
 */
test.describe.configure({ mode: "default" });
test.skip(({ isMobile }) => isMobile, "o arquivo já cobre celular e computador no projeto desktop");

const porta = Number(new URL(APP).port);
const APP_DEV = `http://127.0.0.1:${porta + 4}`;
const DEV_COM_CONTAS = `http://localhost:${porta + 4}`;
const APP_FORCADO = `http://127.0.0.1:${porta + 5}`;
const ROTAS = ["enviar", "lendo", "cargo", "conferir", "horas", "quanto-ja-sabe", "plano-pronto", "nao-cabe", "hoje", "plano", "o-que-mudou", "edital"].map((r) => `/${r}`);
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
    URL_DO_SITE: DEV_COM_CONTAS,
    ENVIO_DE_EMAIL: "arquivo",
  });
test.afterAll(descer);

/** Sem o exemplo e sem entrar, as telas mandam entrar. Com as contas desligadas, elas não existem. */
async function semExemplo(base: string, contasLigadas = true) {
  const pedidos = await request.newContext({ baseURL: base });
  for (const rota of ROTAS) {
    const resposta = await pedidos.get(`${rota}?exemplo=comum`, { maxRedirects: 0 });
    expect(resposta.status(), rota).toBe(contasLigadas ? 307 : 404);
    // Só a leitura do PDF não tem volta: na conta, ela ainda não existe.
    if (contasLigadas) expect(resposta.headers()["location"], rota).toBe(`/entrar?volta=${rota === "/lendo" ? "/hoje" : rota}`);
    expect(await resposta.text(), rota).not.toMatch(/Exempl[óo]polis|Banca Exemplo/);
  }
  const inicio = await (await pedidos.get("/")).text();
  expect(inicio).toContain("em construção");
  expect(inicio).not.toMatch(/Enviar meu edital|dados fictícios/);
  expect(inicio.includes("você cria uma conta e digita os dados do edital")).toBe(contasLigadas);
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
async function conferirTela(page: Page, rota: string, titulo: RegExp, recarregou = false) {
  await expect(page).toHaveURL(new RegExp(`${rota}(\\?.*)?$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(titulo);
  // Página carregada inteira começa do topo, pelo atalho "Pular para o conteúdo".
  if (!recarregou) await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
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

test("na produção, sem entrar, nada de exemplo", () => semExemplo(APP));
test("com as contas desligadas, as rotas do fluxo não existem", () => semExemplo(APP_SEM_BANCO, false));

test("em produção, a variável não liga o exemplo", async () => {
  await subir(["--import", "tsx", "servidor.ts"], "..", APP_FORCADO, { DADOS_DE_EXEMPLO: "1" });
  await semExemplo(APP_FORCADO);
  await descer();
});

test("no desenvolvimento sem a variável, também nada de exemplo", async () => {
  test.setTimeout(120_000);
  await subirDev(undefined);
  await semExemplo(APP_DEV);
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
      // O mesmo convite aparece no começo e no fim da página.
      await main.getByRole("link", { name: "Enviar meu edital" }).first().click();

      await conferirTela(page, "/enviar", /Envie o edital/, true);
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
      await expect(agora).toHaveText("Interpretação de texto");
      await main.getByRole("button", { name: /Fazer agora.*Princípios da administração pública/ }).click();
      await expect(agora).toHaveText("Princípios da administração pública");
      // Toque duplo não marca duas.
      await main.getByRole("button", { name: "Marcar como feita" }).dblclick();
      await expect(agora).toHaveText("Interpretação de texto");
      await expect(agora).toBeFocused();
      await expect(page.locator("#aviso-vivo")).toHaveText(/Princípios da administração pública, feita/);
      await expect(main.getByRole("heading", { name: "Feitas, 1 de 2" })).toBeVisible();

      await page.reload();
      await expect(main.getByRole("heading", { name: "Feitas, 1 de 2" })).toBeVisible();
      await main.getByRole("button", { name: /Desfazer.*Princípios da administração pública/ }).click();
      await expect(agora).toHaveText("Princípios da administração pública");
      for (const falta of [1, 0]) {
        await main.getByRole("button", { name: "Marcar como feita" }).click();
        await expect(main.getByRole("button", { name: /^Fazer agora/ })).toHaveCount(Math.max(0, falta - 1));
      }
      await expect(agora).toHaveText("Por hoje é só");
      await semViolacao(page, "dia terminado");

      const abas = page.getByRole("navigation", { name: "Principal" });
      await abas.getByRole("link", { name: "Plano" }).click();
      await conferirTela(page, "/plano", /Semana 1 de 15/);
      // Na prateleira, cada tarefa é um item com assunto, tempo, matéria e se já foi feita, mesmo quando o desenho não tem letra.
      await expect(main.getByRole("listitem").filter({ hasText: /^Interpretação de texto, 1h, Língua Portuguesa, feita$/ })).toBeVisible();
      await main.getByRole("button", { name: /quinta/ }).click();
      await expect(main.getByRole("heading", { name: "Quinta, 14/01" })).toBeVisible();
      await semViolacao(page, "outro dia da semana");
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
    await expect(main.getByRole("heading", { name: "Feitas, 1 de 2" })).toBeVisible();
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
    await expect(page.getByRole("heading", { name: "Feitas, 1 de 2" })).toBeVisible();
    await irAte(/^Desfazer/);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: /^Feitas/ })).toHaveCount(0);
    await contexto.close();
  });

  const botao = (page: Page, name: string | RegExp) => page.getByRole("main").getByRole("button", { name });
  const elo = (page: Page, name: string) => page.getByRole("main").getByRole("link", { name });
  /** Os controles do exemplo ficam fechados na faixa. */
  async function avancar(page: Page, quanto: "um dia" | "uma semana") {
    const alvo = page.getByRole("button", { name: `Avançar ${quanto}` });
    if (!(await alvo.isVisible())) await page.getByText("Nada aqui é real").click();
    await alvo.click();
  }

  test("mudar as horas refaz o plano na hora e mostra o que mudou", async ({ browser }) => {
    const { page, erros, contexto } = await abrir(browser, APARELHOS.celular);
    const main = page.getByRole("main");
    await page.goto("/plano?exemplo=comum");
    await expect(main.getByText("12/01 a 18/01, 13h.")).toBeVisible();
    await expect(elo(page, "Ver o que mudou")).toHaveCount(0);
    await elo(page, "Mudar minhas horas").click();
    for (let i = 0; i < 4; i++) await botao(page, "Tirar 30 minutos de Sábado").click();
    await botao(page, "Refazer o plano").click();
    await expect(main.getByText("12/01 a 18/01, 11h.")).toBeVisible();
    await expect(botao(page, /sáb.*2h/)).toBeVisible();
    await elo(page, "Ver o que mudou").click();
    await conferirTela(page, "/o-que-mudou", /O plano foi refeito/);
    await expect(main.getByText("Tempo até a prova", { exact: true })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Fez alguma e não marcou?" })).toHaveCount(0);
    // Voltar ao que era desfaz a mudança.
    await elo(page, "Mudar minhas horas").click();
    for (let i = 0; i < 4; i++) await botao(page, "Pôr 30 minutos em Sábado").click();
    await botao(page, "Refazer o plano").click();
    await expect(main.getByText("12/01 a 18/01, 13h.")).toBeVisible();
    await expect(elo(page, "Ver o que mudou")).toHaveCount(0);
    // O nível também refaz.
    await elo(page, "Mudar o que já sei").click();
    await main.getByRole("group", { name: "Administração Pública" }).getByLabel("Sei bem").check();
    await botao(page, "Refazer o plano").click();
    await expect(elo(page, "Ver o que mudou")).toBeVisible();
    expect(erros).toEqual([]);
    await contexto.close();
  });

  test("um dia sem marcar vira aviso sem culpa, e dá para marcar depois", async ({ browser }) => {
    const { page, erros, contexto } = await abrir(browser, APARELHOS.celular);
    const main = page.getByRole("main");
    await page.goto("/hoje?exemplo=comum");
    await avancar(page, "um dia");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quarta, 13 de janeiro");
    await expect(main.getByText("Terça ficou aberta, e o plano já foi refeito. A prova continua em 25/04.")).toBeVisible();
    await expect(main).not.toContainText(/atrasad|pendênc|perdeu|pendente/i);
    await expect(page.locator("#agora")).toHaveText("Princípios da administração pública");
    await elo(page, "Ver o que mudou").click();
    await conferirTela(page, "/o-que-mudou", /O plano foi refeito/);
    await expect(main).not.toContainText(/atrasad|pendênc|perdeu|pendente/i);
    await botao(page, "Marcar as que fiz").click();
    await expect(main.getByRole("alert")).toHaveText("Toque nas que você fez.");
    for (const caixa of await main.getByRole("checkbox").all()) await caixa.check();
    await botao(page, "Marcar as que fiz").click();
    await expect(page).toHaveURL(/hoje$/);
    await expect(page.locator("#aviso-vivo")).toHaveText("2 marcadas como feitas. O plano foi ajustado.");
    await expect(elo(page, "Ver o que mudou")).toHaveCount(0);
    await expect(page.locator("#agora")).toHaveText("Interpretação de texto");
    // Quem marca o dia inteiro não recebe aviso no dia seguinte.
    while (await botao(page, "Marcar como feita").count()) {
      const antes = await page.locator("#agora").textContent();
      await botao(page, "Marcar como feita").click();
      await expect(page.locator("#agora")).not.toHaveText(antes ?? "");
    }
    await avancar(page, "um dia");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quinta, 14 de janeiro");
    await expect(elo(page, "Ver o que mudou")).toHaveCount(0);
    await avancar(page, "uma semana");
    await expect(main.getByText(/^6 dias ficaram abertos/)).toBeVisible();
    for (let i = 0; i < 14; i++) await avancar(page, "uma semana");
    await expect(page.locator("#agora")).toHaveText("A prova já passou");
    expect(erros).toEqual([]);
    await contexto.close();
  });

  test("vários dias sem marcar: o caminho para hoje vem antes, e a lista fica fechada", async ({ browser }) => {
    const { page, erros, contexto } = await abrir(browser, APARELHOS.celular);
    const main = page.getByRole("main");
    await page.goto("/o-que-mudou?exemplo=semana-parada");
    await expect(elo(page, "Ir para hoje")).toBeInViewport({ ratio: 1 });
    await expect(main.getByRole("checkbox")).toHaveCount(0);
    await expect(main).not.toContainText(/\d+ (assuntos?|tarefas?)/);
    await main.getByText("Ver as tarefas dos dias abertos").click();
    await main.getByRole("checkbox").first().check();
    await botao(page, "Marcar as que fiz").click();
    await expect(page).toHaveURL(/hoje$/);
    await expect(page.locator("#aviso-vivo")).toHaveText("1 marcada como feita. O plano foi ajustado.");
    expect(erros).toEqual([]);
    await contexto.close();
  });

  test("nada promete semana grátis enquanto não há assinatura", async ({ browser }) => {
    const { page, contexto } = await abrir(browser, APARELHOS.celular);
    for (const rota of ["/", "/hoje?exemplo=sem-plano", "/plano?exemplo=sem-plano"]) {
      await page.goto(rota);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("main")).not.toContainText(/gr[áa]tis|primeira semana/i);
    }
    await contexto.close();
  });

  test("no desenvolvimento, a tela diz onde está o e-mail, e o link abre", async ({ browser }) => {
    const { page, erros, contexto } = await abrir(browser, APARELHOS.celular);
    const email = novoEmail();
    await page.goto(`${DEV_COM_CONTAS}/cadastrar`);
    await page.getByLabel("E-mail").fill(email);
    await page.getByRole("textbox", { name: "Senha", exact: true }).fill(SENHA);
    await botao(page, "Criar conta").click();
    await expect(page.getByText(/A mensagem está na pasta apps\/app\/emails-locais/)).toBeVisible();
    await semViolacao(page, "aviso do desenvolvimento");
    await page.goto(await lerLink(email));
    await page.getByRole("textbox", { name: "Senha do cadastro" }).fill(SENHA);
    await botao(page, "Confirmar e entrar").click();
    // Quem entrou usa a conta, mesmo com o exemplo ligado.
    await expect(page).toHaveURL(`${DEV_COM_CONTAS}/hoje`);
    await expect(elo(page, "Digitar os dados do edital")).toBeVisible();
    await expect(page.getByRole("region", { name: "Dados de exemplo" })).toHaveCount(0);
    expect(erros).toEqual([]);
    await contexto.close();
  });

  test("não cabe: as horas sugeridas resolvem, ou a pessoa fica com o mais importante", async ({ browser }) => {
    const { page, erros, contexto } = await abrir(browser, APARELHOS.celular);
    const main = page.getByRole("main");
    await page.goto("/nao-cabe?exemplo=nao-cabe");
    await expect(main.getByText("Com 4h por semana, faltam 16h30.")).toBeVisible();
    await botao(page, "Seguir com o mais importante").click();
    await expect(page).toHaveURL(/hoje$/);
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Plano" }).click();
    await expect(main.getByText("Você ficou com o mais importante: 60 dos 83 assuntos.")).toBeVisible();
    await expect(main.getByText("Não cabe tudo até 25/04.")).toHaveCount(0);
    await elo(page, "Ver o que ficou para o fim").click();
    await elo(page, "Ver com 1h30 a mais").click();
    await expect(main.getByText("Já somamos 1h30 por semana.")).toBeVisible();
    await expect(main.locator(".fixo")).toContainText("5h30");
    await semViolacao(page, "horas sugeridas");
    await botao(page, "Refazer o plano").click();
    await expect(page).toHaveURL(/plano$/);
    await expect(main.getByText(/Não cabe tudo|mais importante/)).toHaveCount(0);
    await elo(page, "Ver o que mudou").click();
    await expect(main.getByRole("heading", { name: "Voltaram para o plano" })).toBeVisible();
    expect(erros).toEqual([]);
    await contexto.close();
  });

  test("só com o teclado dá para andar pelas semanas sem perder o foco", async ({ browser }) => {
    const { page, contexto } = await abrir(browser, APARELHOS.computador);
    await page.goto("/plano?exemplo=14-materias");
    const [volta, vai] = [botao(page, "Semana anterior"), botao(page, "Próxima semana")];
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(volta).toHaveAttribute("aria-disabled", "true");
    await vai.focus();
    for (let i = 0; i < 16; i++) await page.keyboard.press("Enter");
    await expect(h1).toHaveText("Semana 15 de 15");
    await expect(vai).toBeFocused();
    await expect(vai).toHaveAttribute("aria-disabled", "true");
    await volta.focus();
    for (let i = 0; i < 16; i++) await page.keyboard.press("Enter");
    await expect(h1).toHaveText("Semana 1 de 15");
    await page.locator("#semana-3").focus();
    await page.keyboard.press("Enter");
    await expect(h1).toHaveText("Semana 3 de 15");
    await expect(page.getByRole("region", { name: "Semana 3" })).toBeFocused();
    await semViolacao(page, "outra semana");
    await contexto.close();
  });

  test("com 18 matérias, cada capa é uma, e o nome aparece sempre em texto", async ({ browser }) => {
    const { page, contexto } = await abrir(browser, APARELHOS.computador);
    const main = page.getByRole("main");
    await page.goto("/plano?exemplo=dia-cheio");
    await main.getByText(/^Ver as outras \d+ matérias$/).click();
    const linhas = main.locator(".tempo-materias > li").filter({ hasNotText: "Revisão geral" });
    await expect(linhas).toHaveCount(18);
    const vistas = await linhas.evaluateAll((itens) =>
      itens.map((li) => {
        const { backgroundColor, backgroundImage, backgroundSize, backgroundPosition } = getComputedStyle(li.querySelector("i") as Element);
        return { nome: li.querySelector("strong")?.textContent, capa: [backgroundColor, backgroundImage, backgroundSize, backgroundPosition].join() };
      }),
    );
    expect(new Set(vistas.map((v) => v.capa)).size).toBe(18);
    expect(vistas.every((v) => v.nome)).toBe(true);
    await contexto.close();
  });

  test("nome longo aparece inteiro em Hoje e no dia escolhido, do celular ao computador", async ({ browser }) => {
    const { page, contexto } = await abrir(browser, APARELHOS.computador);
    const cortados = () =>
      page.locator("#agora, #agora *, .depois .titulo, .depois .nota, .do-dia .titulo, .do-dia .nota").evaluateAll((todos) =>
        todos.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible").map((e) => e.textContent),
      );
    for (const estado of ["assunto-longo", "dia-cheio"]) {
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/hoje?exemplo=${estado}`);
        await expect(page.locator("#agora")).toBeVisible();
        expect(await cortados(), `/hoje, ${estado}, ${width}`).toEqual([]);
        if (estado !== "dia-cheio") continue;
        await page.goto(`/plano?exemplo=${estado}`);
        await expect(page.locator("#dia-titulo")).toBeVisible();
        expect(await cortados(), `/plano, ${estado}, ${width}`).toEqual([]);
        // Livros não ficam um por cima do outro.
        const caixas = await page.locator(".do-dia .livro").evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })));
        caixas.slice(1).forEach((c, i) => expect(c.top).toBeGreaterThanOrEqual((caixas[i]?.bottom ?? 0) - 1));
      }
    }
    await contexto.close();
  });

  test("no celular, o plano de 40 semanas continua curto, e dá para ver todas", async ({ browser }) => {
    const { page, contexto } = await abrir(browser, APARELHOS.celular);
    await page.goto("/plano?exemplo=40-semanas");
    await expect(page.locator("#semana-10")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(4_500);
    await botao(page, "Mostrar todas as 40 semanas").click();
    await expect(page.locator("#semana-11")).toBeFocused();
    await expect(page.locator("#semana-40")).toBeVisible();
    await contexto.close();
  });

  const ESTADOS: Record<string, string[]> = {
    "/enviar": ["enviando", "com-senha"],
    "/lendo": ["escaneado", "fila", "lido", "lendo-cargo"],
    "/conferir": ["a-responder", "sem-data", "sem-pesos", "sem-imagens", "comum"],
    "/horas": ["comum"],
    "/quanto-ja-sabe": ["comum"],
    "/nao-cabe": ["nao-cabe", "deixou-de-caber"],
    "/plano-pronto": ["comum"],
    "/o-que-mudou": ["depois-do-atraso", "semana-parada", "deixou-de-caber", "mudou-horas"],
    "/hoje": ["comum", "14-materias", "dia-cheio", "uma-semana", "semana-parada", "depois-da-prova", "revisao-geral", "revisao", "depois-do-atraso", "data-estimada", "assunto-longo", "folga", "dia-da-prova", "sem-plano", "carregando", "nao-abriu"],
    "/plano": ["comum", "dia-cheio", "40-semanas", "uma-semana", "nao-cabe", "dia-da-prova", "depois-do-atraso", "data-estimada", "revisao-geral", "14-materias", "sem-plano", "carregando", "nao-abriu"],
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
        expect((await resposta?.text()) ?? "", onde).not.toMatch(/<(main|header|section|table|div|p|progress|ol|ul|li|i|span|h1|h2|h3|button|a)[^>]* style="/);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expect(page.getByText("Voltar às minhas respostas"), "o estado foi aplicado").toBeAttached();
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
