import { readFile } from "node:fs/promises";
import { setTimeout as esperar } from "node:timers/promises";
import { comUsuario, ContaInexistente, editais, paginas, resumirErro, type Banco, type FalhaDaLeitura } from "@edital/banco";
import type { ItemDeLeitura } from "@edital/banco/fila";
import { apagarArquivo, apagarSeNinguemEspera, caminhoDoPdf } from "@edital/banco/pdfs";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { ErroDoLeitor, extrairTexto, type CodigoDoLeitor, type OpcoesDoLeitor, type RespostaExtrair } from "./leitor.ts";

/** O maior dos 21 editais de `avaliacao/` tem 384 KB. O banco recusa uma página maior que isto. */
export const TEXTO_MAXIMO = 2 * 1024 * 1024;
/** De quanto em quanto tempo confere se a pessoa cancelou. */
const CONFERIR_MS = 2_000;

/** Códigos que falam do arquivo. Os outros são culpa nossa, e a pessoa só precisa saber que pode enviar de novo. */
const DO_ARQUIVO: Partial<Record<CodigoDoLeitor, FalhaDaLeitura>> = {
  nao_e_pdf: "nao_e_pdf",
  grande_demais: "grande_demais",
  paginas_demais: "paginas_demais",
  ocr_demais: "ocr_demais",
  protegido_por_senha: "protegido_por_senha",
  corrompido: "corrompido",
  tempo_esgotado: "tempo_esgotado",
};

const EM_ANDAMENTO = ["recebido", "processando"] as const;
// Minúsculas: o nome do arquivo é o id como o banco escreve.
const id = z.guid().toLowerCase();
const formatoDoItem = z.strictObject({ edital: id, usuario: id, ocr: z.literal(true).exactOptional() });

export type Leitura = {
  db: Banco;
  pasta: string;
  urlLeitor: string;
  sinal: AbortSignal;
  /** Põe o item de novo na fila, para o OCR. Falso se a fila não aceitou. */
  pedirOcr: (item: ItemDeLeitura) => Promise<boolean>;
  leitor?: Omit<OpcoesDoLeitor, "sinal">;
  conferirMs?: number;
};
type Mudanca = { situacao: "recebido" | "processando" | "pronto" | "falhou"; falha?: FalhaDaLeitura };

/** Muda a situação só de uma leitura em andamento. Falso se ela já acabou, ou se o edital ou a conta não existem mais. */
async function mudar(db: Banco, { edital, usuario }: ItemDeLeitura, mudanca: Mudanca, lidas: RespostaExtrair["paginas"] = []): Promise<boolean> {
  try {
    return await comUsuario(db, usuario, async (tx) => {
      const mudou = await tx
        .update(editais)
        .set(mudanca)
        .where(and(eq(editais.id, edital), eq(editais.usuarioId, usuario), inArray(editais.situacao, [...EM_ANDAMENTO])))
        .returning({ id: editais.id });
      if (!mudou.length) return false;
      // Na mesma transação da situação, para nunca haver texto pela metade nem repetido.
      if (lidas.length) await tx.insert(paginas).values(lidas.map((p) => ({ ...p, editalId: edital, usuarioId: usuario })));
      return true;
    });
  } catch (erro) {
    if (erro instanceof ContaInexistente) return false;
    throw erro;
  }
}

/**
 * O Postgres não guarda o caractere nulo, e o leitor pode ter sido tomado por um PDF: aqui nada é presumido limpo. Metade de um caractere
 * de duas partes vira "\uFFFD" no envio ao banco.
 */
export function limparTexto(texto: string): string {
  return texto.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "");
}

function conferirPaginas({ paginas: recebidas }: RespostaExtrair): RespostaExtrair["paginas"] {
  const limpas = recebidas.map((p) => ({ ...p, texto: limparTexto(p.texto) }));
  if (limpas.reduce((soma, p) => soma + Buffer.byteLength(p.texto), 0) > TEXTO_MAXIMO) throw new ErroDoLeitor("grande_demais");
  return limpas;
}

