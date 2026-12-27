import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { APP, APP_COM_CONTAS, APP_SEM_BANCO } from "../ambiente.ts";
import {
  criarConta, lerLink, lerMensagem, novoEmail, OUTRA_SENHA, pedirPelaApi, SENHA, vencerLinks, zerarLimitesDoEndereco,
} from "../contas.ts";

const TELAS_LOGADAS = ["/conta", "/hoje", "/conferir"];
const TELAS_ABERTAS = ["/cadastrar", "/confirmar", "/entrar", "/esqueci-a-senha", "/redefinir-senha"];
// Um de cada vez em cada projeto: o cálculo da senha pesa, e muitos juntos responderiam "ocupado".
test.describe.configure({ mode: "default" });
test.use({ baseURL: APP_COM_CONTAS });

const erros: string[] = [];
test.beforeEach(async ({ page }) => {
  await zerarLimitesDoEndereco();
  erros.length = 0;
  page.on("pageerror", (e) => erros.push(e.message));
  // O Chromium anota toda resposta 4xx de fetch. O resto, inclusive bloqueio da CSP, é defeito.
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && !m.text().includes("Failed to load resource")) erros.push(m.text());
  });
});

const titulo = (page: Page) => page.getByRole("heading", { level: 1 });
const senha = (page: Page, nome = "Senha") => page.getByRole("textbox", { name: nome, exact: true });
const botao = (page: Page, name: string) => page.getByRole("main").getByRole("button", { name, exact: true });
const elo = (page: Page, name: string) => page.getByRole("main").getByRole("link", { name, exact: true });

async function entrar(page: Page, email: string, comSenha = SENHA) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await senha(page).fill(comSenha);
  await botao(page, "Entrar").click();
}
async function semDefeito(page: Page, onde: string) {
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth), `${onde} em 320`).toBeLessThanOrEqual(320);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => ({ regra: v.id, onde: v.nodes.map((n) => n.target.join(" ")) })), `${onde}, ${colorScheme}`).toEqual([]);
  }
}

