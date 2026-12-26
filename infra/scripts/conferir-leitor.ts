// Confere o leitor dentro da imagem final, de fora, como o worker faria. Cria os próprios PDFs.
//   node infra/scripts/conferir-leitor.ts [http://localhost:4000]
import { strict as assert } from "node:assert";

const base = process.argv[2] ?? "http://localhost:4000";
const FRASE = "A prova objetiva vale sessenta pontos";

/** PDF de uma página. `recurso` é o objeto 5: uma fonte ou uma imagem. */
function criarPdf(recursos: string, conteudo: string, recurso: Buffer): Buffer {
  const objetos = [
    Buffer.from("<</Type/Catalog/Pages 2 0 R>>"),
    Buffer.from("<</Type/Pages/Kids[3 0 R]/Count 1>>"),
    Buffer.from(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<<${recursos}>>/Contents 4 0 R>>`),
    Buffer.from(`<</Length ${conteudo.length}>>stream\n${conteudo}\nendstream`),
    recurso,
  ];
  const cabecalho = Buffer.from("%PDF-1.4\n");
  const partes = [cabecalho];
  let posicao = cabecalho.length;
  const tabela = objetos.map((objeto, indice) => {
    const parte = Buffer.concat([Buffer.from(`${indice + 1} 0 obj\n`), objeto, Buffer.from("\nendobj\n")]);
    const linha = `${String(posicao).padStart(10, "0")} 00000 n \n`;
    partes.push(parte);
    posicao += parte.length;
    return linha;
  });
  partes.push(
    Buffer.from(`xref\n0 6\n0000000000 65535 f \n${tabela.join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${posicao}\n%%EOF\n`),
  );
  return Buffer.concat(partes);
}

async function enviar(caminho: string, pdf: Buffer): Promise<unknown> {
  const resposta = await fetch(base + caminho, {
    method: "POST",
    headers: { "content-type": "application/pdf" },
    body: new Uint8Array(pdf),
  });
  const corpo = await resposta.text();
  assert.equal(resposta.status, 200, `${caminho} respondeu ${resposta.status}: ${corpo.slice(0, 200)}`);
  return JSON.parse(corpo);
}

async function extrair(pdf: Buffer, origem: string) {
  const { totalPaginas, paginas } = (await enviar("/extrair", pdf)) as {
    totalPaginas: number;
    paginas: { numero: number; origem: string; texto: string }[];
  };
  assert.equal(totalPaginas, 1);
  assert.equal(paginas[0]?.origem, origem);
  assert.ok(paginas[0].texto.includes(FRASE), `o texto lido (${origem}) não tem a frase esperada`);
}

// A Helvetica não vai embutida: sem fonte instalada na imagem, a página sai em branco.
const linhas = Array.from({ length: 8 }, () => `(${FRASE}.) Tj 0 -30 Td`).join(" ");
const comTexto = criarPdf(
  "/Font<</F 5 0 R>>",
  `BT /F 18 Tf 60 740 Td ${linhas} ET`,
  Buffer.from("<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"),
);
await extrair(comTexto, "texto");
console.log("ok: texto");

const { imagens } = (await enviar("/paginas?numeros=1", comTexto)) as { imagens: { tipo: string; base64: string }[] };
assert.equal(imagens[0]?.tipo, "image/jpeg");
const jpeg = Buffer.from(imagens[0].base64, "base64");
console.log("ok: imagem da página");

// Do JPEG recebido nasce um PDF só com imagem, que obriga o leitor a usar o OCR.
const { largura, altura, canais } = medidas(jpeg);
const soImagem = criarPdf(
  "/XObject<</I 5 0 R>>",
  "q 595 0 0 842 0 0 cm /I Do Q",
  Buffer.concat([
    Buffer.from(
      `<</Type/XObject/Subtype/Image/Width ${largura}/Height ${altura}/ColorSpace/${canais === 1 ? "DeviceGray" : "DeviceRGB"}` +
        `/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>stream\n`,
    ),
    jpeg,
    Buffer.from("\nendstream"),
  ]),
);
await extrair(soImagem, "ocr");
console.log("ok: OCR");

/** Lê o tamanho no cabeçalho do JPEG (marcador SOF). */
function medidas(jpeg: Buffer) {
  for (let i = 2; i < jpeg.length; i += 2 + jpeg.readUInt16BE(i + 2)) {
    const marcador = jpeg.readUInt8(i + 1);
    if (marcador >= 0xc0 && marcador <= 0xc2) {
      return { altura: jpeg.readUInt16BE(i + 5), largura: jpeg.readUInt16BE(i + 7), canais: jpeg.readUInt8(i + 9) };
    }
  }
  throw new Error("JPEG sem medidas");
}
