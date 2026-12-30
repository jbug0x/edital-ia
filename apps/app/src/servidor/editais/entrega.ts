import { resumirErro } from "@edital/banco";
import { NextResponse } from "next/server";
import { ErroDaConta } from "../conta/erros";
import { LIMITES } from "./limites";

type EmAberto = { porConta: Map<string, number>; bytes: number };
// No global pelo mesmo motivo de vez.ts.
const global = globalThis as typeof globalThis & { entregasDoApp?: EmAberto; exportacoesDoApp?: Set<string> };
const emAberto = () => (global.entregasDoApp ??= { porConta: new Map(), bytes: 0 });

const PEDACO = 64 * 1024;

/**
 * Segura um lugar da conta desde o pedido até a resposta chegar inteira a quem pediu, porque até lá ela ocupa memória.
 * O lugar volta assim que a conexão acaba, em qualquer momento: o Next não lê nem cancela a resposta de quem já foi
 * embora, e por isso quem avisa é o sinal do pedido. Quem demora demais para ler perde a resposta.
 */
export async function comEntrega(conta: string, pedido: Pick<Request, "method" | "signal">, fn: () => Promise<NextResponse>): Promise<NextResponse> {
  const aberto = emAberto();
  const { conta: maximo, bytes: teto, pequena, prazoS } = LIMITES.emAberto;
  const daConta = aberto.porConta.get(conta) ?? 0;
  if (pedido.signal.aborted) throw new ErroDaConta("interrompido");
  if (daConta >= maximo) throw new ErroDaConta("muitas_tentativas", { esperarS: 5 });
  aberto.porConta.set(conta, daConta + 1);

  let corpo = new Uint8Array();
  let prazo: NodeJS.Timeout | undefined;
  let soltou = false;
  const soltar = () => {
    if (soltou) return;
    soltou = true;
    clearTimeout(prazo);
    pedido.signal.removeEventListener("abort", soltar);
    aberto.bytes -= corpo.byteLength;
    corpo = new Uint8Array();
    const restam = (aberto.porConta.get(conta) ?? 1) - 1;
    if (restam) aberto.porConta.set(conta, restam);
    else aberto.porConta.delete(conta);
  };
  pedido.signal.addEventListener("abort", soltar);

  try {
    const resposta = await fn();
    const inteiro = pedido.method === "HEAD" ? undefined : new Uint8Array(await resposta.arrayBuffer());
    if (pedido.signal.aborted || !inteiro?.byteLength) {
      soltar();
      return new NextResponse(null, resposta);
    }
    // O plano recusado aqui já ficou pronto, e a nova tentativa é barata.
    if (inteiro.byteLength > pequena && aberto.bytes + inteiro.byteLength > teto) throw new ErroDaConta("ocupado", { esperarS: 30 });
    corpo = inteiro;
    aberto.bytes += inteiro.byteLength;
    let enviado = 0;
    const saida = new ReadableStream<Uint8Array>({
      start(controle) {
        prazo = setTimeout(() => {
          soltar();
          controle.error(new DOMException("A resposta não foi lida a tempo", "AbortError"));
        }, prazoS * 1000).unref();
      },
      pull(controle) {
        const pedaco = corpo.subarray(enviado, (enviado += PEDACO));
        if (pedaco.byteLength) controle.enqueue(pedaco);
        else {
          soltar();
          controle.close();
        }
      },
      cancel: soltar,
    }, { highWaterMark: 0 });
    return new NextResponse(saida, resposta);
  } catch (erro) {
    soltar();
    throw erro;
  }
}

/** Quantas contas estão exportando agora. */
const exportando = () => (global.exportacoesDoApp ??= new Set());

/**
 * Entrega um arquivo grande sem montá-lo na memória: cada parte só é gerada depois que a anterior foi lida. O lugar, um por conta e poucos no
 * site, fica preso até o arquivo chegar inteiro ou a conexão acabar. Quem para de ler, ou passa do prazo, perde o resto. A primeira parte sai
 * antes da resposta, para uma falha no começo ainda virar um erro nosso.
 */
export async function comPartes(conta: string, pedido: Pick<Request, "method" | "signal">, cabecalhos: HeadersInit, partes: AsyncGenerator<string, void>): Promise<NextResponse> {
  const { juntas, paradoS, prazoS } = LIMITES.exportar;
  const abertas = exportando();
  if (pedido.signal.aborted) throw new ErroDaConta("interrompido");
  if (abertas.has(conta) || abertas.size >= juntas) throw new ErroDaConta("ocupado", { esperarS: 30 });
  abertas.add(conta);

  let atual = new Uint8Array();
  let enviado = 0;
  let parado: NodeJS.Timeout | undefined;
  let prazo: NodeJS.Timeout | undefined;
  let soltou = false;
  const soltar = () => {
    if (soltou) return;
    soltou = true;
    clearTimeout(parado);
    clearTimeout(prazo);
    pedido.signal.removeEventListener("abort", soltar);
    atual = new Uint8Array();
    // Se uma consulta ainda está rodando, o lugar só volta quando ela acaba.
    void partes.return().catch(() => undefined).finally(() => abertas.delete(conta));
  };
  pedido.signal.addEventListener("abort", soltar);
  /** Põe a próxima parte em `atual`. Falso quando acabou. */
  const avancar = async (): Promise<boolean> => {
    const { done, value } = await partes.next();
    if (done || soltou) return false;
    atual = new TextEncoder().encode(value);
    enviado = 0;
    return true;
  };

  try {
    await avancar();
  } catch (erro) {
    soltar();
    throw erro;
  }
  if (soltou || pedido.method === "HEAD") {
    soltar();
    return new NextResponse(null, { headers: cabecalhos });
  }
  const saida = new ReadableStream<Uint8Array>({
    start(controle) {
      const cortar = () => {
        soltar();
        controle.error(new DOMException("A resposta não foi lida a tempo", "AbortError"));
      };
      prazo = setTimeout(cortar, prazoS * 1000).unref();
      parado = setTimeout(cortar, paradoS * 1000).unref();
    },
    async pull(controle) {
      if (soltou) return controle.error(new DOMException("A conexão acabou", "AbortError"));
      parado?.refresh();
      try {
        while (enviado >= atual.byteLength) {
          if (await avancar()) continue;
          if (soltou) return controle.error(new DOMException("A conexão acabou", "AbortError"));
          soltar();
          controle.close();
          return;
        }
        controle.enqueue(atual.subarray(enviado, (enviado += PEDACO)));
        // O tempo de gerar a parte não conta contra quem lê.
        parado?.refresh();
      } catch (erro) {
        if (soltou) return;
        soltar();
        // Já não dá para mudar o status: a conexão cai no meio, e o navegador mostra o arquivo como incompleto.
        console.error(`Exportação interrompida (${resumirErro(erro)})`);
        controle.error(new DOMException("A resposta parou no meio", "AbortError"));
      }
    },
    cancel: soltar,
  }, { highWaterMark: 0 });
  return new NextResponse(saida, { headers: cabecalhos });
}
