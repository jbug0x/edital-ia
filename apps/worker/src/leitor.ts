import { request as pedirHttp } from "node:http";
import { request as pedirHttps } from "node:https";
import { setTimeout as esperar } from "node:timers/promises";
import { z } from "zod";

const TENTATIVAS = 10;

/** Espera o leitor responder. Lança se ele não responder em nenhuma tentativa ou se `sinal` abortar. */
export async function aguardarLeitor(urlLeitor: string, sinal: AbortSignal, intervaloMs = 2_000) {
  const endereco = new URL("/saude", urlLeitor);
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    try {
      const resposta = await fetch(endereco, { signal: AbortSignal.any([sinal, AbortSignal.timeout(2_000)]) });
      await resposta.body?.cancel();
      if (resposta.ok) return;
    } catch {
      sinal.throwIfAborted();
    }
    console.log(`Leitor ainda não respondeu (tentativa ${tentativa} de ${TENTATIVAS})`);
    if (tentativa < TENTATIVAS) await esperar(intervaloMs, undefined, { signal: sinal });
  }
  throw new Error("o leitor não respondeu em nenhuma tentativa");
}

const respostaExtrair = z
  .object({
    totalPaginas: z.int().min(1),
    paginas: z.array(z.object({ numero: z.int().min(1), origem: z.enum(["texto", "ocr", "vazia", "nao_lida"]), texto: z.string() })),
  })
  .refine(
    (r) => r.paginas.length === r.totalPaginas && r.paginas.every((p, i) => p.numero === i + 1),
    "páginas faltando ou fora de ordem",
  );

const respostaPaginas = z.object({
  imagens: z.array(z.object({ numero: z.int().min(1), tipo: z.literal("image/jpeg"), base64: z.base64().min(1) })),
});

const respostaErro = z.object({
  erro: z.enum([
    "pedido_invalido",
    "grande_demais",
    "nao_e_pdf",
    "paginas_demais",
    "ocr_demais",
    "precisa_de_ocr",
    "protegido_por_senha",
    "corrompido",
    "falha_interna",
    "ocupado",
    "tempo_esgotado",
  ]),
});

export type RespostaExtrair = z.infer<typeof respostaExtrair>;
export type ImagemDePagina = z.infer<typeof respostaPaginas>["imagens"][number];

/** Os códigos do leitor, mais dois que só existem deste lado. */
export type CodigoDoLeitor = z.infer<typeof respostaErro>["erro"] | "indisponivel" | "resposta_invalida";

/** Vale tentar de novo mais tarde. Nos outros códigos, o mesmo PDF falharia outra vez. */
const PASSAGEIROS: readonly CodigoDoLeitor[] = ["ocupado", "indisponivel", "falha_interna"];

export class ErroDoLeitor extends Error {
  constructor(readonly codigo: CodigoDoLeitor) {
    super(`leitor: ${codigo}`);
    this.name = "ErroDoLeitor";
  }
  get passageiro() {
    return PASSAGEIROS.includes(this.codigo);
  }
}

export type OpcoesDoLeitor = {
  sinal?: AbortSignal;
  /** Deve passar do TEMPO_LIMITE_S do leitor, para o motivo da falha chegar até aqui. */
  prazoMs?: number;
  /** Quanto esperar por um leitor que não atende, porque está reiniciando ou soltando o PDF anterior. Conta no prazo. */
  esperaMs?: number;
  /** O mesmo LIMITE_MB do leitor, para recusar aqui sem enviar o arquivo. */
  limiteMb?: number;
};

// O prazo do leitor (TEMPO_LIMITE_S, 420 s), mais a espera abaixo e folga para a resposta chegar. A ordem dos prazos está na D37.
export const PRAZO_MS = 520_000;
// O Docker espera até 1 minuto entre um reinício e outro.
const ESPERA_MS = 90_000;
const INTERVALO_MS = 1_000;
const LIMITE_MB = 50;
// Alguns PDFs trazem bytes antes do cabeçalho. O leitor aceita até 1024.
const INICIO = 1024;
// O leitor limita o texto a 10 MB e as imagens a 20 MB. O JSON e o base64 aumentam isso.
const RESPOSTA_MAXIMA = 64 * 1024 * 1024;

/** O leitor nem atendeu, então a falha não tem relação com o PDF. */
class SemConexao extends Error {}

function enviarUmaVez(url: URL, pdf: Uint8Array, sinal: AbortSignal): Promise<{ status: number; corpo: string }> {
  return new Promise((resolver, rejeitar) => {
    const pedir = url.protocol === "https:" ? pedirHttps : pedirHttp;
    const pedido = pedir(url, {
      method: "POST",
      agent: false,
      headers: { "content-type": "application/pdf", "content-length": pdf.byteLength },
      signal: sinal,
    });
    let conectou = false;
    pedido.on("socket", (conexao) => conexao.once("connect", () => (conectou = true)));
    pedido.on("error", (erro) => rejeitar(conectou ? erro : new SemConexao()));
    pedido.on("response", (resposta) => {
      const partes: Buffer[] = [];
      let tamanho = 0;
      resposta.on("error", rejeitar);
      resposta.on("data", (parte: Buffer) => {
        tamanho += parte.length;
        if (tamanho > RESPOSTA_MAXIMA) resposta.destroy(new ErroDoLeitor("resposta_invalida"));
        else partes.push(parte);
      });
      resposta.on("end", () => resolver({ status: resposta.statusCode ?? 0, corpo: Buffer.concat(partes).toString("utf8") }));
    });
    pedido.end(pdf);
  });
}

