import { createHash } from "node:crypto";
import { constants, deflateSync } from "node:zlib";

// Gerador mínimo de PDF. Os textos são frases técnicas de teste, nunca trechos de edital.

export interface Pagina {
  linhas?: string[];
  imagem?: Imagem;
  /** Operadores crus da página, já em PDF. */
  conteudo?: string;
  largura?: number;
  altura?: number;
  /** Entradas a mais no dicionário da página. */
  extra?: string;
}

export interface Imagem {
  largura: number;
  altura: number;
  bits: 1 | 8;
  dados: Buffer;
  filtro: string;
}

export interface Opcoes {
  senhaDeAbertura?: string;
  cifrado?: boolean;
  /** Entradas a mais no catálogo. */
  catalogo?: string;
  /** Objetos a mais, numerados a partir de PRIMEIRO_EXTRA. */
  objetos?: (string | Buffer)[];
  /** Valor falso para a contagem de páginas. */
  contagem?: number;
}

export const PRIMEIRO_EXTRA = 5;
const latin1 = (texto: string) => Buffer.from(texto, "latin1");
const escapar = (texto: string) => texto.replace(/[\\()]/g, "\\$&");

export function fluxo(dicionario: string, dados: Buffer): Buffer {
  return Buffer.concat([latin1(`<< ${dicionario} /Length ${dados.length} >>\nstream\n`), dados, latin1("\nendstream")]);
}

function rc4(chave: Buffer, dados: Buffer): Buffer {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i);
  const em = (i: number) => s[i & 255] ?? 0;
  const trocar = (a: number, b: number) => {
    const guardado = em(a);
    s[a] = em(b);
    s[b] = guardado;
  };
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + em(i) + (chave[i % chave.length] ?? 0)) & 255;
    trocar(i, j);
  }
  let i = 0;
  let j = 0;
  return Buffer.from(dados.map((byte) => {
    i = (i + 1) & 255;
    j = (j + em(i)) & 255;
    trocar(i, j);
    return byte ^ em(em(i) + em(j));
  }));
}

const md5 = (...partes: Buffer[]) => createHash("md5").update(Buffer.concat(partes)).digest();
const ENCHIMENTO = Buffer.from("28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a", "hex");
const IDENTIFICADOR = Buffer.alloc(16, 7);

/** Cifra padrão de 40 bits do PDF (revisão 2). */
function criarCifra(senha: string) {
  const completar = (texto: string) => Buffer.concat([latin1(texto), ENCHIMENTO]).subarray(0, 32);
  const dono = rc4(md5(completar("dono")).subarray(0, 5), completar(senha));
  const permissoes = Buffer.alloc(4);
  permissoes.writeInt32LE(-64);
  const chave = md5(completar(senha), dono, permissoes, IDENTIFICADOR).subarray(0, 5);
  const dicionario = `<< /Filter /Standard /V 1 /R 2 /Length 40 /P -64 /O <${dono.toString("hex")}> /U <${rc4(chave, ENCHIMENTO).toString("hex")}> >>`;
  const cifrar = (objeto: number, dados: Buffer) =>
    rc4(md5(chave, Buffer.from([objeto & 255, objeto >> 8, 0, 0, 0])).subarray(0, 10), dados);
  return { dicionario, cifrar };
}

