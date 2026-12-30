import "server-only";
import { open } from "node:fs/promises";
import { listarPdfs } from "@edital/banco/pdfs";
import { ErroDaConta, ErroDeRota } from "../conta/erros";
import { ErroDosEditais } from "./erros";
import { LIMITES } from "./limites";

const { juntos, espaco, prazoS, paradoS } = LIMITES.pdf;
const { ritmo, carenciaS, janelaS, perdidoS } = LIMITES.lentos;
const LIMITE = LIMITES.pdf.megabytes * 1024 * 1024;
/** Alguns PDFs trazem bytes antes do cabeçalho. O leitor também aceita até 1024. */
const INICIO = 1024;

type Marca = { em: number; total: number };
/** Um envio que está chegando. */
class Envio {
  readonly #sair = new AbortController();
  /** Aborta quando o lugar passa para outra pessoa. O motivo é o erro para responder. */
  readonly sinal = this.#sair.signal;
  /** Resolve quando o envio acabou e o arquivo dele já saiu do disco. */
  readonly fim: Promise<void>;
  acabar!: () => void;
  readonly desde = performance.now();
  #total = 0;
  /** O total em dois momentos, para medir o ritmo de agora, e não a média: quem começa rápido e para também é lento. */
  #anterior: Marca | undefined;
  #ultima: Marca = { em: this.desde, total: 0 };