/**
 * Leitor reiniciando não atende a conexão, e o que ainda limpa o PDF cancelado responde ocupado: espera e envia de novo. Se ele caiu depois de receber o
 * PDF, a falha segue adiante, porque o próprio arquivo pode ser a causa.
 */
async function enviarEsperando(url: URL, pdf: Uint8Array, sinal: AbortSignal, esperaMs: number) {
  const fim = Date.now() + esperaMs;
  for (;;) {
    const acabou = () => sinal.aborted || Date.now() + INTERVALO_MS > fim;
    try {
      const resposta = await enviarUmaVez(url, pdf, sinal);
      if (resposta.status !== 503 || acabou()) return resposta;
    } catch (erro) {
      if (!(erro instanceof SemConexao) || acabou()) throw erro;
    }
    await esperar(INTERVALO_MS, undefined, { signal: sinal });
  }
}

/**
 * Envia o PDF e devolve o JSON validado. Usa node:http, e não fetch, porque o fetch do Node
 * desiste após 300 s sem cabeçalho de resposta, e uma leitura com OCR passa disso.
 */
async function enviar<T>(url: URL, pdf: Uint8Array, formato: z.ZodType<T>, opcoes: OpcoesDoLeitor): Promise<T> {
  opcoes.sinal?.throwIfAborted();
  // O leitor confere de novo. Aqui é para não gastar o envio nem depender da rede para saber o motivo.
  if (pdf.byteLength > (opcoes.limiteMb ?? LIMITE_MB) * 1024 * 1024) throw new ErroDoLeitor("grande_demais");
  if (!Buffer.from(pdf.buffer, pdf.byteOffset, Math.min(INICIO, pdf.byteLength)).includes("%PDF-")) {
    throw new ErroDoLeitor("nao_e_pdf");
  }

  const prazo = AbortSignal.timeout(opcoes.prazoMs ?? PRAZO_MS);
  const sinal = opcoes.sinal ? AbortSignal.any([opcoes.sinal, prazo]) : prazo;
  let recebido: { status: number; corpo: string };
  try {
    recebido = await enviarEsperando(url, pdf, sinal, opcoes.esperaMs ?? ESPERA_MS);
  } catch (erro) {
    opcoes.sinal?.throwIfAborted();
    if (erro instanceof ErroDoLeitor) throw erro;
    throw new ErroDoLeitor(prazo.aborted ? "tempo_esgotado" : "indisponivel");
  }

  // O leitor abre arquivo hostil, então a resposta dele também não é confiável. O erro do Zod
  // não segue adiante porque pode citar texto do edital.
  let dados: unknown;
  try {
    dados = JSON.parse(recebido.corpo);
  } catch {
    throw new ErroDoLeitor("resposta_invalida");
  }
  if (recebido.status !== 200) {
    throw new ErroDoLeitor(respostaErro.safeParse(dados).data?.erro ?? "resposta_invalida");
  }
  const resultado = formato.safeParse(dados);
  if (!resultado.success) throw new ErroDoLeitor("resposta_invalida");
  return resultado.data;
}

/**
 * Texto de cada página do PDF, em ordem. Lança ErroDoLeitor, ou o motivo de `sinal` se ele abortar. Com `ocr` falso, um PDF com página em
 * imagem volta logo como `precisa_de_ocr`.
 */
export function extrairTexto(urlLeitor: string, pdf: Uint8Array, { ocr = true, ...opcoes }: OpcoesDoLeitor & { ocr?: boolean } = {}): Promise<RespostaExtrair> {
  return enviar(new URL(ocr ? "/extrair" : "/extrair?ocr=0", urlLeitor), pdf, respostaExtrair, opcoes);
}

/** Imagens das páginas pedidas (até 10), na ordem do pedido. Falha como `extrairTexto`. */
export async function gerarImagens(
  urlLeitor: string,
  pdf: Uint8Array,
  numeros: number[],
  opcoes: OpcoesDoLeitor = {},
): Promise<ImagemDePagina[]> {
  const url = new URL("/paginas", urlLeitor);
  url.searchParams.set("numeros", numeros.join(","));
  const { imagens } = await enviar(url, pdf, respostaPaginas, opcoes);
  if (imagens.map((i) => i.numero).join() !== numeros.join()) throw new ErroDoLeitor("resposta_invalida");
  return imagens;
}
