import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { APP_COM_CONTAS } from "../ambiente.ts";
import { criarConta, SENHA, zerarLimitesDoEndereco } from "../contas.ts";

/* O fluxo de quem entrou, no build de produção e com o banco de verdade. Tudo é procurado por papel e texto. */
test.describe.configure({ mode: "default" });
test.use({ baseURL: APP_COM_CONTAS, reducedMotion: "reduce" });

const erros: string[] = [];
test.beforeEach(async ({ page }) => {
  await zerarLimitesDoEndereco();
  erros.length = 0;
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (m) => {
    if (["error", "warning"].includes(m.type()) && !m.text().includes("Failed to load resource")) erros.push(m.text());
  });
});

const main = (page: Page) => page.getByRole("main");
const titulo = (page: Page) => page.getByRole("heading", { level: 1 });
const botao = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name });
const elo = (page: Page, name: string | RegExp) => main(page).getByRole("link", { name });
const alerta = (page: Page, hasText: string | RegExp) => main(page).getByRole("alert").filter({ hasText });
const segunda = (page: Page) => main(page).getByRole("listitem").filter({ hasText: "Segunda" });

async function semDefeito(page: Page, onde: string) {
  const antes = page.viewportSize();
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${onde} em ${width}`).toBeLessThanOrEqual(width);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => ({ regra: v.id, onde: v.nodes.map((n) => n.target.join(" ")) })), `${onde}, ${colorScheme}, ${width}`).toEqual([]);
    }
  }
  if (antes) await page.setViewportSize(antes);
}

/** Daqui a tantos dias, no fuso do teste. */
const daqui = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
const digitado = <T>(valor: T) => ({ estado: "corrigido" as const, valor, pagina: null });
const AUSENTE = { estado: "nao_encontrado", valor: null, pagina: null } as const;
/** Edital FICTÍCIO, como a tela o grava. */
const dados = (assuntos = 6, minutos = 120) => ({
  orgao: digitado("Órgão Fictício"),
  banca: AUSENTE,
  minimoPorMateria: AUSENTE,
  totalDePaginas: null,
  cargo: { nome: digitado("Cargo Fictício"), escolaridade: AUSENTE, vagas: AUSENTE },
  prova: { data: digitado(daqui(60)), confirmada: true, estimativa: false },
  materias: ["Português", "Direito"].map((nome, m) => ({
    id: `m${m}`, nome: digitado(nome), questoes: digitado(10), peso: digitado(1), nivel: null,
    assuntos: Array.from({ length: assuntos }, (_, a) => ({ id: `m${m}-${a}`, nome: digitado(`${nome}, assunto ${a + 1}`), nivel: null })),
  })),
  minutosPorDia: { dom: minutos, seg: minutos, ter: minutos, qua: minutos, qui: minutos, sex: minutos, sab: minutos },
  soOMaisImportante: false,
  fuso: "America/Sao_Paulo",
});
type Dados = ReturnType<typeof dados>;

/** Faz o papel do outro aparelho, com a mesma conta. */
function outroAparelho({ request }: BrowserContext) {
  const headers = { Origin: APP_COM_CONTAS };
  const ver = async (id: string) => (await request.get(`/api/editais/${id}`)).json() as Promise<{ versao: number; dados: Dados }>;
  return {
    ver,
    async criar(d: Dados, comPlano = true): Promise<string> {
      const resposta = await request.post("/api/editais", { headers, data: { dados: d } });
      expect(resposta.status(), await resposta.text()).toBe(201);
      const { id } = (await resposta.json()) as { id: string };
      if (comPlano) expect((await request.post(`/api/plano/${id}`, { headers })).status()).toBe(200);
      return id;
    },
    async mudar(id: string, mudar: (d: Dados) => Dados) {
      const atual = await ver(id);
      expect((await request.put(`/api/editais/${id}`, { headers, data: { versao: atual.versao, dados: mudar(atual.dados) } })).status()).toBe(200);
    },
    apagar: async (id: string) => expect((await request.delete(`/api/editais/${id}`, { headers })).status()).toBe(204),
    lista: async () => ((await (await request.get("/api/editais")).json()) as { editais: { id: string }[] }).editais,
  };
}

test("digitar o edital, montar o plano, estudar, sair e encontrar tudo em outro aparelho", async ({ page, context, browser }) => {
  test.setTimeout(120_000);
  const email = await criarConta(context.request);
  await page.goto("/hoje");
  await expect(main(page).getByRole("heading", { name: "Você ainda não tem um plano" })).toBeVisible();
  await semDefeito(page, "conta sem edital");
  await elo(page, "Começar").click();
  await expect(titulo(page)).toHaveText("Envie o PDF ou digite os dados");
  await elo(page, "Digitar os dados").click();
  await expect(page).toHaveURL("/cargo?edital=novo");

  await expect(titulo(page)).toHaveText("Digite os dados do edital");
  await expect(titulo(page)).toBeFocused();
  await expect(main(page).getByText("O site ainda não separa os dados do PDF.")).toBeVisible();
  await botao(page, "Continuar").click();
  await expect(main(page).getByLabel("Nome do cargo")).toBeFocused();
  await expect(main(page).getByLabel("Nome do cargo")).toHaveAccessibleDescription("Escreva o nome do cargo.");
  await semDefeito(page, "cargo com erro");
  // Texto do edital é hostil: aparece como texto, e não como HTML.
  await main(page).getByLabel("Nome do cargo").fill('Técnico <img src=x onerror="window.injetado=1">');
  await main(page).getByLabel("Órgão do concurso").fill("Prefeitura Fictícia");
  await botao(page, "Continuar").click();

  await expect(page).toHaveURL("/conferir");
  await expect(titulo(page)).toHaveText("Data da prova e matérias");
  await expect(titulo(page)).toBeFocused();
  await expect(main(page).getByText('Técnico <img src=x onerror="window.injetado=1">, Prefeitura Fictícia')).toBeVisible();
  await expect(main(page)).not.toContainText(/lemos|procuramos|Já veio do edital|null/i);
  await semDefeito(page, "conferir vazio");
  await botao(page, "Continuar").click();
  await expect(alerta(page, "Falta uma resposta")).toContainText("Adicione pelo menos uma matéria.");
  const [ano = "", mes = "", dia = ""] = daqui(60).split("-");
  await expect(main(page).getByRole("checkbox", { name: /É uma estimativa minha/ })).not.toBeChecked();
  await main(page).getByLabel("Dia").fill(dia);
  await main(page).getByLabel("Mês").fill(mes);
  await main(page).getByLabel("Ano", { exact: true }).fill(ano);
  await botao(page, "Usar esta data").click();
  await expect(main(page).getByText(`${dia}/${mes}/${ano}`)).toBeVisible();

  for (const [i, nome] of ["Português", "Direito"].entries()) {
    await botao(page, i ? "Falta uma matéria? Adicionar" : "Adicionar a primeira matéria").click();
    await expect(main(page).getByRole("textbox", { name: "Matéria" })).toBeFocused();
    await main(page).getByRole("textbox", { name: "Matéria" }).fill(nome);
    await main(page).getByLabel("Questões").fill("10");
    await main(page).getByLabel("Peso").fill(i ? "" : "1,5");
    await main(page).getByLabel("Assuntos, um por linha").fill(`${nome} um\n${nome} dois\n<b>${nome} três</b>`);
    if (!i) await semDefeito(page, "matéria nova");
    await botao(page, "Salvar").click();
    await expect(botao(page, new RegExp(`^${nome}.*10 questões`))).toBeFocused();
  }
  // Tirar e devolver.
  await botao(page, /^Direito/).click();
  await botao(page, "Tirar esta matéria").click();
  await expect(botao(page, "Desfazer")).toBeFocused();
  await botao(page, "Desfazer").click();
  await expect(botao(page, /^Direito/)).toBeFocused();
  await semDefeito(page, "conferir preenchido");
  await botao(page, "Está tudo certo").click();

  await expect(page).toHaveURL("/horas");
  for (let i = 0; i < 2; i++) for (const nome of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]) await botao(page, `Pôr 30 minutos em ${nome}`).click();
  await botao(page, "Continuar").click();
  await expect(page).toHaveURL("/quanto-ja-sabe");
  await main(page).getByRole("group", { name: "Direito" }).getByLabel("Já vi").check();
  await botao(page, "Montar meu plano").click();
  await expect(page).toHaveURL("/plano-pronto");
  await expect(titulo(page)).toHaveText(`Cabe tudo até ${dia}/${mes}`);
  await semDefeito(page, "plano pronto");
  await elo(page, "Começar por hoje").click();

  await expect(page).toHaveURL("/hoje");
  await expect(botao(page, "Marcar como feita")).toBeVisible();
  await semDefeito(page, "hoje");
  const assunto = await main(page).locator("#agora").innerText();
  await botao(page, "Marcar como feita").click();
  await expect(main(page).getByRole("heading", { name: /^Feitas, 1 de/ })).toBeVisible();
  await page.reload();
  await expect(main(page).getByRole("listitem").filter({ hasText: assunto }).getByRole("button", { name: /^Desfazer/ })).toBeVisible();

  const abas = page.getByRole("navigation", { name: "Principal" });
  await abas.getByRole("link", { name: "Plano" }).click();
  await expect(titulo(page)).toHaveText(/^Semana 1 de/);
  await semDefeito(page, "plano");
  await abas.getByRole("link", { name: "Edital" }).click();
  await expect(titulo(page)).toHaveText("Prefeitura Fictícia");
  await expect(main(page).getByText("informada por você")).toBeVisible();
  await expect(main(page)).not.toContainText(/não encontrad|página|null/);
  // A pilha ao lado repete os nomes só como desenho: o da lista é que abre.
  await main(page).getByRole("strong").filter({ hasText: /^Português$/ }).click();
  await expect(main(page).getByText("<b>Português três</b>")).toBeVisible();
  await semDefeito(page, "edital");
  expect(await page.evaluate(() => (window as { injetado?: unknown }).injetado)).toBeUndefined();

  // Outro aparelho, com a mesma conta.
  const outro = await browser.newContext({ baseURL: APP_COM_CONTAS });
  const la = await outro.newPage();
  await la.goto("/plano");
  await expect(la).toHaveURL("/entrar?volta=/plano");
  await la.getByLabel("E-mail").fill(email);
  await la.getByRole("textbox", { name: "Senha", exact: true }).fill(SENHA);
  await la.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(la).toHaveURL("/plano");
  await expect(titulo(la)).toHaveText(/^Semana 1 de/);
  await la.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Hoje" }).click();
  await expect(main(la).getByRole("heading", { name: /^Feitas, 1 de/ })).toBeVisible();
  await outro.close();
  expect(erros).toEqual([]);
});

test("conflito: a mesma resposta mudou em outro aparelho, e a pessoa decide", async ({ page, context }) => {
  await criarConta(context.request);
  const la = outroAparelho(context);
  const id = await la.criar(dados());
  await page.goto("/horas");
  await botao(page, "Pôr 30 minutos em Segunda").click();
  await la.mudar(id, (d) => ({ ...d, minutosPorDia: { ...d.minutosPorDia, seg: 240 } }));
  await botao(page, "Refazer o plano").click();
  await expect(alerta(page, "Este edital mudou em outro aparelho")).toContainText("não foi salva");
  await expect(alerta(page, "Este edital mudou")).toBeInViewport();
  await expect(page).toHaveURL("/horas");
  await expect(segunda(page), "o que a pessoa pôs continua na tela").toContainText("2h30");
  expect((await la.ver(id)).dados.minutosPorDia.seg, "o que veio de lá continua guardado").toBe(240);
  await semDefeito(page, "conflito nas horas");
  await botao(page, "Usar as horas do outro aparelho").click();
  await expect(segunda(page)).toContainText("4h");
  await botao(page, "Tirar 30 minutos de Segunda").click();
  await botao(page, "Refazer o plano").click();
  await expect(page).toHaveURL("/plano");
  expect((await la.ver(id)).dados.minutosPorDia.seg).toBe(210);
  expect(erros).toEqual([]);
});

test("conflito: matéria aberta não some, e mudança em outro lugar fica junto", async ({ page, context }) => {
  await criarConta(context.request);
  const la = outroAparelho(context);
  const id = await la.criar(dados());
  await page.goto("/conferir");
  const nome = main(page).getByRole("textbox", { name: "Matéria" });
  await botao(page, /^Direito/).click();
  await nome.fill("Direito Público");
  // Matéria diferente: as duas mudanças ficam, sem aviso.
  await la.mudar(id, (d) => ({ ...d, materias: d.materias.map((m) => (m.id === "m0" ? { ...m, nome: digitado("Redação") } : m)) }));
  await botao(page, "Salvar").click();
  await expect(botao(page, /^Direito Público/)).toBeFocused();
  await expect(botao(page, /^Redação/)).toBeVisible();
  // A mesma matéria, tirada lá: o que foi digitado continua, e salvar de novo a devolve.
  await botao(page, /^Direito Público/).click();
  await nome.fill("Direito Municipal");
  await la.mudar(id, (d) => ({ ...d, materias: d.materias.filter((m) => m.id === "m0") }));
  await botao(page, "Salvar").click();
  await expect(alerta(page, "Este edital mudou em outro aparelho")).toBeVisible();
  await expect(nome).toHaveValue("Direito Municipal");
  await botao(page, "Salvar").click();
  await expect(botao(page, /^Direito Municipal/)).toBeFocused();
  const { materias } = (await la.ver(id)).dados;
  expect(materias.map((m) => [m.id, m.nome.valor, m.assuntos.length])).toEqual([["m0", "Redação", 6], ["m1", "Direito Municipal", 6]]);
  expect(erros).toEqual([]);
});

test("sessão vencida: nada se perde, a pessoa entra em outra aba e salva", async ({ page, context }) => {
  const email = await criarConta(context.request);
  const la = outroAparelho(context);
  const id = await la.criar(dados());
  await page.goto("/horas");
  await botao(page, "Pôr 30 minutos em Segunda").click();
  await context.clearCookies({ name: "__Host-sessao" });
  await botao(page, "Refazer o plano").click();
  await expect(alerta(page, "Você saiu da conta")).toContainText("Esta mudança não foi salva.");
  await expect(segunda(page)).toContainText("2h30");
  await semDefeito(page, "sessão vencida");
  const [aba] = await Promise.all([context.waitForEvent("page"), elo(page, "Entrar em outra aba").click()]);
  await expect(aba).toHaveURL("/entrar?volta=/horas");
  await aba.getByLabel("E-mail").fill(email);
  await aba.getByRole("textbox", { name: "Senha", exact: true }).fill(SENHA);
  await aba.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(titulo(aba)).toHaveText(/Quanto tempo/);
  await aba.close();
  await botao(page, "Refazer o plano").click();
  await expect(page).toHaveURL("/plano");
  expect((await la.ver(id)).dados.minutosPorDia.seg).toBe(150);
  // Marcar com a sessão vencida: a tarefa continua aberta. Abrir uma tela manda entrar.
  await page.goto("/hoje");
  await expect(botao(page, "Marcar como feita")).toBeVisible();
  await context.clearCookies({ name: "__Host-sessao" });
  await botao(page, "Marcar como feita").click();
  await expect(alerta(page, "Você saiu da conta")).toBeVisible();
  await expect(main(page).getByRole("heading", { name: /^Feitas/ })).toHaveCount(0);
  await page.reload();
  await expect(page).toHaveURL("/entrar?volta=/hoje");
  expect(erros).toEqual([]);
});

test("recarregar muitas vezes sem esperar não atrapalha abrir a tela depois", async ({ page, context }) => {
  await criarConta(context.request);
  await outroAparelho(context).criar(dados());
  for (let i = 0; i < 25; i++) {
    await Promise.all([page.waitForRequest((r) => /\/api\/(plano|editais)/.test(r.url())), page.goto("/hoje", { waitUntil: "commit" })]);
    await page.waitForTimeout(i % 8);
    await page.goto("about:blank");
  }
  await page.goto("/hoje");
  await expect(botao(page, "Marcar como feita")).toBeVisible();
  await botao(page, "Marcar como feita").click();
  await expect(main(page).getByRole("heading", { name: /^Feitas/ })).toBeVisible();
  expect(erros).toEqual([]);
});

test("sair em uma aba tira os dados da conta das outras, na hora", async ({ page, context }) => {
  await criarConta(context.request);
  await outroAparelho(context).criar(dados());
  const noTopo = { "/hoje": "Marcar como feita", "/horas": "Refazer o plano", "/conta": "Sair deste aparelho" };
  const outras: { aba: Page; caminho: string }[] = [];
  for (const [caminho, algo] of Object.entries(noTopo)) {
    const aba = await context.newPage();
    await aba.goto(caminho);
    await expect(botao(aba, algo)).toBeVisible();
    outras.push({ aba, caminho });
  }
  await page.goto("/conta");
  await botao(page, "Sair deste aparelho").click();
  await expect(page).toHaveURL("/");
  for (const { aba, caminho } of outras) {
    await expect(aba).toHaveURL(`/entrar?volta=${caminho}`);
    await expect(titulo(aba)).toHaveText("Entrar");
  }
  expect(erros).toEqual([]);
});

test("se outra pessoa entra em outra aba, a tela aberta não mostra mais os dados de antes", async ({ page, context, browser }) => {
  await criarConta(context.request);
  await outroAparelho(context).criar(dados());
  const novo = await browser.newContext({ baseURL: APP_COM_CONTAS });
  const outraPessoa = await criarConta(novo.request);
  await novo.close();
  const conta = await context.newPage();
  await conta.goto("/conta");
  await page.goto("/hoje");
  await expect(botao(page, "Marcar como feita")).toBeVisible();
  await context.clearCookies({ name: "__Host-sessao" });
  const aba = await context.newPage();
  await aba.goto("/entrar");
  await aba.getByLabel("E-mail").fill(outraPessoa);
  await aba.getByRole("textbox", { name: "Senha", exact: true }).fill(SENHA);
  await aba.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(aba).toHaveURL("/hoje");
  await expect(botao(page, "Marcar como feita")).toHaveCount(0);
  await expect(page.getByText("Assunto 1")).toHaveCount(0);
  await expect(conta.getByText(outraPessoa)).toBeVisible();
  expect(erros).toEqual([]);
});

test("rede caída: avisa, mantém e deixa tentar de novo", async ({ page, context }) => {
  await criarConta(context.request);
  await outroAparelho(context).criar(dados());
  await page.goto("/hoje");
  await expect(botao(page, "Marcar como feita")).toBeVisible();
  await context.setOffline(true);
  await botao(page, "Marcar como feita").click();
  await expect(alerta(page, "Não deu para salvar")).toContainText("Confira a internet");
  await expect(main(page).getByRole("heading", { name: /^Feitas/ })).toHaveCount(0);
  await context.setOffline(false);
  await botao(page, "Tentar de novo").click();
  await expect(main(page).getByRole("heading", { name: /^Feitas, 1 de/ })).toBeVisible();
  await expect(main(page).getByRole("alert")).toHaveCount(0);
  // A tela abre, e só os dados não chegam.
  await page.route("**/api/editais", (rota) => rota.abort());
  await page.reload();
  await expect(main(page).getByRole("alert")).toContainText("Seu plano e seu progresso estão salvos. Confira a internet e tente de novo.");
  await page.unroute("**/api/editais");
  await botao(page, "Tentar de novo").click();
  await expect(main(page).getByRole("heading", { name: /^Feitas, 1 de/ })).toBeVisible();
});

test("não cabe: a pessoa fica com o mais importante, e mudar as horas mostra o que mudou", async ({ page, context }) => {
  await criarConta(context.request);
  await outroAparelho(context).criar(dados(60, 30));
  await page.goto("/plano-pronto");
  await expect(page).toHaveURL("/nao-cabe");
  await expect(titulo(page)).toHaveText(/^Não cabe tudo até/);
  await semDefeito(page, "não cabe");
  await botao(page, "Seguir com o mais importante").click();
  await expect(page).toHaveURL("/hoje");
  await page.goto("/plano");
  await expect(main(page).getByText(/^Você ficou com o mais importante/)).toBeVisible();
  await elo(page, "Mudar minhas horas").click();
  await botao(page, "Pôr 30 minutos em Sábado").click();
  await botao(page, "Refazer o plano").click();
  await expect(page).toHaveURL("/plano");
  await elo(page, "Ver o que mudou").click();
  await expect(titulo(page)).toHaveText("O plano foi refeito");
  await semDefeito(page, "o que mudou");
  expect(erros).toEqual([]);
});

test("vários editais: abrir outro, apagar com confirmação e lidar com o que sumiu", async ({ page, context }) => {
  await criarConta(context.request);
  const la = outroAparelho(context);
  const primeiro = await la.criar(dados());
  await la.criar({ ...dados(), cargo: { ...dados().cargo, nome: digitado("Segundo Cargo") } }, false);
  await page.goto("/edital");
  const item = (nome: string) => main(page).getByRole("listitem").filter({ hasText: nome }).filter({ has: page.getByRole("button", { name: /^Apagar/ }) });
  await expect(item("Cargo Fictício")).toContainText("Aberto agora");
  await expect(item("Segundo Cargo")).toContainText("Plano ainda não montado");
  await semDefeito(page, "lista de editais");
  await botao(page, "Abrir Segundo Cargo, Órgão Fictício").click();
  await expect(page).toHaveURL("/conferir");
  await expect(main(page).getByText("Segundo Cargo, Órgão Fictício")).toBeVisible();
  await page.goto("/edital");
  await botao(page, "Apagar Segundo Cargo, Órgão Fictício").click();
  await expect(main(page).getByText("Apagar este edital?")).toBeVisible();
  await semDefeito(page, "confirmar apagar");
  await botao(page, "Não apagar").click();
  await expect(botao(page, "Apagar Segundo Cargo, Órgão Fictício")).toBeFocused();
  await page.keyboard.press("Enter");
  await botao(page, "Apagar para sempre").click();
  await expect(titulo(page), "abriu o que sobrou").toHaveText("Órgão Fictício");
  await expect(titulo(page)).toBeFocused();
  expect((await la.lista()).map((e) => e.id)).toEqual([primeiro]);
  // Apagado em outro aparelho, com a tela aberta.
  await page.goto("/horas");
  await botao(page, "Pôr 30 minutos em Segunda").click();
  await la.apagar(primeiro);
  await botao(page, "Refazer o plano").click();
  await expect(alerta(page, "Este edital não existe mais")).toBeVisible();
  await elo(page, "Ver seus editais").click();
  await expect(main(page).getByRole("heading", { name: "Você ainda não tem um plano" })).toBeVisible();
  expect(erros).toEqual([]);
});

test("conta: baixar os dados e excluir com a senha", async ({ page, context }) => {
  const email = await criarConta(context.request);
  await outroAparelho(context).criar(dados());
  await page.goto("/conta");
  const [arquivo] = await Promise.all([page.waitForEvent("download"), botao(page, "Baixar meus dados").click()]);
  expect(arquivo.suggestedFilename()).toBe("meus-dados.json");
  const baixado = JSON.parse(await readFile(await arquivo.path(), "utf8")) as { conta: { email: string }; editais: { dados: Dados }[] };
  expect([baixado.conta.email, baixado.editais[0]?.dados.cargo.nome.valor]).toEqual([email, "Cargo Fictício"]);
  await expect(main(page).getByText("O arquivo se chama meus-dados.json.")).toBeVisible();

  await main(page).getByText("Quero excluir minha conta").click();
  await expect(main(page).getByText(/apagados na hora, sem volta/)).toBeVisible();
  const senha = main(page).getByRole("textbox", { name: "Digite sua senha para confirmar" });
  await botao(page, "Excluir minha conta para sempre").click();
  await expect(senha).toBeFocused();
  await senha.fill("não é a minha senha");
  await botao(page, "Excluir minha conta para sempre").click();
  await expect(senha).toHaveAccessibleDescription(/não é a sua senha atual/);
  await semDefeito(page, "excluir com erro");
  await senha.fill(SENHA);
  await botao(page, "Excluir minha conta para sempre").click();
  await expect(titulo(page)).toHaveText("Conta excluída");
  await expect(titulo(page)).toBeFocused();
  await semDefeito(page, "conta excluída");
  await page.goto("/hoje");
  await expect(page).toHaveURL("/entrar?volta=/hoje");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("textbox", { name: "Senha", exact: true }).fill(SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(alerta(page, "E-mail e senha não conferem")).toBeVisible();
  expect(erros).toEqual([]);
});

test("só com o teclado dá para digitar o edital e marcar uma tarefa", async ({ page, context }) => {
  await criarConta(context.request);
  const ate = async (alvo: ReturnType<typeof botao>) => {
    await expect(alvo).toBeVisible();
    for (let i = 0; i < 60 && !(await alvo.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(alvo).toBeFocused();
    await expect(alvo).toBeInViewport({ ratio: 1 });
  };
  await page.goto("/enviar");
  await ate(elo(page, "Digitar os dados"));
  await page.keyboard.press("Enter");
  await ate(main(page).getByLabel("Nome do cargo"));
  await page.keyboard.type("Cargo");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/conferir");
  await ate(botao(page, "Adicionar a primeira matéria"));
  await page.keyboard.press("Enter");
  await expect(main(page).getByRole("textbox", { name: "Matéria" })).toBeFocused();
  await page.keyboard.type("Português");
  await ate(main(page).getByLabel("Assuntos, um por linha"));
  await page.keyboard.type("Crase");
  await ate(botao(page, "Salvar"));
  await page.keyboard.press("Enter");
  await expect(botao(page, /^Português/)).toBeFocused();

  await outroAparelho(context).criar(dados());
  await page.evaluate(() => localStorage.clear());
  await page.goto("/hoje");
  await ate(botao(page, "Marcar como feita"));
  await page.keyboard.press("Space");
  await expect(main(page).getByRole("heading", { name: /^Feitas, 1 de/ })).toBeVisible();
});

test("abrir a exclusão antes de o JavaScript chegar já mostra o formulário depois", async ({ page, context }) => {
  await criarConta(context.request);
  let liberar = () => {};
  const chegou = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/_next/static/**/*.js", async (rota) => {
    await chegou;
    await rota.continue();
  });
  await page.goto("/conta", { waitUntil: "commit" });
  await main(page).getByText("Quero excluir minha conta").click();
  await expect(main(page).getByLabel("Digite sua senha para confirmar")).toHaveCount(0);
  liberar();
  await expect(main(page).getByRole("textbox", { name: "Digite sua senha para confirmar" })).toBeVisible();
  expect(erros).toEqual([]);
});