test("cadastrar, confirmar, sair, entrar e trocar a senha", async ({ page, context }) => {
  const email = novoEmail();
  await page.goto("/");
  await page.getByRole("link", { name: "Já tenho conta" }).click();
  await expect(page).toHaveURL("/entrar");
  await elo(page, "Criar conta").click();
  await expect(page).toHaveURL("/cadastrar");
  await expect(titulo(page)).toBeFocused();

  await botao(page, "Criar conta").click();
  await expect(page.getByLabel("E-mail")).toBeFocused();
  await expect(page.getByLabel("E-mail")).toHaveAccessibleDescription("Informe seu e-mail.");
  await page.getByLabel("E-mail").fill("sem-arroba");
  await senha(page).fill("curta");
  await expect(page.getByText("5 de 15 caracteres")).toBeVisible();
  await botao(page, "Criar conta").click();
  await expect(senha(page)).toBeFocused();
  await expect(senha(page)).toHaveAccessibleDescription(/Use pelo menos 15 caracteres/);
  await senha(page).fill(SENHA);
  await expect(page.getByText(/caracteres, tamanho suficiente/)).toBeVisible();
  await botao(page, "Mostrar senha").click();
  await expect(senha(page)).toHaveAttribute("type", "text");
  await botao(page, "Ocultar senha").click();
  await expect(senha(page)).toHaveAttribute("type", "password");
  await botao(page, "Criar conta").click();
  await expect(page.getByLabel("E-mail")).toHaveAccessibleDescription(/nome@exemplo\.com/);
  await semDefeito(page, "cadastro com erro");

  await page.getByLabel("E-mail").fill(email);
  await botao(page, "Criar conta").click();
  await expect(titulo(page)).toHaveText("Veja seu e-mail");
  await expect(titulo(page)).toBeFocused();
  await expect(page).toHaveTitle(/^Veja seu e-mail/);
  await expect(page.getByRole("main")).toContainText(email);
  await expect(page.locator("body"), "o aviso do desenvolvimento não existe no build").not.toContainText(/emails-locais|desenvolvimento/);
  await semDefeito(page, "veja seu e-mail");
  await botao(page, "Corrigir o e-mail ou pedir de novo").click();
  await expect(page.getByLabel("E-mail")).toHaveValue(email);
  await expect(page.getByLabel("E-mail")).toBeFocused();

  const link = await lerLink(email);
  await page.goto(link);
  await expect(titulo(page)).toHaveText("Confirme seu e-mail");
  await expect(page).toHaveURL("/confirmar");
  expect(await page.evaluate(() => JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }]))).not.toContain(link.split("=")[1]);
  await semDefeito(page, "confirmar");
  await senha(page, "Senha do cadastro").fill("não é a do cadastro");
  await botao(page, "Confirmar e entrar").click();
  await expect(senha(page, "Senha do cadastro")).toHaveAccessibleDescription(/não é a senha do cadastro/);
  await expect(senha(page, "Senha do cadastro")).toBeFocused();
  await senha(page, "Senha do cadastro").fill(SENHA);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/hoje");
  await page.getByRole("banner").getByRole("link", { name: "Conta" }).click();
  await expect(page).toHaveURL("/conta");
  await expect(page.getByRole("main")).toContainText(email);
  await semDefeito(page, "conta");

  // Logado, entrar e cadastrar levam para o plano.
  for (const caminho of ["/entrar", "/cadastrar", "/entrar?volta=https://exemplo.test"]) {
    await page.goto(caminho);
    await expect(page).toHaveURL("/hoje");
  }
  await page.goto("/conta");

  await page.getByText("Trocar a senha").first().click();
  await senha(page, "Senha atual").fill("não é a senha atual");
  await senha(page, "Nova senha").fill(OUTRA_SENHA);
  await botao(page, "Trocar a senha").click();
  await expect(senha(page, "Senha atual")).toBeFocused();
  await expect(senha(page, "Senha atual")).toHaveAccessibleDescription(/não é a sua senha atual/);
  await semDefeito(page, "troca de senha com erro");
  await senha(page, "Senha atual").fill(SENHA);
  await botao(page, "Trocar a senha").click();
  await expect(page.getByText("Senha trocada. Os outros aparelhos saíram da conta.")).toBeVisible();
  await expect(page.locator("#trocada")).toBeFocused();
  await semDefeito(page, "senha trocada");

  await botao(page, "Sair deste aparelho").click();
  await expect(page).toHaveURL("/");
  expect((await context.cookies()).map((c) => c.name)).not.toContain("__Host-sessao");
  await page.goto("/conta");
  await expect(page).toHaveURL("/entrar?volta=/conta");
  await expect(page.locator("body")).not.toContainText(email);
  await page.goto("/entrar");

  await entrar(page, email, SENHA);
  await expect(page.getByRole("alert").filter({ hasText: "E-mail e senha não conferem" })).toBeVisible();
  await expect(senha(page)).toHaveValue(SENHA);
  await semDefeito(page, "entrar com erro");
  await senha(page).fill(OUTRA_SENHA);
  await botao(page, "Entrar").click();
  await expect(page).toHaveURL("/hoje");

  // O link do cadastro só vale uma vez.
  await page.goto(link);
  await senha(page, "Senha do cadastro").fill(SENHA);
  await botao(page, "Confirmar e entrar").click();
  await expect(titulo(page)).toHaveText("Este link não vale mais");
  await expect(titulo(page)).toBeFocused();
  await semDefeito(page, "link usado");
  expect(erros).toEqual([]);
});

