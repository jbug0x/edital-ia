import { readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { ErroDoLeitor, type ImagemDePagina, type PaginaExtraida } from "./contrato.ts";
import { executar, type OpcoesDeExecucao, type Resultado } from "./processo.ts";

/** O PDF recebido, já gravado na pasta temporária do pedido. */
export type Trabalho = { pdf: string; pasta: string; sinal: AbortSignal };

const MEGA = 1024 * 1024;

/**
 * Maior lado da imagem, em pixels. O "-scale-to" fixa o resultado seja qual for o tamanho
 * declarado da página, então uma página gigante não vira uma imagem gigante.
 * 3508 equivale a um A4 a 300 dpi, e 1754 a um A4 a 150 dpi.
 */
export const LADO_OCR = 3508;
export const LADO_IMAGEM = 1754;

/** Abaixo disto, a página passa por OCR mesmo sem imagem: o texto pode estar desenhado em curvas. */
const POUCO_TEXTO = 200;
/**
 * Página com imagem passa por OCR se tiver menos que isto. Cobre a digitalizada com carimbo de
 * assinatura eletrônica. Acima disto a página é digital, e a imagem costuma ser fundo ou logotipo.
 */
const TEXTO_DE_PAGINA_CHEIA = 1_500;
/** Parte da página coberta por imagens a partir da qual o conteúdo pode estar nelas. */
const COBERTURA_MINIMA = 0.1;
/** Abaixo disto, o OCR só achou sujeira. */
const MINIMO_DO_OCR = 5;
/** Páginas que podem ficar sem OCR por falta de tempo. Passou disso, o edital sairia furado demais: a leitura inteira falha. */
export const NAO_LIDAS_MAXIMO = 3;

const TEXTO_MAXIMO = 10 * MEGA;
const TEXTO_DE_OCR_MAXIMO = MEGA;
const IMAGENS_MAXIMO = 20 * MEGA;

const rodar = (
  trabalho: Trabalho,
  programa: string,
  argumentos: string[],
  limites: Pick<OpcoesDeExecucao, "tempoMs" | "saidaMaxima">,
) => executar(programa, argumentos, { pasta: trabalho.pasta, sinal: trabalho.sinal, ...limites });

function exigirSucesso({ codigo, erros }: Resultado) {
  if (codigo === 0) return;
  throw new ErroDoLeitor(/Incorrect password/i.test(erros) ? "protegido_por_senha" : "corrompido");
}

/** Conta letras e números. Símbolo de fonte sem mapa de texto não conta como texto. */
export const contarCaracteres = (texto: string) => texto.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

/** Lê "Pages:" da saída do pdfinfo. O título do PDF vem antes e pode imitar essa linha, então vale a última. */
export function lerTotalDePaginas(saida: string): number {
  const total = Number([...saida.matchAll(/^Pages:\s+(\d+)\s*$/gm)].at(-1)?.[1] ?? 0);
  if (!Number.isSafeInteger(total) || total < 1) throw new ErroDoLeitor("corrompido");
  return total;
}

/** Área de cada página, em pontos ao quadrado, lida das linhas "Page    1 size: 595 x 842 pts". */
export const lerAreas = (saida: string) =>
  new Map([...saida.matchAll(/^Page\s+(\d+) size:\s+([\d.]+) x ([\d.]+) pts/gm)].map((m) => [Number(m[1]), Number(m[2]) * Number(m[3])]));

export type Documento = { total: number; areas: Map<number, number> };

export async function inspecionar(trabalho: Trabalho, limitePaginas: number): Promise<Documento> {
  const resultado = await rodar(trabalho, "pdfinfo", ["-f", "1", "-l", `${limitePaginas}`, trabalho.pdf], {
    tempoMs: 60_000,
    saidaMaxima: 2 * MEGA,
  });
  exigirSucesso(resultado);
  const saida = resultado.saida.toString("utf8");
  const total = lerTotalDePaginas(saida);
  if (total > limitePaginas) throw new ErroDoLeitor("paginas_demais");
  return { total, areas: lerAreas(saida) };
}

/** Parte de cada página coberta por imagens, da listagem do pdfimages. Tiras de uma digitalização se somam. */
export function lerCoberturas(listagem: string, areas: Map<number, number>): Map<number, number> {
  const coberturas = new Map<number, number>();
  for (const linha of listagem.split("\n")) {
    const colunas = linha.trim().split(/\s+/);
    // As últimas colunas são x-ppi, y-ppi, tamanho e taxa. As do meio variam, por isso conta do fim.
    const [pagina, , tipo, largura, altura] = colunas;
    const area = areas.get(Number(pagina));
    if (!area || tipo === "smask") continue;
    const polegadas = (Number(largura) / Number(colunas.at(-4))) * (Number(altura) / Number(colunas.at(-3)));
    if (Number.isFinite(polegadas)) {
      coberturas.set(Number(pagina), (coberturas.get(Number(pagina)) ?? 0) + (polegadas * 72 * 72) / area);
    }
  }
  return coberturas;
}

async function medirCoberturas(trabalho: Trabalho, areas: Map<number, number>) {
  const resultado = await rodar(trabalho, "pdfimages", ["-list", trabalho.pdf], { tempoMs: 120_000, saidaMaxima: 10 * MEGA });
  exigirSucesso(resultado);
  return lerCoberturas(resultado.saida.toString("latin1"), areas);
}

/**
 * Com "-layout", a linha de uma tabela continua em uma linha: a disciplina fica ao lado do número de
 * questões e do peso. O modo normal lê por coluna e separa os dois (ver `fichas.binario.test.ts`).
 */
async function lerTexto(trabalho: Trabalho, primeira: number, ultima: number): Promise<string> {
  const resultado = await rodar(
    trabalho,
    "pdftotext",
    ["-layout", "-enc", "UTF-8", "-eol", "unix", "-f", `${primeira}`, "-l", `${ultima}`, trabalho.pdf, "-"],
    { tempoMs: 120_000, saidaMaxima: TEXTO_MAXIMO },
  );
  exigirSucesso(resultado);
  return resultado.saida.toString("utf8");
}

/**
 * Tira caracteres de controle (menos tabulação e quebra de linha), espaço no fim das linhas e linhas
 * vazias nas pontas. Sem regex com repetição: em milhões de espaços seguidos, ela congela o leitor.
 */
export function limpar(texto: string): string {
  const linhas = texto.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").split("\n").map((linha) => linha.trimEnd());
  const primeira = linhas.findIndex((linha) => linha !== "");
  return primeira === -1 ? "" : linhas.slice(primeira, linhas.findLastIndex((linha) => linha !== "") + 1).join("\n");
}

/** Texto de cada página. O pdftotext encerra cada uma com "\f". */
async function lerTextos(trabalho: Trabalho, total: number): Promise<string[]> {
  const partes = (await lerTexto(trabalho, 1, total)).split("\f");
  if (partes.length === total + 1) return partes.slice(0, total).map(limpar);

  // O próprio texto trouxe "\f" e deslocaria a numeração. Lê uma página por vez.
  const textos: string[] = [];
  let tamanho = 0;
  for (let numero = 1; numero <= total; numero++) {
    const texto = limpar(await lerTexto(trabalho, numero, numero));
    tamanho += texto.length;
    if (tamanho > TEXTO_MAXIMO) throw new ErroDoLeitor("grande_demais");
    textos.push(texto);
  }
  return textos;
}

/** Gera a imagem de uma página na pasta do pedido e devolve o caminho. */
async function renderizar(trabalho: Trabalho, numero: number, formato: "pgm" | "jpg", tempoMs = 60_000): Promise<string> {
  const raiz = join(trabalho.pasta, "pagina");
  const opcoes =
    formato === "pgm"
      ? ["-gray", "-scale-to", `${LADO_OCR}`]
      : ["-jpeg", "-jpegopt", "quality=80", "-scale-to", `${LADO_IMAGEM}`];
  exigirSucesso(
    await rodar(
      trabalho,
      "pdftoppm",
      [...opcoes, "-f", `${numero}`, "-l", `${numero}`, "-singlefile", trabalho.pdf, raiz],
      { tempoMs, saidaMaxima: MEGA },
    ),
  );
  return `${raiz}.${formato}`;
}

/** Gera a imagem e lê, tudo dentro de `tempoMs`. Devolve undefined se não deu tempo: o que já tinha sido lido é descartado. */
async function lerComOcr(trabalho: Trabalho, numero: number, tempoMs: number): Promise<string | undefined> {
  const fim = performance.now() + tempoMs;
  try {
    const imagem = await renderizar(trabalho, numero, "pgm", tempoMs);
    const resultado = await rodar(trabalho, "tesseract", [imagem, "stdout", "-l", "por", "--dpi", "300"], {
      tempoMs: Math.max(1, fim - performance.now()),
      saidaMaxima: TEXTO_DE_OCR_MAXIMO,
    });
    exigirSucesso(resultado);
    return limpar(resultado.saida.toString("utf8"));
  } catch (erro) {
    // Com o sinal abortado, quem acabou foi o pedido inteiro, e não a página.
    if (erro instanceof ErroDoLeitor && erro.codigo === "tempo_esgotado" && !trabalho.sinal.aborted) return undefined;
    throw erro;
  } finally {
    await rm(join(trabalho.pasta, "pagina.pgm"), { force: true });
  }
}

const palavras = (texto: string) =>
  texto.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];

