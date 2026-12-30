import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";
import { criarPdf, desenharTexto, type Pagina, type Opcoes } from "../testes/pdf.ts";
import { extrairPaginas, inspecionar, NAO_LIDAS_MAXIMO, type OpcoesDeOcr, type Trabalho } from "./pdf.ts";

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

const extrair = async (limite = 10, mais: Partial<OpcoesDeOcr> = {}) =>
  extrairPaginas(trabalho, await inspecionar(trabalho, 10), { limite, paginaMs: 60_000, totalMs: 60_000, permitido: true, ...mais });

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

const IMAGEM = desenharTexto(["TEXTO EM IMAGEM"]);
const DIGITAL = Array<string>(8).fill("Frase digital de teste, com letras de sobra para dispensar o OCR.");

// Com 1 ms, nenhum programa termina a tempo em nenhuma máquina.
test.each<[string, Partial<OpcoesDeOcr>]>([["da página", { paginaMs: 1 }], ["de todas juntas", { totalMs: 1 }]])(
  "acabou o prazo %s: a página fica como não lida, só com o texto digital que ela tinha",
  async (_caso, prazo) => {
    gravar([{ linhas: DIGITAL }, { imagem: IMAGEM }, { imagem: IMAGEM, linhas: ["Carimbo de teste"] }]);
    expect(await extrair(10, prazo)).toEqual([
      { numero: 1, origem: "texto", texto: expect.stringContaining("Frase digital") },
      { numero: 2, origem: "nao_lida", texto: "" },
      { numero: 3, origem: "nao_lida", texto: expect.stringMatching(/^\s*Carimbo de teste$/) },
    ]);
  },
);

test("páginas não lidas demais fazem a leitura inteira falhar", async () => {
  const paginas = (n: number) => Array.from({ length: n }, () => ({ imagem: IMAGEM }));
  gravar(paginas(NAO_LIDAS_MAXIMO));
  expect((await extrair(10, { paginaMs: 1 })).map((p) => p.origem)).toEqual(Array(NAO_LIDAS_MAXIMO).fill("nao_lida"));
  gravar(paginas(NAO_LIDAS_MAXIMO + 1));
  await expect(extrair(10, { paginaMs: 1 })).rejects.toThrow("tempo_esgotado");
});

test("sem permissão para o OCR, avisa que precisa dele, e o PDF digital é lido", async () => {
  gravar([{ linhas: DIGITAL }, { imagem: IMAGEM }]);
  await expect(extrair(10, { permitido: false })).rejects.toThrow("precisa_de_ocr");
  // Acima do limite, a recusa vale logo: esperar a segunda passagem não mudaria nada.
  await expect(extrair(0, { permitido: false })).rejects.toThrow("ocr_demais");
  gravar([{ linhas: DIGITAL }]);
  expect(await extrair(10, { permitido: false })).toHaveLength(1);
});
