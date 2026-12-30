import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { type APIRequestContext, type APIResponse, expect, test } from "@playwright/test";
import { criarPdf, fluxo } from "../../apps/leitor/testes/pdf.ts";
import { APP_COM_CONTAS, APP_SEM_BANCO, PASTA_DOS_PDFS } from "../ambiente.ts";
import { criarConta, zerarLimitesDoEndereco } from "../contas.ts";
import { descerLeitura, digitalizada, FRASE, saidaDaLeitura, SEM_LEITOR, semLeitor, subirLeitura } from "../leitura.ts";

/* O caminho inteiro do PDF, sem nada de mentira: app do build de produção, fila, worker e leitor com poppler e tesseract. */
test.describe.configure({ mode: "serial" });
test.use({ baseURL: APP_COM_CONTAS });

test.beforeEach(() => zerarLimitesDoEndereco());
test.afterAll(descerLeitura);

const enviar = (pedidos: APIRequestContext, pdf: Buffer, headers: Record<string, string> = {}): Promise<APIResponse> =>
  pedidos.post("/api/editais/pdf", { data: pdf, headers: { Origin: APP_COM_CONTAS, "Content-Type": "application/pdf", ...headers } });
async function enviado(pedidos: APIRequestContext, pdf: Buffer): Promise<string> {
  const resposta = await enviar(pedidos, pdf);
  expect(resposta.status(), await resposta.text()).toBe(202);
  return ((await resposta.json()) as { id: string }).id;
}
const leitura = async (pedidos: APIRequestContext, id: string) => (await pedidos.get(`/api/editais/${id}/leitura`)).json() as Promise<{ etapa: string }>;
async function esperarFim(pedidos: APIRequestContext, id: string) {
  await expect.poll(async () => (await leitura(pedidos, id)).etapa, { message: "fim da leitura", timeout: 60_000, intervals: [500] }).toMatch(/pronta|falhou/);
  return leitura(pedidos, id);
}
const arquivos = () => readdir(PASTA_DOS_PDFS);

test("recusa o que não é PDF e não deixa arquivo; desligado, responde 404", async ({ request }) => {
  await criarConta(request);
  expect((await enviar(request, Buffer.from("PK\u0003\u0004 não é PDF"))).status()).toBe(415);
  expect((await enviar(request, Buffer.alloc(0))).status()).toBe(415);
  expect((await enviar(request, Buffer.from("%PDF-1.7"), { Origin: "https://outro.test" })).status()).toBe(403);
  expect(await arquivos()).toEqual([]);
  const desligado = await request.post(`${APP_SEM_BANCO}/api/editais/pdf`, { data: Buffer.from("%PDF-1.7"), headers: { "Content-Type": "application/pdf" } });
  expect(desligado.status()).toBe(404);
});

test("um PDF de 40 MB chega inteiro, e depois é lido, com texto e com OCR", async ({ request, browser }) => {
  test.skip(semLeitor, SEM_LEITOR);
  test.setTimeout(120_000);
  await criarConta(request);
  const grande = criarPdf([{ linhas: [FRASE] }, digitalizada], { objetos: [fluxo("", Buffer.alloc(40 * 1024 * 1024, 7))] });
  // O worker ainda não subiu: dá para olhar o arquivo e a fila.
  const id = await enviado(request, grande);
  expect(await arquivos()).toEqual([`${id}.pdf`]);
  const sha256 = (dados: Buffer) => createHash("sha256").update(dados).digest("hex");
  expect(sha256(await readFile(`${PASTA_DOS_PDFS}/${id}.pdf`))).toBe(sha256(grande));
  expect(await leitura(request, id)).toEqual({ etapa: "fila" });
  expect((await enviar(request, grande)).status()).toBe(409);

  await subirLeitura();

  expect(await esperarFim(request, id)).toEqual({ etapa: "pronta", paginas: 2 });
  await expect.poll(arquivos).toEqual([]);
  const guardado = JSON.parse(await (await request.get("/api/conta/exportar")).text()) as { editais: { id: string; paginas: { numero: number; origem: string; texto: string }[] }[] };
  const paginas = guardado.editais.find((e) => e.id === id)?.paginas;
  expect(paginas?.map((p) => [p.numero, p.origem])).toEqual([[1, "texto"], [2, "ocr"]]);
  expect(paginas?.[0]?.texto).toContain(FRASE);
  expect(paginas?.[1]?.texto).toMatch(/PROVA|MATERIA|EXAME|PONTO/);

  // Outra conta, com o id na mão.
  const outra = await browser.newContext({ baseURL: APP_COM_CONTAS });
  await criarConta(outra.request);
  expect((await outra.request.get(`/api/editais/${id}/leitura`)).status()).toBe(404);
  expect((await outra.request.delete(`/api/editais/${id}`, { headers: { Origin: APP_COM_CONTAS } })).status()).toBe(404);
  await outra.close();
  expect(saidaDaLeitura()).toMatch(/pronta, 2 páginas/);
  expect(saidaDaLeitura()).not.toContain(FRASE);
});

test("PDF com senha, corrompido e com páginas demais dizem o motivo e somem", async ({ request }) => {
  test.skip(semLeitor, SEM_LEITOR);
  test.setTimeout(120_000);
  await criarConta(request);
  for (const [codigo, pdf] of [
    ["protegido_por_senha", criarPdf([{ linhas: [FRASE] }], { senhaDeAbertura: "segredo" })],
    ["corrompido", Buffer.from("%PDF-1.7 isto não tem mais nada")],
    ["paginas_demais", criarPdf(Array.from({ length: 301 }, () => ({ linhas: [FRASE] })))],
  ] as const) {
    expect(await esperarFim(request, await enviado(request, pdf)), codigo).toEqual({ etapa: "falhou", codigo });
    await expect.poll(arquivos).toEqual([]);
  }
});

test("cancelar durante a leitura apaga tudo e solta o leitor para o próximo", async ({ request }) => {
  test.skip(semLeitor, SEM_LEITOR);
  test.setTimeout(120_000);
  await criarConta(request);
  const demorado = await enviado(request, criarPdf(Array.from({ length: 40 }, () => digitalizada)));
  await expect.poll(() => leitura(request, demorado), { timeout: 20_000, intervals: [100] }).toEqual({ etapa: "lendo" });
  expect((await request.delete(`/api/editais/${demorado}`, { headers: { Origin: APP_COM_CONTAS } })).status()).toBe(204);
  expect(await arquivos()).toEqual([]);
  expect((await request.get(`/api/editais/${demorado}/leitura`)).status()).toBe(404);
  expect(await esperarFim(request, await enviado(request, criarPdf([{ linhas: [FRASE] }])))).toEqual({ etapa: "pronta", paginas: 1 });
});