/**
 * Junta o texto digital, sempre inteiro, com as linhas que só o OCR viu. Uma linha é nova quando a
 * maior parte dela não está no texto digital, então letra trocada pelo OCR não repete a página.
 * A origem é a da maior parte do texto.
 */
export function juntar(digital: string, lido: string): Pick<PaginaExtraida, "origem" | "texto"> {
  if (contarCaracteres(digital) === 0) {
    return contarCaracteres(lido) >= MINIMO_DO_OCR ? { origem: "ocr", texto: lido } : { origem: "vazia", texto: "" };
  }
  const conhecidas = new Set(palavras(digital));
  const ineditas = (linha: string) => palavras(linha).filter((p) => !conhecidas.has(p));
  const linhas = lido.split("\n").filter((linha) => ineditas(linha).join("").length * 2 > palavras(linha).join("").length);
  // Uma palavra solta costuma ser logotipo.
  if (ineditas(linhas.join("\n")).length < 2) return { origem: "texto", texto: digital };
  const novo = linhas.join("\n");
  const origem = contarCaracteres(novo) > contarCaracteres(digital) ? "ocr" : "texto";
  return { origem, texto: `${digital}\n\n${novo}` };
}

/** `limite`: páginas em imagem aceitas. `paginaMs` e `totalMs`: teto de cada página e de todas juntas. `permitido`: falso só confere se precisa. */
export type OpcoesDeOcr = { limite: number; paginaMs: number; totalMs: number; permitido: boolean };