test("esquecer e redefinir a senha", async ({ page, playwright }) => {
  const pedidos = await playwright.request.newContext();
  const email = await criarConta(pedidos);
  await page.goto("/entrar");
  await elo(page, "Esqueci a senha").click();
  await expect(page).toHaveURL("/esqueci-a-senha");
  await page.getByLabel("E-mail").fill(email);
  await botao(page, "Pedir nova senha").click();
  await expect(titulo(page)).toHaveText("Veja seu e-mail");

  const link = await lerLink(email, 2);
  await page.goto(link);
  await expect(page).toHaveURL("/redefinir-senha");
  await semDefeito(page, "redefinir");
  await senha(page, "Nova senha").fill(email);
  await botao(page, "Trocar a senha").click();
  await expect(senha(page, "Nova senha")).toHaveAccessibleDescription(/fácil de adivinhar/);
  await senha(page, "Nova senha").fill(OUTRA_SENHA);
  await botao(page, "Trocar a senha").click();
  await expect(titulo(page)).toHaveText("Senha trocada");
  await expect(titulo(page)).toBeFocused();
  expect(await lerMensagem(email, 3)).toContain("mudou");
  await elo(page, "Entrar").click();
  await page.getByLabel("E-mail").fill(email);
  await senha(page).fill(OUTRA_SENHA);
  await botao(page, "Entrar").click();
  await expect(page).toHaveURL("/hoje");

  await page.goto(link);
  await senha(page, "Nova senha").fill(SENHA);
  await botao(page, "Trocar a senha").click();
  await expect(titulo(page)).toHaveText("Este link não vale mais");
  expect(erros).toEqual([]);
  await pedidos.dispose();
});

test("link vencido, cortado ou sem token não vale, e outro link na mesma aba vale", async ({ page, playwright }) => {
  const pedidos = await playwright.request.newContext();
  const email = novoEmail();
  await pedirPelaApi(pedidos, "cadastrar", { email, senha: SENHA });
  const vencido = await lerLink(email);
  await vencerLinks(email);
  await page.goto(vencido);
  await senha(page, "Senha do cadastro").fill(SENHA);
  await botao(page, "Confirmar e entrar").click();
  await expect(titulo(page)).toHaveText("Este link não vale mais");
  for (const caminho of ["/confirmar", "/confirmar#token=cortado", "/redefinir-senha", "/redefinir-senha#token="]) {
    // Sem sair antes, mudar só o # não recarrega a página.
    await page.goto("about:blank");
    await page.goto(caminho);
    await expect(titulo(page), caminho).toHaveText("Este link não vale mais");
    expect(new URL(page.url()).hash, caminho).toBe("");
  }
  await semDefeito(page, "link sem token");

  await page.goto("/confirmar");
  await pedirPelaApi(pedidos, "cadastrar", { email, senha: SENHA });
  await page.goto(await lerLink(email, 2));
  await senha(page, "Senha do cadastro").fill(SENHA);
  await botao(page, "Confirmar e entrar").click();
  await expect(page).toHaveURL("/hoje");
  expect(erros).toEqual([]);
  await pedidos.dispose();
});

test("sair de todos os aparelhos derruba o outro", async ({ page, context, browser }) => {
  const email = await criarConta(context.request);
  const outro = await browser.newContext({ baseURL: APP_COM_CONTAS });
  const pagina = await outro.newPage();
  await entrar(pagina, email);
  await expect(pagina).toHaveURL("/hoje");
  await pagina.goto("/conta");
  await page.goto("/conta");
  await botao(page, "Sair de todos os aparelhos").click();
  await expect(page).toHaveURL("/");

  // Quem ficou com a tela aberta descobre ao mexer, com um caminho de volta.
  await pagina.getByText("Trocar a senha").first().click();
  await senha(pagina, "Senha atual").fill(SENHA);
  await senha(pagina, "Nova senha").fill(OUTRA_SENHA);
  await botao(pagina, "Trocar a senha").click();
  await expect(pagina.getByRole("alert").filter({ hasText: "Você saiu da conta" })).toBeVisible();
  await elo(pagina, "Entrar de novo").click();
  await expect(pagina).toHaveURL("/entrar?volta=/conta");
  await outro.close();
});

test("a resposta não diz se o e-mail tem conta", async ({ page, playwright }) => {
  const pedidos = await playwright.request.newContext();
  const comConta = await criarConta(pedidos);
  const telas: string[] = [];
  for (const email of [comConta, novoEmail()]) {
    for (const [caminho, rotulo] of [["/cadastrar", "Criar conta"], ["/esqueci-a-senha", "Pedir nova senha"]] as const) {
      await page.goto(caminho);
      await page.getByLabel("E-mail").fill(email);
      if (caminho === "/cadastrar") await senha(page).fill(SENHA);
      await botao(page, rotulo).click();
      await expect(titulo(page)).toHaveText("Veja seu e-mail");
      telas.push((await page.getByRole("main").innerText()).replace(email, "EMAIL"));
    }
  }
  expect(new Set(telas).size).toBe(1);
  await pedidos.dispose();
});

