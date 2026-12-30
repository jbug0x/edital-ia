import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { Leitor } from "./leitor.ts";
import { criarPdf, desenharTexto, type Pagina } from "./pdf.ts";

vi.setConfig({ testTimeout: 15_000 });

const LIMITE_MB = 1;
const LIMITE_PAGINAS = 12;
let leitor: Leitor;

beforeAll(async () => {
  leitor = await Leitor.subir({ LIMITE_MB: String(LIMITE_MB), LIMITE_PAGINAS: String(LIMITE_PAGINAS), TEMPO_LIMITE_S: "20" });
});
afterEach(() => leitor.semSobras());
afterAll(() => leitor.encerrar());

const frase = (n: number) => `Esta é a página técnica de número ${n}, com texto digital.`;
/** Texto de sobra para dispensar o OCR, que é a parte lenta. */
const digital = (n: number): Pagina => ({ linhas: Array<string>(8).fill(frase(n)) });
const DOIS = criarPdf([digital(1), digital(2)]);

interface Extracao {
  totalPaginas: number;
  paginas: { numero: number; origem: string; texto: string }[];
}

async function extrair(paginas: Pagina[]): Promise<Extracao> {
  const { status, corpo } = await leitor.extrair(criarPdf(paginas));
  expect({ status, corpo }).toMatchObject({ status: 200 });
  return corpo as Extracao;
}

describe("POST /extrair", () => {
  test("lê texto, imagem, página mista e página vazia, na ordem", async () => {
    const { totalPaginas, paginas } = await extrair([
      digital(1),
      { imagem: desenharTexto(["PAGINA EM IMAGEM"]) },
      {},
      { ...digital(4), imagem: desenharTexto(["LEITURA"], 3) },
    ]);
    expect(totalPaginas).toBe(4);
    expect(paginas.map((p) => [p.numero, p.origem])).toEqual([[1, "texto"], [2, "ocr"], [3, "vazia"], [4, "texto"]]);
    expect(paginas[0]?.texto).toContain(frase(1));
    expect(paginas[1]?.texto).toMatch(/PAGINA\s+EM\s+IMAGEM/);
    expect(paginas[2]?.texto.trim()).toBe("");
    expect(paginas[3]?.texto).toContain(frase(4));
    for (const pagina of paginas) expect(Object.keys(pagina).sort()).toEqual(["numero", "origem", "texto"]);
  });

  test("com ocr=0, lê o PDF digital e avisa quando há página em imagem", async () => {
    expect(await leitor.enviar("/extrair?ocr=0", DOIS)).toMatchObject({ status: 200, corpo: { totalPaginas: 2 } });
    const comImagem = criarPdf([digital(1), { imagem: desenharTexto(["PAGINA EM IMAGEM"]) }]);
    expect(await leitor.enviar("/extrair?ocr=0", comImagem)).toMatchObject({ status: 422, corpo: { erro: "precisa_de_ocr" } });
    for (const consulta of ["ocr=1", "ocr=", "ocr=0&ocr=0"]) {
      expect(await leitor.enviar(`/extrair?${consulta}`, DOIS), consulta).toMatchObject({ status: 400, corpo: { erro: "pedido_invalido" } });
    }
  });

  test("página digitalizada com só um rodapé digital passa por OCR", async () => {
    const { paginas } = await extrair([{ imagem: desenharTexto(["PAGINA EM IMAGEM"]), linhas: ["Folha 1"] }]);
    expect(paginas[0]?.origem).toBe("ocr");
    expect(paginas[0]?.texto).toMatch(/PAGINA\s+EM\s+IMAGEM/);
  });

  test("página digitalizada com carimbo digital longo não perde o conteúdo", async () => {
    const carimbo = "Carimbo tecnico de assinatura, codigo de verificacao 0000 0000 0000";
    const { paginas } = await extrair([{ imagem: desenharTexto(["PAGINA EM IMAGEM"]), altura: 300, linhas: Array<string>(4).fill(carimbo) }]);
    expect(paginas[0]?.texto).toMatch(/PAGINA\s+EM\s+IMAGEM/);
  });

  test("mantém número e ordem quando há mais de 9 páginas", async () => {
    const { totalPaginas, paginas } = await extrair(Array.from({ length: LIMITE_PAGINAS }, (_, i) => digital(i + 1)));
    expect(totalPaginas).toBe(LIMITE_PAGINAS);
    expect(paginas.map((p) => p.numero)).toEqual(Array.from({ length: LIMITE_PAGINAS }, (_, i) => i + 1));
    for (const { numero, texto } of paginas) expect(texto).toContain(frase(numero));
  });

  test("preserva acentos e símbolos do português", async () => {
    const linha = "Seção: ação, órgão, conteúdo, ÀÁÂÃÉÊÍÓÔÕÚÜÇ, àáâãéêíóôõúüç, 1º, 2ª, § 3º (parênteses)";
    const { paginas } = await extrair([{ linhas: [linha], largura: 600 }]);
    expect(paginas[0]?.texto).toContain(linha);
  });

  test("lê PDF que só restringe impressão e cópia, sem senha para abrir", async () => {
    const { status, corpo } = await leitor.extrair(criarPdf([digital(1)], { cifrado: true }));
    expect({ status, corpo }).toMatchObject({ status: 200, corpo: { totalPaginas: 1, paginas: [{ origem: "texto" }] } });
  });
});

