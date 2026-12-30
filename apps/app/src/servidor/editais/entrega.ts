import { NextResponse } from "next/server";
import { ErroDaConta } from "../conta/erros";
import { LIMITES } from "./limites";

type EmAberto = { porConta: Map<string, number>; bytes: number };
// No global pelo mesmo motivo de vez.ts.
const global = globalThis as typeof globalThis & { entregasDoApp?: EmAberto };
const emAberto = () => (global.entregasDoApp ??= { porConta: new Map(), bytes: 0 });

const PEDACO = 64 * 1024;

/**
 * Segura um lugar da conta desde o pedido até a resposta chegar inteira a quem pediu, porque até lá ela ocupa memória.
 * Quem demora demais para ler perde a resposta.
 */
export async function comEntrega(conta: string, soCabecalho: boolean, fn: () => Promise<NextResponse>): Promise<NextResponse> {
  const aberto = emAberto();
  const daConta = aberto.porConta.get(conta) ?? 0;
  if (daConta >= LIMITES.emAberto.conta) throw new ErroDaConta("muitas_tentativas", { esperarS: 5 });
  if (aberto.bytes >= LIMITES.emAberto.bytes) throw new ErroDaConta("ocupado", { esperarS: 30 });
  aberto.porConta.set(conta, daConta + 1);
  let bytes = 0;
  let soltou = false;
  const soltar = () => {
    if (soltou) return;
    soltou = true;
    aberto.bytes -= bytes;
    const restam = (aberto.porConta.get(conta) ?? 1) - 1;
    if (restam) aberto.porConta.set(conta, restam);
    else aberto.porConta.delete(conta);
  };
  try {
    const resposta = await fn();
    if (!resposta.body || soCabecalho) {
      soltar();
      return resposta;
    }
    let corpo: Uint8Array | null = new Uint8Array(await resposta.arrayBuffer());
    bytes = corpo.byteLength;
    aberto.bytes += bytes;
    let enviado = 0;
    let prazo: NodeJS.Timeout | undefined;
    const acabar = () => {
      clearTimeout(prazo);
      corpo = null;
      soltar();
    };
    const saida = new ReadableStream<Uint8Array>({
      start(controle) {
        prazo = setTimeout(() => {
          acabar();
          controle.error(new DOMException("A resposta não foi lida a tempo", "AbortError"));
        }, LIMITES.emAberto.prazoS * 1000).unref();
      },
      pull(controle) {
        const pedaco = corpo?.slice(enviado, enviado + PEDACO);
        if (pedaco?.byteLength) {
          enviado += pedaco.byteLength;
          controle.enqueue(pedaco);
        } else {
          acabar();
          controle.close();
        }
      },
      cancel: acabar,
    }, { highWaterMark: 0 });
    return new NextResponse(saida, { status: resposta.status, headers: resposta.headers });
  } catch (erro) {
    soltar();
    throw erro;
  }
}