export async function extrairPaginas(trabalho: Trabalho, documento: Documento, ocr: OpcoesDeOcr): Promise<PaginaExtraida[]> {
  const textos = await lerTextos(trabalho, documento.total);
  const coberturas = await medirCoberturas(trabalho, documento.areas);
  const precisaDeOcr = textos.map((texto, indice) => {
    const caracteres = contarCaracteres(texto);
    const cobertura = coberturas.get(indice + 1) ?? 0;
    return caracteres < POUCO_TEXTO || (caracteres < TEXTO_DE_PAGINA_CHEIA && cobertura >= COBERTURA_MINIMA);
  });
  // Recusa antes de começar, em vez de gastar o prazo inteiro para falhar no fim.
  const emImagem = precisaDeOcr.filter(Boolean).length;
  if (emImagem > ocr.limite) throw new ErroDoLeitor("ocr_demais");
  if (emImagem && !ocr.permitido) throw new ErroDoLeitor("precisa_de_ocr");

  const paginas: PaginaExtraida[] = [];
  const fim = performance.now() + ocr.totalMs;
  let naoLidas = 0;
  for (const [indice, texto] of textos.entries()) {
    const numero = indice + 1;
    if (!precisaDeOcr[indice]) {
      paginas.push({ numero, origem: "texto", texto });
      continue;
    }
    const resta = Math.min(ocr.paginaMs, fim - performance.now());
    const lido = resta > 0 ? await lerComOcr(trabalho, numero, resta) : undefined;
    if (lido === undefined && ++naoLidas > NAO_LIDAS_MAXIMO) throw new ErroDoLeitor("tempo_esgotado");
    paginas.push({ numero, ...(lido === undefined ? { origem: "nao_lida", texto } : juntar(texto, lido)) });
  }
  return paginas;
}

export async function gerarImagens(trabalho: Trabalho, numeros: number[]): Promise<ImagemDePagina[]> {
  const imagens: ImagemDePagina[] = [];
  let tamanho = 0;
  for (const numero of numeros) {
    const caminho = await renderizar(trabalho, numero, "jpg");
    tamanho += (await stat(caminho)).size;
    if (tamanho > IMAGENS_MAXIMO) throw new ErroDoLeitor("grande_demais");
    imagens.push({ numero, tipo: "image/jpeg", base64: await readFile(caminho, "base64") });
    await rm(caminho, { force: true });
  }
  return imagens;
}