test("sem login, /conta manda entrar, e a volta não sai do site", async ({ page, playwright }) => {
  const pedidos = await playwright.request.newContext({ baseURL: APP_COM_CONTAS });
  const resposta = await pedidos.get("/conta", { maxRedirects: 0 });
  expect([resposta.status(), resposta.headers()["location"]]).toEqual([307, "/entrar?volta=/conta"]);
  const email = await criarConta(pedidos);
  for (const volta of ["https://exemplo.test", "//exemplo.test", "/\\exemplo.test", "/conta/../api/saude"]) {
    await page.goto(`/entrar?volta=${encodeURIComponent(volta)}`);
    await page.getByLabel("E-mail").fill(email);
    await senha(page).fill(SENHA);
    await botao(page, "Entrar").click();
    await expect(page).toHaveURL("/hoje");
    await page.goto("/conta");
    await botao(page, "Sair deste aparelho").click();
    await expect(page).toHaveURL("/");
  }
  await pedidos.dispose();
});

test("depois de muitas senhas erradas, diz quantos minutos esperar", async ({ page, playwright }) => {
  const pedidos = await playwright.request.newContext();
  const email = novoEmail();
  for (let i = 0; i < 10; i++) expect(await pedirPelaApi(pedidos, "entrar", { email, senha: "errada" })).toBe(401);
  await entrar(page, email);
  await expect(page.getByRole("alert").filter({ hasText: "muitas tentativas" })).toContainText(/Espere 1[0-5] minutos e tente de novo\./);
  await semDefeito(page, "muitas tentativas");
  await pedidos.dispose();
});

test("sem internet, avisa e guarda o que foi digitado", async ({ page, context }) => {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill("pessoa@e2e.example");
  await senha(page).fill(SENHA);
  await context.setOffline(true);
  await botao(page, "Entrar").click();
  await expect(page.getByRole("alert").filter({ hasText: "Confira a internet" })).toBeVisible();
  await expect(senha(page)).toHaveValue(SENHA);
  await context.setOffline(false);
});

test("só com o teclado dá para cadastrar", async ({ page }) => {
  await page.goto("/cadastrar");
  const passar = async (alvo: ReturnType<typeof botao>) => {
    await page.keyboard.press("Tab");
    await expect(alvo).toBeFocused();
    await expect(alvo).toBeInViewport({ ratio: 1 });
    expect(await alvo.evaluate((e) => parseFloat(getComputedStyle(e).outlineWidth)), "contorno do foco").toBeGreaterThanOrEqual(2);
  };
  await passar(page.getByRole("link", { name: "Pular para o conteúdo" }));
  await passar(page.getByRole("banner").getByRole("link"));
  await passar(page.getByLabel("E-mail"));
  await page.keyboard.type(novoEmail());
  await passar(senha(page));
  await page.keyboard.type(SENHA);
  await passar(botao(page, "Mostrar senha"));
  await page.keyboard.press("Space");
  await expect(senha(page)).toHaveAttribute("type", "text");
  await passar(botao(page, "Criar conta"));
  await page.keyboard.press("Enter");
  await expect(titulo(page)).toBeFocused();
  await expect(titulo(page)).toHaveText("Veja seu e-mail");
});

test("com as contas desligadas, as telas e o link não existem", async ({ request }) => {
  expect(await (await request.get(APP_SEM_BANCO)).text()).not.toContain("Já tenho conta");
  for (const caminho of [...TELAS_ABERTAS, ...TELAS_LOGADAS]) expect((await request.get(APP_SEM_BANCO + caminho)).status(), caminho).toBe(404);
});