/** Aborta quando o edital some: a pessoa cancelou, apagou ou excluiu a conta. Assim o leitor fica livre para o próximo. */
async function vigiarCancelamento({ db, conferirMs = CONFERIR_MS }: Leitura, item: ItemDeLeitura, cancelar: AbortController, fim: AbortSignal) {
  while (!fim.aborted) {
    await esperar(conferirMs, undefined, { signal: fim }).catch(() => undefined);
    if (fim.aborted) return;
    // Banco fora do ar por um instante não cancela a leitura.
    if ((await mudar(db, item, { situacao: "processando" }).catch(() => true)) === false) cancelar.abort();
  }
}

async function ler(leitura: Leitura, item: ItemDeLeitura): Promise<RespostaExtrair["paginas"] | FalhaDaLeitura | "cancelada" | "precisa_de_ocr"> {
  const { pasta, urlLeitor, sinal, leitor } = leitura;
  let pdf: Uint8Array;
  try {
    pdf = await readFile(caminhoDoPdf(pasta, item.edital));
  } catch (erro) {
    // Volume esvaziado, com app e worker parados ao mesmo tempo. Tentar de novo não traz o arquivo de volta.
    if ((erro as NodeJS.ErrnoException).code === "ENOENT") return "falha_interna";
    throw erro;
  }
  const cancelar = new AbortController();
  const fim = new AbortController();
  const vigia = vigiarCancelamento(leitura, item, cancelar, fim.signal);
  try {
    return conferirPaginas(await extrairTexto(urlLeitor, pdf, { ...leitor, ocr: item.ocr === true, sinal: AbortSignal.any([sinal, cancelar.signal]) }));
  } catch (erro) {
    if (cancelar.signal.aborted) return "cancelada";
    if (!(erro instanceof ErroDoLeitor) || erro.passageiro) throw erro;
    if (erro.codigo === "precisa_de_ocr" && !item.ocr) return erro.codigo;
    return DO_ARQUIVO[erro.codigo] ?? "falha_interna";
  } finally {
    fim.abort();
    await vigia;
  }
}

/**
 * Lê um PDF da fila, guarda o texto e apaga o arquivo. O que precisa de OCR volta para a fila, com o arquivo guardado. Item cujo edital não é
 * da conta não muda nada. Pode rodar mais de uma vez para o mesmo item com o mesmo resultado. Lança só quando
 * vale tentar de novo, e o PDF fica para a próxima vez. Devolve como acabou, para o log.
 */
export async function lerPdf(leitura: Leitura, dados: unknown): Promise<string> {
  const item = formatoDoItem.parse(dados);
  const { db, pasta } = leitura;
  let fim: string;
  try {
    if (!(await mudar(db, item, { situacao: "processando" }))) {
      await apagarSeNinguemEspera(db, pasta, item.edital);
      return "já não era esperada";
    }
    let lido = await ler(leitura, item);
    if (lido === "precisa_de_ocr") {
      if (!(await mudar(db, item, { situacao: "recebido" }))) lido = "cancelada";
      else if (await leitura.pedirOcr(item)) return "de volta à fila, para o OCR";
      // Sem item na fila, ninguém mais leria este PDF.
      else lido = "falha_interna";
    }
    if (lido === "cancelada") fim = lido;
    else if (typeof lido === "string") fim = (await mudar(db, item, { situacao: "falhou", falha: lido })) ? lido : "cancelada";
    else fim = (await mudar(db, item, { situacao: "pronto" }, lido)) ? `pronta, ${lido.length} páginas` : "cancelada";
  } catch (erro) {
    // Volta para a fila aos olhos da pessoa. Se o banco também caiu, a próxima tentativa parte de "processando" sem problema.
    await mudar(db, item, { situacao: "recebido" }).catch(() => false);
    // A fila guarda o erro no banco, e o do Drizzle traz os parâmetros da consulta, que são o texto do edital.
    throw new Error(erro instanceof ErroDoLeitor ? erro.message : resumirErro(erro));
  }
  await apagarArquivo(caminhoDoPdf(pasta, item.edital));
  return fim;
}

/** O item falhou em todas as tentativas. */
export async function desistirDoPdf({ db, pasta }: Pick<Leitura, "db" | "pasta">, dados: unknown): Promise<void> {
  const item = formatoDoItem.parse(dados);
  try {
    await mudar(db, item, { situacao: "falhou", falha: "falha_interna" });
    await apagarSeNinguemEspera(db, pasta, item.edital);
  } catch (erro) {
    throw new Error(resumirErro(erro));
  }
}
