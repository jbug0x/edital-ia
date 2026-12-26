import { open } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { ErroDoLeitor } from "./contrato.ts";

// Alguns PDFs trazem bytes antes do cabeçalho. Os leitores aceitam até 1024.
const INICIO = 1024;

/**
 * Grava o corpo em `destino` e devolve o tamanho. Para de ler assim que passa do limite ou que
 * o começo não é de PDF, mas mantém a conexão aberta, porque ainda falta responder.
 */
export async function receberPdf(pedido: IncomingMessage, destino: string, limiteBytes: number, sinal: AbortSignal) {
  if (Number(pedido.headers["content-length"] ?? 0) > limiteBytes) throw new ErroDoLeitor("grande_demais");

  const arquivo = await open(destino, "wx", 0o600);
  const ouvintes = new AbortController();
  let tamanho = 0;
  let inicio = Buffer.alloc(0);
  const ehPdf = () => inicio.includes("%PDF-");
  try {
    await new Promise<void>((resolver, rejeitar) => {
      const aoReceber = (parte: Buffer) => {
        tamanho += parte.length;
        if (inicio.length < INICIO) inicio = Buffer.concat([inicio, parte.subarray(0, INICIO - inicio.length)]);
        pedido.pause();
        if (tamanho > limiteBytes) rejeitar(new ErroDoLeitor("grande_demais"));
        else if (inicio.length >= INICIO && !ehPdf()) rejeitar(new ErroDoLeitor("nao_e_pdf"));
        // Só volta a ler depois de gravar, para o corpo não se acumular na memória.
        else arquivo.writeFile(parte).then(() => pedido.resume(), rejeitar);
      };
      const aoTerminar = () => (ehPdf() ? resolver() : rejeitar(new ErroDoLeitor("nao_e_pdf")));
      const aoFechar = () => rejeitar(new Error("conexão fechada"));
      const aoAbortar = () => rejeitar(sinal.reason);

      pedido.on("data", aoReceber).once("end", aoTerminar).once("close", aoFechar).once("error", rejeitar);
      sinal.addEventListener("abort", aoAbortar, { once: true });
      ouvintes.signal.addEventListener("abort", () => {
        pedido.off("data", aoReceber).off("end", aoTerminar).off("close", aoFechar);
        sinal.removeEventListener("abort", aoAbortar);
      });
      if (sinal.aborted) aoAbortar();
    });
    return tamanho;
  } finally {
    ouvintes.abort();
    await arquivo.close();
  }
}