test.describe("CSP com nonce", () => {
  test("cada pedido tem um nonce, um cabeçalho só e nada de cache", async ({ request, context }) => {
    const nonces = new Set<string>();
    await criarConta(context.request);
    for (const caminho of [...TELAS_ABERTAS, ...TELAS_LOGADAS]) {
      for (let i = 0; i < 2; i++) {
        const resposta = await (TELAS_LOGADAS.includes(caminho) ? context.request : request).get(caminho);
        expect(resposta.status(), caminho).toBe(200);
        const politicas = resposta.headersArray().filter((h) => h.name.toLowerCase() === "content-security-policy");
        expect(politicas, caminho).toHaveLength(1);
        const csp = politicas[0]?.value ?? "";
        const scripts = /script-src ([^;]*)/.exec(csp)?.[1] ?? "";
        expect(scripts, caminho).not.toContain("unsafe");
        const nonce = /'nonce-([^']+)'/.exec(scripts)?.[1] ?? "";
        expect(nonce.length, caminho).toBeGreaterThanOrEqual(22);
        nonces.add(nonce);
        const html = await resposta.text();
        for (const [marca] of html.matchAll(/<script[^>]*>/g)) expect(marca, caminho).toContain(`nonce="${nonce}"`);
        expect(html, "a CSP barra style no HTML").not.toMatch(/ style="/);
        expect(resposta.headers()["cache-control"], caminho).toContain("no-store");
      }
    }
    expect(nonces.size).toBe(16);
  });

  // O ataque: um texto que chega à página como HTML.
  const ataque = '<script>window.injetado="script"</script><img src="/nada" onerror="window.injetado=&quot;atributo&quot;"><a id="js" href="javascript:window.injetado=1">x</a>';
  for (const caminho of ["/entrar", "/conta", "/hoje"]) {
    test(`script injetado não roda em ${caminho}`, async ({ page, context }) => {
      if (caminho !== "/entrar") await criarConta(context.request);
      const injetar = async (trecho: (nonce: string) => string) => {
        await page.route(`**${caminho}`, async (rota) => {
          const resposta = await rota.fetch();
          const html = await resposta.text();
          const nonce = /nonce="([^"]+)"/.exec(html)?.[1] ?? "";
          await rota.fulfill({ response: resposta, body: html.replace("</main>", `</main>${trecho(nonce)}`) });
        });
        await page.goto(caminho, { waitUntil: "networkidle" });
        await page.unrouteAll();
      };
      const lido = () => page.evaluate(() => (window as { injetado?: unknown }).injetado);
      await injetar(() => ataque);
      expect(await lido()).toBeUndefined();
      // O mesmo script com o nonce da página roda: o teste acusaria se a injeção não funcionasse.
      await injetar((nonce) => `<script nonce="${nonce}">window.injetado="com nonce"</script>`);
      expect(await lido()).toBe("com nonce");
    });
  }

  test("vindo da página inicial, a CSP com nonce também vale", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Já tenho conta" }).click();
    await expect(titulo(page)).toHaveText("Entrar");
    // onerror, e não um <script> criado por código: 'strict-dynamic' confia no que os scripts da página criam.
    await page.evaluate(async () => {
      const imagem = document.createElement("img");
      const falhou = new Promise((pronto) => imagem.addEventListener("error", pronto));
      imagem.setAttribute("onerror", "window.injetado = 1");
      imagem.src = "/nada";
      document.body.append(imagem);
      await falhou;
    });
    expect(await page.evaluate(() => (window as { injetado?: unknown }).injetado)).toBeUndefined();
  });
});

test("enviar antes de a página ficar pronta não põe a senha no endereço", async ({ browser }) => {
  const contexto = await browser.newContext({ baseURL: APP_COM_CONTAS, javaScriptEnabled: false });
  const page = await contexto.newPage();
  const enderecos: string[] = [];
  page.on("request", (p) => enderecos.push(p.url()));
  await page.goto("/entrar");
  await page.locator("#email").fill("pessoa@e2e.example");
  await page.locator("#senha").fill("segredo-no-endereco");
  await page.locator('button[type="submit"]').click();
  await page.waitForLoadState();
  expect(enderecos.join("\n")).not.toContain("segredo-no-endereco");
  await contexto.close();
});

test("fora do endereço configurado, o pedido é recusado com explicação", async ({ page }) => {
  await page.goto(`${APP}/entrar`);
  await page.getByLabel("E-mail").fill("pessoa@e2e.example");
  await senha(page).fill(SENHA);
  await botao(page, "Entrar").click();
  await expect(page.getByRole("alert").filter({ hasText: "Este não é o endereço do site" })).toBeVisible();
});