export function criarPdf(paginas: Pagina[], opcoes: Opcoes = {}): Buffer {
  const cifra = opcoes.cifrado || opcoes.senhaDeAbertura !== undefined ? criarCifra(opcoes.senhaDeAbertura ?? "") : undefined;
  const objetos: (Buffer | string)[] = [];
  const extras = opcoes.objetos ?? [];
  const inicio = PRIMEIRO_EXTRA + extras.length;
  const numeroDaPagina = (i: number) => inicio + i * 3;

  objetos[1] = `<< /Type /Catalog /Pages 2 0 R ${opcoes.catalogo ?? ""} >>`;
  objetos[2] = `<< /Type /Pages /Count ${opcoes.contagem ?? paginas.length} /Kids [${paginas.map((_, i) => `${numeroDaPagina(i)} 0 R`).join(" ")}] >>`;
  objetos[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objetos[4] = cifra?.dicionario ?? "null";
  extras.forEach((objeto, i) => (objetos[PRIMEIRO_EXTRA + i] = objeto));

  paginas.forEach((pagina, i) => {
    const { largura = 400, altura = 200, imagem } = pagina;
    const n = numeroDaPagina(i);
    const textos = (pagina.linhas ?? []).map((linha, l) => `BT /F1 10 Tf 20 ${altura - 20 - l * 14} Td (${escapar(linha)}) Tj ET`);
    const desenho = imagem ? `q ${largura - 40} 0 0 ${((largura - 40) * imagem.altura) / imagem.largura} 20 30 cm /Im1 Do Q` : "";
    const corpo = latin1([desenho, ...textos, pagina.conteudo ?? ""].join("\n"));
    objetos[n] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${largura} ${altura}] /Contents ${n + 1} 0 R /Resources << /Font << /F1 3 0 R >> ${imagem ? `/XObject << /Im1 ${n + 2} 0 R >>` : ""} >> ${pagina.extra ?? ""} >>`;
    objetos[n + 1] = fluxo("", cifra ? cifra.cifrar(n + 1, corpo) : corpo);
    objetos[n + 2] = imagem
      ? fluxo(
          `/Type /XObject /Subtype /Image /Width ${imagem.largura} /Height ${imagem.altura} /ColorSpace /DeviceGray /BitsPerComponent ${imagem.bits} /Filter ${imagem.filtro}`,
          cifra ? cifra.cifrar(n + 2, imagem.dados) : imagem.dados,
        )
      : "null";
  });

  const partes = [latin1("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n")];
  let posicao = partes[0]?.length ?? 0;
  const tabela = ["0000000000 65535 f \n"];
  for (let n = 1; n < objetos.length; n++) {
    const corpo = objetos[n] ?? "null";
    const parte = Buffer.concat([latin1(`${n} 0 obj\n`), typeof corpo === "string" ? latin1(corpo) : corpo, latin1("\nendobj\n")]);
    tabela.push(`${String(posicao).padStart(10, "0")} 00000 n \n`);
    partes.push(parte);
    posicao += parte.length;
  }
  const id = IDENTIFICADOR.toString("hex");
  partes.push(latin1(
    `xref\n0 ${objetos.length}\n${tabela.join("")}trailer\n<< /Size ${objetos.length} /Root 1 0 R /ID [<${id}> <${id}>] ${cifra ? "/Encrypt 4 0 R" : ""} >>\nstartxref\n${posicao}\n%%EOF\n`,
  ));
  return Buffer.concat(partes);
}

// Letras em traços, numa grade de 4 por 6 com o zero embaixo. Dispensa fonte instalada para testar OCR.
const TRACOS: Record<string, string> = {
  A: "0,0 2,6 4,0|0.8,2.2 3.2,2.2",
  E: "4,6 0,6 0,0 4,0|0,3 3,3",
  G: "4,5 3,6 1,6 0,5 0,1 1,0 3,0 4,1 4,3 2.5,3",
  I: "2,0 2,6|1,0 3,0|1,6 3,6",
  L: "0,6 0,0 4,0",
  M: "0,0 0,6 2,2 4,6 4,0",
  N: "0,0 0,6 4,0 4,6",
  O: "1,0 0,1 0,5 1,6 3,6 4,5 4,1 3,0 1,0",
  P: "0,0 0,6 3,6 4,5 4,4 3,3 0,3",
  R: "0,0 0,6 3,6 4,5 4,4 3,3 0,3|2,3 4,0",
  T: "0,6 4,6|2,6 2,0",
  U: "0,6 0,1 1,0 3,0 4,1 4,6",
  X: "0,0 4,6|0,6 4,0",
};

/** Página digitalizada de mentira: letras desenhadas em pixels, sem nenhum texto no PDF. */
export function desenharTexto(linhas: string[], escala = 7): Imagem {
  const passo = 6 * escala;
  const largura = (Math.max(...linhas.map((l) => l.length)) + 2) * passo;
  const altura = (linhas.length * 10 + 4) * escala;
  const pixels = Buffer.alloc(largura * altura, 255);
  const raio = Math.max(1, Math.round(escala * 0.42));
  const ponto = (cx: number, cy: number) => {
    for (let y = -raio; y <= raio; y++) {
      for (let x = -raio; x <= raio; x++) {
        if (x * x + y * y <= raio * raio) pixels[Math.round(cy + y) * largura + Math.round(cx + x)] = 0;
      }
    }
  };
  linhas.forEach((linha, l) => {
    [...linha].forEach((letra, c) => {
      for (const traco of (TRACOS[letra] ?? "").split("|").filter(Boolean)) {
        const pontos = traco.split(" ").map((p) => p.split(",").map(Number) as [number, number]);
        pontos.slice(1).forEach(([x2, y2], i) => {
          const [x1, y1] = pontos[i] ?? [x2, y2];
          for (let t = 0; t <= 1; t += 0.02) {
            ponto((c + 1) * passo + (x1 + (x2 - x1) * t) * escala, (l * 10 + 9 - (y1 + (y2 - y1) * t)) * escala);
          }
        });
      }
    });
  });
  return { largura, altura, bits: 8, dados: deflateSync(pixels), filtro: "/FlateDecode" };
}

/** Repete `bloco` sem gerar o conteúdo inteiro: um arquivo de poucos KB que se expande para `blocos` vezes. */
export function bomba(bloco: Buffer, blocos: number): { dados: Buffer; filtro: string } {
  const comprimido = deflateSync(bloco, { finishFlush: constants.Z_FULL_FLUSH });
  const interno = Buffer.concat([comprimido.subarray(0, 2), ...Array<Buffer>(blocos).fill(comprimido.subarray(2))]);
  return { dados: deflateSync(interno), filtro: "[/FlateDecode /FlateDecode]" };
}
