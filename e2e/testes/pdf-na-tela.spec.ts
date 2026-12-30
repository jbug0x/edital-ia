import { mkdtemp, open, readdir, rm } from "node:fs/promises";
import { createServer, request } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { criarPdf, fluxo } from "../../apps/leitor/testes/pdf.ts";
import { APP_COM_CONTAS, APP_SEM_ENVIO, PASTA_DOS_PDFS } from "../ambiente.ts";
import { criarConta, gastarEnvios, SENHA, zerarLimitesDoEndereco } from "../contas.ts";
import { descerLeitura, digitalizada, FRASE, SEM_LEITOR, semLeitor, subirLeitura } from "../leitura.ts";

/*
 * Enviar o PDF e acompanhar a leitura, nas telas de quem entrou. Nada é de mentira: fila, worker e leitor são os de verdade. O
 * primeiro teste precisa da fila parada, e por isso só ele sobe o worker no meio.
 */
test.use({ baseURL: APP_COM_CONTAS, viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
test.setTimeout(120_000);

const erros: string[] = [];
function vigiar(page: Page) {
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && !m.text().includes("Failed to load resource")) erros.push(m.text());
  });
}
test.beforeEach(async ({ page }) => {
  await zerarLimitesDoEndereco();
  erros.length = 0;
  vigiar(page);
});
test.afterEach(() => expect(erros).toEqual([]));
test.afterAll(descerLeitura);

const main = (page: Page) => page.getByRole("main");
const titulo = (page: Page) => page.getByRole("heading", { level: 1 });
const botao = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name });
const elo = (page: Page, name: string | RegExp) => main(page).getByRole("link", { name });
const alerta = (page: Page, hasText: string | RegExp) => main(page).getByRole("alert").filter({ hasText });
const campo = (page: Page) => main(page).getByLabel(/^Escolher (o|outro) PDF$/);