/** Largura e altura de um JPEG, lidas do marcador SOF. */
function tamanhoDoJpeg(jpeg: Buffer): [number, number] {
  expect(jpeg.subarray(0, 3).toString("hex")).toBe("ffd8ff");
  for (let i = 2; i < jpeg.length; i += 2 + jpeg.readUInt16BE(i + 2)) {
    if ([0xc0, 0xc1, 0xc2].includes(jpeg[i + 1] ?? 0)) return [jpeg.readUInt16BE(i + 7), jpeg.readUInt16BE(i + 5)];
  }
  throw new Error("JPEG sem dimensões");
}

describe("POST /paginas", () => {
  // Cada página tem uma largura diferente: é assim que a imagem prova de que página ela é.
  const larguras = Array.from({ length: 11 }, (_, i) => 200 + i * 50);
  const pdf = criarPdf(larguras.map((largura) => ({ largura, altura: 200, linhas: ["pagina"] })));

  test.each([["1"], ["11"], ["1,5"], ["10,2"], ["1,2,3,4,5,6,7,8,9,10"]])("devolve as páginas %s", async (numeros) => {
    const { status, corpo } = await leitor.enviar(`/paginas?numeros=${numeros}`, pdf);
    expect(status).toBe(200);
    const { imagens } = corpo as { imagens: { numero: number; tipo: string; base64: string }[] };
    const crescente = (a: number, b: number) => a - b;
    expect(imagens.map((i) => i.numero).sort(crescente)).toEqual(numeros.split(",").map(Number).sort(crescente));
    for (const { numero, tipo, base64 } of imagens) {
      expect(tipo).toBe("image/jpeg");
      const [largura, altura] = tamanhoDoJpeg(Buffer.from(base64, "base64"));
      expect(largura / altura).toBeCloseTo((larguras[numero - 1] ?? 0) / 200, 1);
    }
  });

  test("mostra o texto mesmo quando o PDF não embute a fonte", async () => {
    // Sem fonte instalada, a página sai em branco e a pessoa não consegue conferir a origem do dado.
    const { corpo } = await leitor.enviar("/paginas?numeros=1,2", criarPdf([digital(1), {}]));
    const [comTexto = 0, emBranco = 0] = (corpo as { imagens: { base64: string }[] }).imagens.map((i) => i.base64.length);
    expect(comTexto).toBeGreaterThan(emBranco * 3);
  });

  test("número repetido não gera a mesma imagem duas vezes", async () => {
    const { status, corpo } = await leitor.enviar("/paginas?numeros=2,2,2", pdf);
    // O contrato não diz se é recusa ou se junta. Gerar repetido é o único resultado errado.
    if (status === 200) expect((corpo as { imagens: { numero: number }[] }).imagens.map((i) => i.numero)).toEqual([2]);
    else expect({ status, corpo }).toEqual({ status: 400, corpo: { erro: "pedido_invalido" } });
  });

  test.each([
    ["fora do intervalo", "?numeros=12"],
    ["uma válida e outra fora", "?numeros=1,12"],
    ["zero", "?numeros=0"],
    ["negativo", "?numeros=-1"],
    ["mais de 10", "?numeros=1,2,3,4,5,6,7,8,9,10,11"],
    ["sem parâmetro", ""],
    ["vazio", "?numeros="],
    ["vírgula sobrando", "?numeros=1,,2"],
    ["decimal", "?numeros=1.5"],
    ["exponencial", "?numeros=1e1"],
    ["hexadecimal", "?numeros=0x1"],
    ["texto", "?numeros=um"],
    ["enorme", `?numeros=${"9".repeat(400)}`],
  ])("recusa número %s", async (_nome, consulta) => {
    const { status, corpo } = await leitor.enviar(`/paginas${consulta}`, pdf);
    expect({ status, corpo }).toEqual({ status: 400, corpo: { erro: "pedido_invalido" } });
  });
});