  /** `bytes`: o espaço que ele pode ocupar no volume. */
  constructor(readonly conta: string, readonly bytes: number) {
    this.fim = new Promise((ok) => (this.acabar = ok));
  }
  chegou(total: number): void {
    this.#total = total;
    const agora = performance.now();
    if (agora - this.#ultima.em < carenciaS * 1000) return;
    this.#anterior = this.#ultima;
    this.#ultima = { em: agora, total };
  }
  /** Bytes por segundo, medidos em pelo menos `carenciaS`. Antes disso, undefined: ainda não dá para dizer que é lento. */
  ritmo(): number | undefined {
    const agora = performance.now();
    const marca = agora - this.#ultima.em >= carenciaS * 1000 ? this.#ultima : this.#anterior;
    return marca && ((this.#total - marca.total) * 1000) / (agora - marca.em);
  }
  cederLugar(): void {
    this.#sair.abort(cheio());
  }
}
export type Lugar = Pick<Envio, "sinal" | "chegou">;

/** Por edital, os envios que estão chegando. Por conta, o tempo de lugar gasto à toa. No global pelo mesmo motivo de vez.ts. */
type Envios = { chegando: Map<string, Envio>; perdidos: Map<string, { em: number; s: number }[]> };
const global = globalThis as typeof globalThis & { enviosDoApp?: Envios };
const envios = () => (global.enviosDoApp ??= { chegando: new Map(), perdidos: new Map() });

const cheio = () => new ErroDaConta("ocupado", { esperarS: 60 });

/** Recusa a conta que já gastou `perdidoS` na última hora com envios que não terminaram. */
function conferirPerdidos(conta: string): void {
  const { perdidos } = envios();
  const agora = performance.now();
  for (const [quem, lista] of perdidos) {
    const valem = lista.filter((p) => agora - p.em < janelaS * 1000);
    if (valem.length) perdidos.set(quem, valem);
    else perdidos.delete(quem);
  }
  const daConta = perdidos.get(conta) ?? [];
  let soma = daConta.reduce((total, p) => total + p.s, 0);
  if (soma < perdidoS) return;
  // Quantos dos mais antigos precisam vencer para caber outro envio.
  const volta = daConta.find((p) => (soma -= p.s) < perdidoS);
  throw new ErroDaConta("muitas_tentativas", { esperarS: Math.max(1, Math.ceil(janelaS - (agora - (volta?.em ?? agora)) / 1000)) });
}

/**
 * Tira do caminho os envios mais lentos até liberar `lugares` e `bytes`. Se nem todos os lentos juntos bastam, não tira nenhum e lança. O
 * lugar já é de quem chamou quando a função volta, e a promessa espera os arquivos deles saírem do disco.
 */
function abrirEspaco(lugares: number, bytes: number): Promise<unknown> {
  const { chegando } = envios();
  const lentos = [...chegando]
    .map(([edital, envio]) => ({ edital, envio, ritmo: envio.ritmo() }))
    .filter((e): e is typeof e & { ritmo: number } => e.ritmo !== undefined && e.ritmo < ritmo)
    .sort((a, b) => a.ritmo - b.ritmo);
  const saem: typeof lentos = [];
  for (const lento of lentos) {
    if (lugares <= 0 && bytes <= 0) break;
    saem.push(lento);
    lugares--;
    bytes -= lento.envio.bytes;
  }
  if (lugares > 0 || bytes > 0) throw cheio();
  for (const { edital, envio } of saem) {
    chegando.delete(edital);
    envio.cederLugar();
  }
  return Promise.all(saem.map((s) => s.envio.fim));
}

/** O tamanho declarado, se existir. Serve só para recusar cedo e reservar espaço: quem manda é o que chega. */
function tamanhoDeclarado(cabecalhos: Headers): number | undefined {
  const texto = cabecalhos.get("content-length");
  return texto !== null && /^\d{1,15}$/.test(texto) ? Number(texto) : undefined;
}

/**
 * Segura um lugar e o espaço no volume enquanto `fn` roda. Um envio por conta de cada vez. Com tudo cheio, quem chega fica com o lugar do
 * envio mais lento, se houver um lento demais. O tempo do envio que não termina conta para a conta dele.
 */
export async function comLugar<T>(pasta: string, conta: string, edital: string, cabecalhos: Headers, fn: (lugar: Lugar) => Promise<T>): Promise<T> {
  const declarado = tamanhoDeclarado(cabecalhos);
  if (declarado !== undefined && declarado > LIMITE) throw new ErroDosEditais("grande_demais");
  const { chegando, perdidos } = envios();
  if ([...chegando.values()].some((e) => e.conta === conta)) throw new ErroDosEditais("leitura_em_andamento");
  conferirPerdidos(conta);
  const envio = new Envio(conta, declarado ?? LIMITE);
  const livre = abrirEspaco(chegando.size - juntos + 1, 0);
  // Reserva antes de esperar qualquer coisa, para dois pedidos juntos não contarem com o mesmo lugar nem com o mesmo espaço.
  chegando.set(edital, envio);
  let terminou = false;
  try {
    await livre;
    const parados = (await listarPdfs(pasta)).filter((a) => !chegando.has(a.edital));
    const ocupado = [...parados, ...chegando.values()].reduce((soma, a) => soma + a.bytes, 0);
    await abrirEspaco(0, ocupado - espaco);
    const resultado = await fn(envio);
    terminou = true;
    return resultado;
  } finally {
    chegando.delete(edital);
    envio.acabar();
    if (!terminou) perdidos.set(conta, [...(perdidos.get(conta) ?? []), { em: performance.now(), s: (performance.now() - envio.desde) / 1000 }]);
  }
}

/**
 * Grava o corpo em `destino`, um pedaço por vez, sem juntar nada na memória. Para assim que passa do limite ou que o começo não é de PDF.
 * Quem chama apaga o arquivo se isto falhar. Se o motivo de `sinal` for um erro nosso, é ele que sai daqui.
 */
export async function receberPdf(corpo: ReadableStream<Uint8Array> | null, destino: string, sinal: AbortSignal, aoChegar?: (total: number) => void): Promise<void> {
  const leitor = corpo?.getReader();
  if (!leitor) throw new ErroDosEditais("nao_e_pdf");
  const desistir = () => void leitor.cancel().catch(() => undefined);
  const arquivo = await open(/* turbopackIgnore: true */ destino, "wx", 0o600);
  let parou = sinal.aborted;
  const interrompido = () => (sinal.reason instanceof ErroDeRota ? sinal.reason : new ErroDaConta("interrompido"));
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
        throw interrompido();
      });
      if (parou) throw interrompido();
      if (done) break;
      parado.refresh();
      total += value.byteLength;
      aoChegar?.(total);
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
