import "server-only";
import { randomUUID } from "node:crypto";
import { rename } from "node:fs/promises";
import { editais, envios, paginas, type FalhaDaLeitura, type Transacao } from "@edital/banco";
import { pedirLeitura } from "@edital/banco/fila";
import { apagarArquivo, caminhoDaParte, caminhoDoPdf } from "@edital/banco/pdfs";
import { and, count, eq, inArray, isNull, sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { obterFila } from "../banco";
import { ErroDaConta } from "../conta/erros";
import { responder } from "../conta/rota";
import { comContaLogada, type Conta } from "../conta/sessao";
import { ErroDosEditais } from "./erros";
import { LIMITES } from "./limites";
import { pastaDeEnvio, pastaDosPdfs } from "./pasta";
import { comLugar, receberPdf } from "./recebimento";
import { rota } from "./rota";

export const EM_LEITURA = ["recebido", "processando"] as const;

/** Um por vez em cada conta, para dois pedidos juntos não passarem do limite. */
export const travarConta = (tx: Transacao, conta: Conta) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${conta.id}, 1))`);

/** Os PDFs desta conta que ainda serão lidos. */
export const emLeitura = async (tx: Transacao, conta: Conta): Promise<string[]> =>
  (await tx.select({ id: editais.id }).from(editais).where(and(eq(editais.usuarioId, conta.id), inArray(editais.situacao, [...EM_LEITURA])))).map((e) => e.id);

/** Edital apagado, ou conta excluída: o PDF sai na hora. O que escapar, a limpeza do worker pega. */
export async function apagarPdfs(ids: string[]): Promise<void> {
  const pasta = pastaDosPdfs();
  if (pasta) await Promise.all(ids.map((id) => apagarArquivo(caminhoDoPdf(pasta, id))));
}

/** Falhou e ninguém digitou nada nele: não serve para mais nada, e o próximo envio toma o lugar. */
const semProveito = (conta: Conta) => and(eq(editais.usuarioId, conta.id), eq(editais.situacao, "falhou"), isNull(editais.dados));

/** Lança se a conta não pode enviar agora. Devolve quantos ela já enviou nas últimas 24 horas. */
async function conferirVaga(tx: Transacao, conta: Conta): Promise<number> {
  if ((await emLeitura(tx, conta)).length) throw new ErroDosEditais("leitura_em_andamento");
  const [{ n: hoje, espera } = { n: 0, espera: 0 }] = await tx
    .select({
      n: count(),
      // Um lugar volta quando o envio mais antigo faz 24 horas.
      espera: sql<number>`coalesce(ceil(extract(epoch from min(${envios.enviadoEm}) + interval '24 hours' - now())), 0)::int`,
    })
    .from(envios)
    .where(and(eq(envios.usuarioId, conta.id), sql`${envios.enviadoEm} > now() - interval '24 hours'`));
  if (hoje >= LIMITES.pdf.porDia) throw new ErroDosEditais("envios_demais", { esperarS: Math.max(1, espera) });
  const [total] = await tx.select({ n: count() }).from(editais).where(and(eq(editais.usuarioId, conta.id), sql`not (${semProveito(conta)})`));
  if ((total?.n ?? 0) >= LIMITES.editais) throw new ErroDosEditais("limite_atingido");
  return hoje;
}

const receber = rota("escrita", { limite: "enviar" }, async ({ conta, pedido, sinal }) => {
  const pasta = pastaDeEnvio();
  if (!pasta) throw new ErroDosEditais("nao_encontrado");
  // Um formulário de outro site não consegue enviar este tipo sem que o navegador pergunte antes.
  if (pedido.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/pdf") throw new ErroDaConta("formato_recusado");
  // Antes de receber, para não gastar o envio de quem já não pode. Depois, vale a conferência de dentro da transação.
  await comContaLogada((tx) => conferirVaga(tx, conta));

  const id = randomUUID();
  const [parte, pdf] = [caminhoDaParte(pasta, id), caminhoDoPdf(pasta, id)];
  await comLugar(pasta, conta.id, id, pedido, async (lugar, corpo) => {
    try {
      await receberPdf(corpo, parte, AbortSignal.any([sinal, lugar.sinal]), (total) => lugar.chegou(total));
      const fila = await obterFila();
      await rename(/* turbopackIgnore: true */ parte, pdf);
      await comContaLogada(async (tx) => {
        await travarConta(tx, conta);
        const enviados = await conferirVaga(tx, conta);
        await tx.delete(editais).where(semProveito(conta));
        await tx.insert(editais).values({ id, usuarioId: conta.id });
        await tx.insert(envios).values({ editalId: id, usuarioId: conta.id });
        await pedirLeitura(fila, tx, { edital: id, usuario: conta.id }, enviados);
      });
    } catch (erro) {
      await Promise.all([apagarArquivo(parte), apagarArquivo(pdf)]);
      throw erro;
    }
  });
  return NextResponse.json({ id }, { status: 202 });
});

/** POST /api/editais/pdf. Desligado, responde como rota que não existe, antes de olhar a sessão. */
export const enviarPdf = (pedido: NextRequest, contexto: Parameters<typeof receber>[1]): Promise<NextResponse> =>
  pastaDeEnvio() ? receber(pedido, contexto) : responder(() => Promise.reject(new ErroDosEditais("nao_encontrado")));

export type Andamento = { etapa: "fila" } | { etapa: "lendo" } | { etapa: "pronta"; paginas: number; /** Páginas em que o OCR não acabou a tempo. Só vem se houver. */ naoLidas?: number[] } | { etapa: "falhou"; codigo: FalhaDaLeitura };

/** GET /api/editais/[id]/leitura. O leitor não diz em que página está, então aqui só há a etapa. Cancelar é apagar o edital. */
export const verLeitura = rota("leitura", { limite: "acompanhar" }, ({ conta, id }) =>
  comContaLogada(async (tx) => {
    const [edital] = await tx
      .select({ situacao: editais.situacao, falha: editais.falha })
      .from(editais)
      .where(and(eq(editais.id, id), eq(editais.usuarioId, conta.id)));
    const responderCom = (andamento: Andamento) => NextResponse.json(andamento);
    if (edital?.situacao === "recebido") return responderCom({ etapa: "fila" });
    if (edital?.situacao === "processando") return responderCom({ etapa: "lendo" });
    if (edital?.situacao === "falhou") return responderCom({ etapa: "falhou", codigo: edital.falha ?? "falha_interna" });
    const [lidas] = await tx
      .select({ n: count(), naoLidas: sql<number[] | null>`array_agg(${paginas.numero} order by ${paginas.numero}) filter (where ${paginas.origem} = 'nao_lida')` })
      .from(paginas)
      .where(and(eq(paginas.editalId, id), eq(paginas.usuarioId, conta.id)));
    // Edital que a pessoa digitou não tem leitura.
    if (!edital || !lidas?.n) throw new ErroDosEditais("nao_encontrado");
    return responderCom({ etapa: "pronta", paginas: lidas.n, ...(lidas.naoLidas && { naoLidas: lidas.naoLidas }) });
  }),
);