describe("recusas", () => {
  const MB = 1024 * 1024;
  const casos: [string, Buffer, number, string][] = [
    ["texto comum", Buffer.from("isto não é um PDF ".repeat(50)), 415, "nao_e_pdf"],
    ["imagem PNG", Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(500)]), 415, "nao_e_pdf"],
    ["PDF cortado no começo", DOIS.subarray(0, 40), 422, "corrompido"],
    ["só a assinatura", Buffer.from("%PDF-1.7\n"), 422, "corrompido"],
    ["PDF com senha para abrir", criarPdf([digital(1)], { senhaDeAbertura: "senha" }), 422, "protegido_por_senha"],
    ["páginas demais", criarPdf(Array.from({ length: LIMITE_PAGINAS + 1 }, (_, i) => digital(i + 1))), 422, "paginas_demais"],
    ["acima do tamanho", Buffer.concat([DOIS, Buffer.alloc(LIMITE_MB * MB)]), 413, "grande_demais"],
  ];

  test.each(["/extrair", "/paginas?numeros=1"].flatMap((rota) => casos.map(([nome, ...resto]) => [rota, nome, ...resto] as const)))(
    "%s recusa %s",
    async (rota, _nome, pdf, status, erro) => {
      expect(await leitor.enviar(rota, pdf)).toMatchObject({ status, corpo: { erro } });
    },
  );

  test.each(["/extrair", "/paginas?numeros=1"])("%s recusa corpo vazio", async (rota) => {
    const { status, corpo } = await leitor.enviar(rota, Buffer.alloc(0));
    expect([
      { status: 400, corpo: { erro: "pedido_invalido" } },
      { status: 415, corpo: { erro: "nao_e_pdf" } },
    ]).toContainEqual({ status, corpo });
  });

  test("PDF cortado ao meio não vira resultado completo", async () => {
    const { status, corpo } = await leitor.extrair(DOIS.subarray(0, DOIS.length / 2));
    // O poppler reconstrói parte de alguns arquivos. O que não pode é inventar página.
    if (status === 200) expect((corpo as Extracao).totalPaginas).toBeLessThanOrEqual(2);
    else expect({ status, corpo }).toEqual({ status: 422, corpo: { erro: "corrompido" } });
  });

  test("com Content-Length acima do limite, recusa antes de receber o corpo", async () => {
    const { pedido, resposta } = leitor.abrir("/extrair", { "content-length": 40 * MB });
    pedido.flushHeaders();
    expect(await resposta).toMatchObject({ status: 413, corpo: { erro: "grande_demais" } });
    pedido.destroy();
  });

  test("sem Content-Length, corta durante o recebimento", async () => {
    const { pedido, resposta } = leitor.abrir("/extrair", { "transfer-encoding": "chunked" });
    let terminou = false;
    void resposta.finally(() => (terminou = true)).catch(() => undefined);
    let enviados = 0;
    pedido.write("%PDF-1.7\n");
    while (!terminou && enviados < 200) {
      enviados++;
      if (!pedido.write(Buffer.alloc(MB))) await Promise.race([new Promise((ok) => pedido.once("drain", ok)), resposta.catch(() => undefined)]);
      await new Promise((ok) => setTimeout(ok, 5));
    }
    expect(await resposta).toMatchObject({ status: 413, corpo: { erro: "grande_demais" } });
    // Folga para o que já estava nos buffers do sistema.
    expect(enviados).toBeLessThan(30);
    pedido.destroy();
  });

  test("aceita PDF sem Content-Length dentro do limite", async () => {
    expect(await leitor.enviar("/extrair", DOIS, true)).toMatchObject({ status: 200, corpo: { totalPaginas: 2 } });
  });

  test("continua saudável depois de todas as recusas", async () => {
    expect(await leitor.saude()).toBe(200);
    expect((await leitor.extrair(DOIS)).status).toBe(200);
  });
});
