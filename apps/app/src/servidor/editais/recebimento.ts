import "server-only";
import { open } from "node:fs/promises";
import { listarPdfs } from "@edital/banco/pdfs";
import { ErroDaConta } from "../conta/erros";
import { ErroDosEditais } from "./erros";
import { LIMITES } from "./limites";

const { juntos, espaco, prazoS, paradoS } = LIMITES.pdf;
const LIMITE = LIMITES.pdf.megabytes * 1024 * 1024;
/** Alguns PDFs trazem bytes antes do cabeçalho. O leitor também aceita até 1024. */
const INICIO = 1024;

/** Envios que estão chegando: o espaço que cada um pode ocupar, por edital, e a conta. No global pelo mesmo motivo de vez.ts. */
type Chegando = Map<string, { conta: string; bytes: number }>;
const global = globalThis as typeof globalThis & { enviosDoApp?: Chegando };
const chegando = () => (global.enviosDoApp ??= new Map());

const cheio = () => new ErroDaConta("ocupado", { esperarS: 60 });

/** O tamanho declarado, se existir. Serve só para recusar cedo e reservar espaço: quem manda é o que chega. */
function tamanhoDeclarado(cabecalhos: Headers): number | undefined {
  const texto = cabecalhos.get("content-length");
  return texto !== null && /^\d{1,15}$/.test(texto) ? Number(texto) : undefined;
}

/** Segura um lugar e o espaço no volume enquanto `fn` roda. Um envio por conta de cada vez. */
export async function comLugar<T>(pasta: string, conta: string, edital: string, cabecalhos: Headers, fn: () => Promise<T>): Promise<T> {
  const declarado = tamanhoDeclarado(cabecalhos);
  if (declarado !== undefined && declarado > LIMITE) throw new ErroDosEditais("grande_demais");
  const abertos = chegando();
  if ([...abertos.values()].some((e) => e.conta === conta)) throw new ErroDosEditais("leitura_em_andamento");
  if (abertos.size >= juntos) throw cheio();
  // Reserva antes de olhar o disco, para dois pedidos juntos não contarem com o mesmo espaço.
  abertos.set(edital, { conta, bytes: declarado ?? LIMITE });
  try {
    const parados = (await listarPdfs(pasta)).filter((a) => !abertos.has(a.edital));
    const ocupado = [...parados, ...abertos.values()].reduce((soma, a) => soma + a.bytes, 0);
    if (ocupado > espaco) throw cheio();
    return await fn();
  } finally {
    abertos.delete(edital);
  }
}

/**
 * Grava o corpo em `destino`, um pedaço por vez, sem juntar nada na memória. Para assim que passa do limite ou que o começo não é de PDF.
 * Quem chama apaga o arquivo se isto falhar.
 */
export async function receberPdf(corpo: ReadableStream<Uint8Array> | null, destino: string, sinal: AbortSignal): Promise<void> {
  const leitor = corpo?.getReader();
  if (!leitor) throw new ErroDosEditais("nao_e_pdf");
  const desistir = () => void leitor.cancel().catch(() => undefined);
  const arquivo = await open(/* turbopackIgnore: true */ destino, "wx", 0o600);
  let parou = sinal.aborted;
  const parar = () => {
    parou = true;
    desistir();
  };
  const prazo = setTimeout(parar, prazoS * 1000);
  const parado = setTimeout(parar, paradoS * 1000);
  sinal.addEventListener("abort", parar);
  let inicio = Buffer.alloc(0);
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await leitor.read().catch(() => {
        // Só quem envia interrompe. Não é falha nossa e não vai para o log.
        throw new ErroDaConta("interrompido");
      });
      if (parou) throw new ErroDaConta("interrompido");
      if (done) break;
      parado.refresh();
      total += value.byteLength;
      if (total > LIMITE) throw new ErroDosEditais("grande_demais");
      if (inicio.length < INICIO) {
        inicio = Buffer.concat([inicio, value.subarray(0, INICIO - inicio.length)]);
        if (inicio.length >= INICIO && !inicio.includes("%PDF-")) throw new ErroDosEditais("nao_e_pdf");
      }
      await arquivo.writeFile(value).catch((erro: NodeJS.ErrnoException) => {
        console.error(`Falha ao gravar um PDF (${erro.code ?? erro.name})`);
        throw cheio();
      });
    }
    if (!inicio.includes("%PDF-")) throw new ErroDosEditais("nao_e_pdf");
  } catch (erro) {
    desistir();
    throw erro;
  } finally {
    clearTimeout(prazo);
    clearTimeout(parado);
    sinal.removeEventListener("abort", parar);
    await arquivo.close();
  }
}
