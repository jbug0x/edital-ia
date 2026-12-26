import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { criarPdf, desenharTexto, type Pagina, type Opcoes } from "../testes/pdf.ts";
import { extrairPaginas, inspecionar, type Trabalho } from "./pdf.ts";

beforeAll(() => {
  const ausentes = ["pdfinfo", "pdfimages", "pdftotext", "pdftoppm", "tesseract"].filter((p) => spawnSync(p, ["-v"]).error);
  if (ausentes.length > 0) throw new Error(`Instale poppler e tesseract para este teste. Faltam: ${ausentes.join(", ")}`);
  const idiomas = spawnSync("tesseract", ["--list-langs"], { encoding: "utf8" }).stdout;
  if (!/^por$/m.test(idiomas)) throw new Error("Instale o idioma português do tesseract (tesseract-ocr-data-por)");
});

let trabalho: Trabalho;
beforeEach(() => {
  const pasta = mkdtempSync(join(tmpdir(), "teste-pdf-"));
  trabalho = { pasta, pdf: join(pasta, "entrada.pdf"), sinal: new AbortController().signal };
});
afterEach(() => rmSync(trabalho.pasta, { recursive: true, force: true }));

const gravar = (paginas: Pagina[], opcoes?: Opcoes) => writeFileSync(trabalho.pdf, criarPdf(paginas, opcoes));

test("título com quebra de linha não engana a contagem de páginas", async () => {
  const pdf = criarPdf([{}, {}], { objetos: ["<< /Title (x\\nPages:           1) >>"] }).toString("latin1");
  writeFileSync(trabalho.pdf, pdf.replace("/Root 1 0 R", "/Root 1 0 R /Info 5 0 R"), "latin1");
  expect((await inspecionar(trabalho, 10)).total).toBe(2);
});

const extrair = async (limiteOcr = 10) => extrairPaginas(trabalho, await inspecionar(trabalho, 10), limiteOcr);

test("página digitalizada com carimbo digital de assinatura passa por OCR", async () => {
  const imagem = desenharTexto(Array<string>(12).fill("TEXTO EM IMAGEM PARA LEITURA"));
  const carimbo = "Documento de teste assinado digitalmente por pessoa ficticia. Codigo 0123456789.";
  gravar([{ imagem, largura: 600, altura: 420, linhas: Array<string>(3).fill(carimbo) }]);
  const [pagina] = await extrair();
  expect(pagina?.texto).toContain(carimbo);
  expect(pagina?.origem).toBe("ocr");
  expect(pagina?.texto).toMatch(/TEXTO[^]+IMAGEM[^]+LEITURA/);
});

test("página curta sem imagem fica com o texto original", async () => {
  gravar([{ linhas: ["Capa de teste"] }]);
  expect(await extrair()).toEqual([{ numero: 1, origem: "texto", texto: expect.stringContaining("Capa de teste") }]);
});

test("recusa logo de início quando há páginas em imagem demais", async () => {
  const imagem = desenharTexto(["TEXTO EM IMAGEM"]);
  gravar([{ imagem }, { imagem }, { imagem }]);
  await expect(extrair(2)).rejects.toThrow("ocr_demais");
  expect(await extrair(3)).toHaveLength(3);
});