async function semDefeito(page: Page, onde: string) {
  const antes = page.viewportSize();
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${onde} em ${width}`).toBeLessThanOrEqual(width);
    if (width === 320) continue;
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => ({ regra: v.id, onde: v.nodes.map((n) => n.target.join(" ")) })), `${onde} em ${width}`).toEqual([]);
  }
  if (antes) await page.setViewportSize(antes);
}

const arquivo = (buffer: Buffer, name = "edital.pdf") => ({ name, mimeType: "application/pdf", buffer });
const curto = () => arquivo(criarPdf([{ linhas: [FRASE] }, { linhas: [FRASE] }]));
/** Pesado para enviar, rápido para ler. */
const pesado = (mb: number) => arquivo(criarPdf([{ linhas: [FRASE] }], { objetos: [fluxo("", Buffer.alloc(mb * 1024 * 1024, 7))] }));
const demorado = (paginas = 40) => arquivo(criarPdf(Array.from({ length: paginas }, () => digitalizada)));

const editais = async ({ request }: BrowserContext) =>
  ((await (await request.get(`${APP_COM_CONTAS}/api/editais`)).json()) as { editais: { id: string; versao: number; situacao: string }[] }).editais;
const guardados = async () => (await readdir(PASTA_DOS_PDFS)).length;
const digitos = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10).split("-") as [string, string, string];

/** Deixa lento o envio desta aba. Só o que o navegador mostra: o servidor pode já ter recebido tudo. */
async function envioLento(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: 250_000 });
}
/** Uma internet que cai de verdade: um proxy entre o navegador e o site, que segura o envio e corta as conexões. */
async function internetQueCai() {
  const conexoes = new Set<Socket>();
  let caiu = false;
  const proxy = createServer((pedido, resposta) => {
    const { pathname, search, port } = new URL(pedido.url ?? "");
    const adiante = request({ host: "127.0.0.1", port, path: pathname + search, method: pedido.method, headers: pedido.headers }, (r) => {
      resposta.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(resposta);
    });
    adiante.on("error", () => resposta.destroy());
    // Aqui, sim, o que não chegou não chegou: quem vai embora no meio leva o pedido junto.
    pedido.on("close", () => pedido.complete || adiante.destroy());
    pedido.on("data", (parte: Buffer) => {
      adiante.write(parte);
      if (!pathname.endsWith("/pdf")) return;
      pedido.pause();
      setTimeout(() => pedido.resume(), 10);
    });
    pedido.on("end", () => adiante.end());
  });
  proxy.on("connection", (conexao: Socket) => {
    if (caiu) return void conexao.destroy();
    conexoes.add(conexao);
    conexao.on("close", () => conexoes.delete(conexao));
  });
  await new Promise<void>((ok) => proxy.listen(0, "127.0.0.1", ok));
  const mudar = (sim: boolean) => {
    caiu = sim;
    if (sim) conexoes.forEach((c) => c.destroy());
  };
  return { server: `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`, cair: () => mudar(true), voltar: () => mudar(false), fechar: () => (mudar(true), proxy.close()) };
}

test("do PDF ao plano, no mesmo edital: fecha, volta, acompanha em duas abas e digita", async ({ page, context }) => {
  test.skip(semLeitor, SEM_LEITOR);
  await criarConta(context.request);
  await page.goto("/hoje");
  await elo(page, "Começar").click();
  await expect(titulo(page)).toHaveText("Envie o PDF ou digite os dados");
  await expect(main(page).getByText("Até 50 MB e 300 páginas, ou 40 se for escaneado.")).toBeVisible();
  // Diz antes de enviar o que o site ainda não faz.
  await expect(main(page).getByText("ainda não separa as matérias e a data da prova")).toBeVisible();
  await expect(main(page)).not.toContainText(/exemplo|Pular/i);
  await semDefeito(page, "enviar");
  await campo(page).setInputFiles(demorado(12));

  await expect(page).toHaveURL(/\/lendo\?edital=/);
  await expect(titulo(page)).toHaveText("Seu edital está na fila");
  await expect(titulo(page)).toBeFocused();
  await expect(main(page)).not.toContainText(/Página \d|cargos|Buscando/);
  await semDefeito(page, "na fila");
  const [{ id = "" } = {}] = await editais(context);

  // Fecha a página e volta por Hoje.
  await page.close();
  const outra = await context.newPage();
  vigiar(outra);
  await outra.goto("/hoje");
  await expect(main(outra).getByRole("heading", { name: "Estamos lendo seu PDF" })).toBeVisible();
  await semDefeito(outra, "hoje com leitura");
  await elo(outra, "Ver seus editais").click();
  const item = main(outra).getByRole("listitem").filter({ hasText: /PDF enviado em \d\d\/\d\d às \d\dh\d\d/ });
  await expect(item).toContainText("Na fila para ser lido");
  await semDefeito(outra, "lista com leitura");
  // Em outra aba, não dá para enviar mais um, e o caminho para a leitura está lá.
  const segunda = await context.newPage();
  vigiar(segunda);
  await segunda.goto("/enviar");
  await expect(main(segunda).getByRole("heading", { name: "Já estamos lendo um PDF seu" })).toBeVisible();
  await expect(main(segunda).locator("input[type=file]")).toHaveCount(0);
  await semDefeito(segunda, "enviar com leitura");
  await elo(segunda, "Ver a leitura").click();
  await elo(outra, /^Ver a leitura/).last().click();
  for (const aba of [outra, segunda]) await expect(titulo(aba)).toHaveText("Seu edital está na fila");

  // O leitor de tela ouve cada etapa uma vez, e não a cada consulta.
  await outra.evaluate(() => {
    const ditos: string[] = ((window as { ditos?: string[] }).ditos = []);
    const regiao = document.getElementById("aviso-vivo") as HTMLElement;
    new MutationObserver(() => regiao.textContent && ditos.push(regiao.textContent)).observe(regiao, { childList: true, characterData: true, subtree: true });
  });
  await outra.bringToFront();
  await botao(outra, "Cancelar a leitura").focus();
  await subirLeitura();
  await expect(titulo(outra)).toHaveText("Lendo seu edital", { timeout: 30_000 });
  await expect(botao(outra, "Cancelar a leitura"), "a troca de etapa não tira o foco").toBeFocused();
  await expect(titulo(outra)).toHaveText("Lemos 12 páginas", { timeout: 60_000 });
  await expect(titulo(outra)).toBeFocused();
  expect(await outra.evaluate(() => (window as { ditos?: string[] }).ditos)).toEqual(["Lendo seu edital"]);
  await expect(main(outra).getByText("ainda está em construção")).toBeVisible();
  await semDefeito(outra, "pronta");
  await segunda.bringToFront();
  await expect(titulo(segunda)).toHaveText("Lemos 12 páginas");

  await outra.goto("/hoje");
  await expect(main(outra).getByRole("heading", { name: "Seu PDF está lido" })).toBeVisible();
  await elo(outra, "Continuar").click();
  await elo(outra, "Digitar os dados").click();
  await expect(titulo(outra)).toHaveText("Digite os dados do edital");
  await expect(titulo(outra)).toBeFocused();
  await main(outra).getByLabel("Nome do cargo").fill("Cargo Fictício");
  await botao(outra, "Continuar").click();
  await expect(outra).toHaveURL("/conferir");
  expect(await editais(context), "é o mesmo edital, e não outro").toMatchObject([{ id, versao: 1 }]);

  // A outra aba ainda mostra a leitura: digitar de novo não apaga o que já está lá.
  await elo(segunda, "Digitar os dados").click();
  await main(segunda).getByLabel("Nome do cargo").fill("Outro Cargo");
  await botao(segunda, "Continuar").click();
  await expect(titulo(segunda)).toHaveText("Este edital já tem dados");
  await semDefeito(segunda, "já tem dados");
  await botao(segunda, "Abrir este edital").click();
  await expect(segunda).toHaveURL("/conferir");
  await expect(main(segunda).getByText("Cargo Fictício")).toBeVisible();

  await outra.bringToFront();
  const [ano, mes, dia] = digitos(60);
  await main(outra).getByLabel("Dia").fill(dia);
  await main(outra).getByLabel("Mês").fill(mes);
  await main(outra).getByLabel("Ano", { exact: true }).fill(ano);
  await botao(outra, "Usar esta data").click();
  await botao(outra, "Adicionar a primeira matéria").click();
  await main(outra).getByRole("textbox", { name: "Matéria" }).fill("Português");
  await main(outra).getByLabel("Questões").fill("10");
  await main(outra).getByLabel("Peso").fill("1");
  await main(outra).getByLabel("Assuntos, um por linha").fill("Crase\nRegência");
  await botao(outra, "Salvar").click();
  await botao(outra, "Está tudo certo").click();
  await expect(outra).toHaveURL("/horas");
  for (const nome of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]) await botao(outra, `Pôr 30 minutos em ${nome}`).click();
  await botao(outra, "Continuar").click();
  await botao(outra, "Montar meu plano").click();
  await expect(outra).toHaveURL("/plano-pronto");
  expect(await editais(context)).toMatchObject([{ id }]);
});

test("cancelar a leitura pede uma confirmação, funciona pelo teclado e a outra aba percebe", async ({ page, context }) => {
  test.skip(semLeitor, SEM_LEITOR);
  await subirLeitura();
  await criarConta(context.request);
  await page.goto("/enviar");
  await campo(page).setInputFiles(demorado());
  await expect(titulo(page)).toHaveText("Lendo seu edital", { timeout: 30_000 });
  await expect(main(page).getByText("Pode fechar esta página.")).toBeVisible();
  await semDefeito(page, "lendo");
  const outra = await context.newPage();
  vigiar(outra);
  await outra.goto("/lendo");
  await expect(titulo(outra)).toHaveText("Lendo seu edital");

  await page.bringToFront();
  await botao(page, "Cancelar a leitura").focus();
  await page.keyboard.press("Enter");
  await expect(main(page).locator("#confirmar-cancelar")).toBeFocused();
  await semDefeito(page, "confirmar cancelar");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(botao(page, "Não cancelar")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(botao(page, "Cancelar a leitura")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(main(page).locator("#confirmar-cancelar")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/enviar");
  await expect(titulo(page)).toBeFocused();
  await expect(page.locator("#aviso-vivo")).toHaveText("Leitura cancelada.");
  expect(await editais(context)).toEqual([]);
  await expect.poll(guardados).toBe(0);
  await outra.bringToFront();
  await expect(titulo(outra)).toHaveText("Esta leitura não existe mais");
  await semDefeito(outra, "leitura cancelada em outra aba");
});

test("PDF com senha: diz o motivo, aparece na lista e dá para digitar no mesmo edital", async ({ page, context }) => {
  test.skip(semLeitor, SEM_LEITOR);
  await subirLeitura();
  await criarConta(context.request);
  await page.goto("/enviar");
  await campo(page).setInputFiles(arquivo(criarPdf([{ linhas: [FRASE] }], { senhaDeAbertura: "segredo" })));
  await expect(titulo(page)).toHaveText("Este PDF tem senha", { timeout: 30_000 });
  await expect(main(page).getByText("salve uma cópia sem senha")).toBeVisible();
  await semDefeito(page, "falhou");
  await page.goto("/hoje");
  await expect(main(page).getByRole("heading", { name: "Não deu para ler seu PDF" })).toBeVisible();
  await page.goto("/edital");
  await expect(main(page).getByRole("listitem").filter({ hasText: "Não deu para ler" })).not.toContainText(/Prova|Plano/);
  await semDefeito(page, "lista com falha");
  await elo(page, /^Ver o que fazer PDF/).click();
  await expect(elo(page, "Enviar outro PDF")).toHaveAttribute("href", "/enviar");
  const [{ id = "" } = {}] = await editais(context);
  await elo(page, "Digitar os dados").click();
  await main(page).getByLabel("Nome do cargo").fill("Cargo Fictício");
  await botao(page, "Continuar").click();
  await expect(page).toHaveURL("/conferir");
  expect(await editais(context)).toMatchObject([{ id, versao: 1 }]);
  // Com os dados, é um edital como os outros.
  await page.goto("/edital");
  await expect(main(page).getByRole("listitem").filter({ hasText: "Cargo Fictício" })).toContainText("Plano ainda não montado");
});

test("recusa antes de enviar o que não é PDF e o que é grande demais", async ({ page, context }) => {
  await criarConta(context.request);
  await page.goto("/enviar");
  const envios: string[] = [];
  page.on("request", (r) => r.url().endsWith("/api/editais/pdf") && envios.push(r.method()));
  for (const nome of ["edital.docx", "disfarcado.pdf"]) {
    await campo(page).setInputFiles(arquivo(Buffer.from("PK\u0003\u0004 isto é um Word"), nome));
    await expect(alerta(page, "Este arquivo não é um PDF")).toBeVisible();
    await expect(main(page).locator("#caminho-do-pdf")).toBeFocused();
  }
  await semDefeito(page, "não é PDF");
  const pasta = await mkdtemp(join(tmpdir(), "e2e-grande-"));
  try {
    const grande = await open(join(pasta, "edital.pdf"), "w");
    await grande.write("%PDF-1.7");
    await grande.truncate(50 * 1024 * 1024 + 1);
    await grande.close();
    await campo(page).setInputFiles(join(pasta, "edital.pdf"));
    await expect(alerta(page, "O arquivo passa de 50 MB")).toBeVisible();
  } finally {
    await rm(pasta, { recursive: true });
  }
  expect(envios).toEqual([]);
  // Arrastado: a área acende e aceita. Fora dela, o navegador não abre o arquivo no lugar do site.
  const solto = await page.evaluateHandle(() => {
    const dados = new DataTransfer();
    dados.items.add(new File(["PK"], "edital.docx"));
    return dados;
  });
  await campo(page).dispatchEvent("dragenter", { dataTransfer: solto });
  await expect(main(page).locator(".soltar")).toHaveClass(/em-cima/);
  expect(await titulo(page).evaluate((e, dataTransfer) => e.dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true })), solto), "o padrão foi barrado").toBe(false);
});

test("envio lento: mostra os MB, deixa cancelar, e outra aba não envia junto", async ({ page, context }) => {
  await criarConta(context.request);
  await page.goto("/enviar");
  await envioLento(page);
  await campo(page).setInputFiles(pesado(6));
  await expect(titulo(page)).toHaveText("Enviando o edital");
  await expect(titulo(page)).toBeFocused();
  await expect(main(page).getByText(/^[1-5],\d de 6,1 MB$/)).toBeVisible();
  await semDefeito(page, "enviando");
  const outra = await context.newPage();
  vigiar(outra);
  await outra.goto("/enviar");
  await campo(outra).setInputFiles(curto());
  await expect(alerta(outra, "Já tem um PDF seu chegando")).toBeVisible();
  await semDefeito(outra, "outro envio chegando");
  await page.bringToFront();
  await botao(page, "Cancelar o envio").click();
  await expect(titulo(page)).toHaveText("Envie o PDF ou digite os dados");
  await expect(main(page).locator("#caminho-do-pdf")).toBeFocused();
  await expect(main(page).getByRole("alert")).toHaveCount(0);
  await expect.poll(guardados).toBe(0);
  expect(await editais(context)).toEqual([]);
});

test("a internet cai no meio do envio: avisa, e enviar de novo funciona", async ({ browser, request: direto }) => {
  await criarConta(direto);
  const internet = await internetQueCai();
  const context = await browser.newContext({ storageState: await direto.storageState(), baseURL: APP_COM_CONTAS, proxy: { server: internet.server, bypass: "<-loopback>" } });
  try {
    const page = await context.newPage();
    vigiar(page);
    await page.goto("/enviar");
    await campo(page).setInputFiles(pesado(40));
    await expect(main(page).getByText(/^([5-9]|1\d) de 41 MB$/)).toBeVisible();
    await expect.poll(guardados).toBe(1);
    internet.cair();
    await expect(alerta(page, "O envio parou no meio")).toBeVisible();
    await expect(main(page).locator("#caminho-do-pdf")).toBeFocused();
    await semDefeito(page, "envio que caiu");
    // O servidor não fica com o pedaço que chegou.
    await expect.poll(guardados).toBe(0);
    internet.voltar();
    await campo(page).setInputFiles(curto());
    await expect(page).toHaveURL(/\/lendo\?edital=/);
    await expect(titulo(page)).toHaveText(/fila|Lendo|Lemos/);
  } finally {
    await context.close();
    internet.fechar();
  }
});

test("sem internet durante a leitura, a etapa fica na tela; sem sessão, entra e volta", async ({ page, context }) => {
  test.skip(semLeitor, SEM_LEITOR);
  await subirLeitura();
  const email = await criarConta(context.request);
  await page.goto("/enviar");
  await campo(page).setInputFiles(demorado());
  await expect(titulo(page)).toHaveText("Lendo seu edital", { timeout: 30_000 });
  await context.setOffline(true);
  await expect(main(page).getByText("Sem internet agora.")).toBeVisible();
  await expect(titulo(page)).toHaveText("Lendo seu edital");
  await semDefeito(page, "leitura sem internet");
  await context.setOffline(false);
  await expect(main(page).getByText("Sem internet agora.")).toHaveCount(0);

  await context.clearCookies({ name: "__Host-sessao" });
  await expect(alerta(page, "Você saiu da conta")).toBeVisible();
  await elo(page, "Entrar de novo").click();
  await expect(page).toHaveURL("/entrar?volta=/lendo");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/lendo");
  await expect(titulo(page)).toHaveText(/Lendo seu edital|Lemos 40 páginas/);

  // No envio, a volta é para o envio.
  await page.goto("/enviar");
  const [{ id = "" } = {}] = await editais(context);
  await context.request.delete(`/api/editais/${id}`, { headers: { Origin: APP_COM_CONTAS } });
  await page.reload();
  await expect(campo(page)).toBeAttached();
  await context.clearCookies({ name: "__Host-sessao" });
  await campo(page).setInputFiles(curto());
  await expect(alerta(page, "Você saiu da conta")).toContainText("O PDF não foi enviado.");
  await expect(elo(page, "Entrar de novo")).toHaveAttribute("href", "/entrar?volta=/enviar");
});

test("limite do dia: diz quando volta e deixa digitar", async ({ page, context }) => {
  await gastarEnvios(await criarConta(context.request), 5, 21);
  await page.goto("/enviar");
  await campo(page).setInputFiles(curto());
  await expect(alerta(page, "Você já enviou 5 PDFs em 24 horas")).toContainText("Dá para enviar outro em 3 horas.");
  await semDefeito(page, "limite do dia");
  await expect(elo(page, "Digitar os dados")).toBeVisible();
  expect(await editais(context)).toEqual([]);
});

test("com o envio desligado, a tela só deixa digitar", async ({ page, context }) => {
  await criarConta(context.request);
  await page.goto(`${APP_SEM_ENVIO}/hoje`);
  await elo(page, "Digitar os dados do edital").click();
  await expect(page).toHaveURL(`${APP_SEM_ENVIO}/enviar`);
  await expect(titulo(page)).toHaveText("Digite os dados do edital");
  await expect(main(page).getByText("O site ainda não lê o PDF.")).toBeVisible();
  await expect(main(page).locator("input[type=file]")).toHaveCount(0);
  await semDefeito(page, "envio desligado");
  // Sem nada para ler, o endereço da leitura leva ao começo. Id estranho no endereço não vira pedido.
  for (const rota of ["/lendo", "/lendo?edital=../../conta/sair", "/cargo?edital=../x"]) {
    await page.goto(APP_SEM_ENVIO + rota);
    await expect(page).toHaveURL(`${APP_SEM_ENVIO}/enviar`);
  }
  // Se desligar com a página já aberta, a pessoa fica sabendo.
  await page.goto(`${APP_COM_CONTAS}/enviar`);
  await page.route("**/api/editais/pdf", (rota) => rota.fulfill({ status: 404, json: { erro: "nao_encontrado" } }));
  await campo(page).setInputFiles(curto());
  await expect(alerta(page, "O envio de PDF está desligado agora")).toBeVisible();
});
