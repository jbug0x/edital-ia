import "server-only";
import { open } from "node:fs/promises";
import { listarPdfs } from "@edital/banco/pdfs";
import { ErroDaConta, ErroDeRota } from "../conta/erros";
import { ErroDosEditais } from "./erros";
import { LIMITES } from "./limites";

const { juntos, espaco, prazoS, paradoS } = LIMITES.pdf;
const { ritmo, carenciaS, medidaS, provando, provaS, janelaS, perdidoS } = LIMITES.lentos;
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
  /** O total em alguns momentos, para medir o ritmo de agora, e não a média: quem começa rápido e para também é lento. */
  #marcas: Marca[] = [{ em: this.desde, total: 0 }];

  /** `bytes`: o espaço que ele pode ocupar no volume. */
  constructor(readonly conta: string, readonly bytes: number) {
    this.fim = new Promise((ok) => (this.acabar = ok));
  }
  chegou(total: number): void {
    this.#total = total;
    const agora = performance.now();
    if (agora - (this.#marcas.at(-1)?.em ?? 0) < carenciaS * 1000) return;
    this.#marcas.push({ em: agora, total });
    // Basta uma mais velha que a medida.
    while (agora - (this.#marcas[1]?.em ?? agora) >= medidaS * 1000) this.#marcas.shift();
  }
  /** Bytes por segundo nos últimos `medidaS`, ou desde o começo. Antes de `carenciaS`, undefined: ainda não dá para dizer que é lento. */
  ritmo(): number | undefined {
    const agora = performance.now();
    if (agora - this.desde < carenciaS * 1000) return undefined;
    const marca = this.#marcas.findLast((m) => agora - m.em >= medidaS * 1000) ?? this.#marcas[0];
    return marca && ((this.#total - marca.total) * 1000) / (agora - marca.em);
  }
  cederLugar(): void {
    this.#sair.abort(cheio());
  }
}
export type Lugar = Pick<Envio, "sinal" | "chegou">;

/**
 * Por edital, os envios que estão chegando. Por conta, quem ainda mostra o começo do PDF e o tempo de lugar gasto à toa. No global pelo mesmo
 * motivo de vez.ts.
 */
type Envios = { chegando: Map<string, Envio>; provas: Set<string>; perdidos: Map<string, { em: number; s: number }[]> };
const global = globalThis as typeof globalThis & { enviosDoApp?: Envios };
const envios = () => (global.enviosDoApp ??= { chegando: new Map(), provas: new Set(), perdidos: new Map() });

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

/** Os envios mais lentos que, juntos, liberam `lugares` e `bytes`. Lança se nem todos bastam. */
function quemSai(lugares: number, bytes: number, menos?: Envio): { edital: string; envio: Envio }[] {
  const { chegando } = envios();
  const lentos = [...chegando]
    .map(([edital, envio]) => ({ edital, envio, ritmo: envio.ritmo() }))
    .filter((e): e is typeof e & { ritmo: number } => e.envio !== menos && e.ritmo !== undefined && e.ritmo < ritmo)
    .sort((a, b) => a.ritmo - b.ritmo);
  const saem: typeof lentos = [];
  for (const lento of lentos) {
    if (lugares <= 0 && bytes <= 0) break;
    saem.push(lento);
    lugares--;
    bytes -= lento.envio.bytes;
  }
  if (lugares > 0 || bytes > 0) throw cheio();
  return saem;
}

/** Tira esses envios do caminho. O lugar já vagou quando a função volta, e a promessa espera os arquivos deles saírem do disco. */
function tirar(saem: ReturnType<typeof quemSai>): Promise<unknown> {
  for (const { edital, envio } of saem) {
    envios().chegando.delete(edital);
    envio.cederLugar();
  }
  return Promise.all(saem.map((s) => s.envio.fim));
}

/**
 * Lê só o começo do corpo e confere que é de um PDF. Devolve o corpo inteiro, com o começo de volta. Sem isto, bastaria abrir um pedido vazio
 * para tirar o lugar de alguém.
 */
async function provar(conta: string, { body, signal }: Pedido): Promise<NonNullable<Pedido["body"]>> {
  const { provas } = envios();
  const leitor = body?.getReader();
  if (!leitor) throw new ErroDosEditais("nao_e_pdf");
  if (provas.has(conta)) throw new ErroDosEditais("leitura_em_andamento");
  if (provas.size >= provando) throw cheio();
  provas.add(conta);
  const desistir = () => void leitor.cancel().catch(() => undefined);
  let parou = signal.aborted;
  const parar = () => {
    parou = true;
    desistir();
  };
  const prazo = setTimeout(parar, provaS * 1000);
  signal.addEventListener("abort", parar);
  const lidos: Uint8Array<ArrayBuffer>[] = [];
  try {
    if (parou) desistir();
    let inicio = Buffer.alloc(0);
    while (inicio.length < INICIO && !inicio.includes("%PDF-")) {
      const { done, value } = await leitor.read().catch(() => ({ done: true, value: undefined }));
      if (parou) throw new ErroDaConta("interrompido");
      if (done || !value) break;
      lidos.push(value);
      inicio = Buffer.concat([inicio, value.subarray(0, INICIO - inicio.length)]);
    }
    if (!inicio.includes("%PDF-")) {
      desistir();
      throw new ErroDosEditais("nao_e_pdf");
    }
  } finally {
    provas.delete(conta);
    clearTimeout(prazo);
    signal.removeEventListener("abort", parar);
  }
  return new ReadableStream(
    {
      async pull(controle) {
        const guardado = lidos.shift();
        const { done, value } = guardado ? { done: false, value: guardado } : await leitor.read();
        if (value) controle.enqueue(value);
        else if (done) controle.close();
      },
      cancel: (motivo) => leitor.cancel(motivo),
    },
    { highWaterMark: 0 },
  );
}

/** O tamanho declarado, se existir. Serve só para recusar cedo e reservar espaço: quem manda é o que chega. */
function tamanhoDeclarado(cabecalhos: Headers): number | undefined {
  const texto = cabecalhos.get("content-length");
  return texto !== null && /^\d{1,15}$/.test(texto) ? Number(texto) : undefined;
}

type Pedido = Pick<Request, "headers" | "body" | "signal">;

/**
 * Segura um lugar e o espaço no volume enquanto `fn` roda. Um envio por conta de cada vez. Com tudo cheio, quem chega fica com o lugar do
 * envio mais lento, se houver um lento demais e depois de mostrar o começo de um PDF. O tempo do envio que não termina conta para a conta
 * dele, menos quando foi o lugar que lhe tiraram. `fn` lê o corpo que recebe, e não o do pedido.
 */
export async function comLugar<T>(pasta: string, conta: string, edital: string, pedido: Pedido, fn: (lugar: Lugar, corpo: Pedido["body"]) => Promise<T>): Promise<T> {
  const declarado = tamanhoDeclarado(pedido.headers);
  if (declarado !== undefined && declarado > LIMITE) throw new ErroDosEditais("grande_demais");
  const { chegando, perdidos } = envios();
  const conferirConta = () => {
    if ([...chegando.values()].some((e) => e.conta === conta)) throw new ErroDosEditais("leitura_em_andamento");
  };
  conferirConta();
  conferirPerdidos(conta);
  let { body } = pedido;
  let provado = false;
  const provarUmaVez = async () => {
    if (!provado) body = await provar(conta, pedido);
    provado = true;
  };

  const faltam = () => chegando.size - juntos + 1;
  if (faltam() > 0) {
    // Se ninguém pode sair, a pessoa sabe logo.
    quemSai(faltam(), 0);
    await provarUmaVez();
    conferirConta();
  }
  const envio = new Envio(conta, declarado ?? LIMITE);
  const livre = tirar(quemSai(faltam(), 0));
  // Reserva antes de esperar qualquer coisa, para dois pedidos juntos não contarem com o mesmo lugar nem com o mesmo espaço.
  chegando.set(edital, envio);
  let terminou = false;
  try {
    await livre;
    const sobra = async () => {
      const parados = (await listarPdfs(pasta)).filter((a) => !chegando.has(a.edital));
      return [...parados, ...chegando.values()].reduce((soma, a) => soma + a.bytes, 0) - espaco;
    };
    let excesso = await sobra();
    if (excesso > 0) {
      quemSai(0, excesso, envio);
      if (!provado) {
        await provarUmaVez();
        excesso = await sobra();
      }
      await tirar(quemSai(0, excesso, envio));
    }
    const resultado = await fn(envio, body);
    terminou = true;
    return resultado;
  } finally {
    chegando.delete(edital);
    envio.acabar();
    if (!terminou && !envio.sinal.aborted) {
      perdidos.set(conta, [...(perdidos.get(conta) ?? []), { em: performance.now(), s: (performance.now() - envio.desde) / 1000 }]);
    }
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
