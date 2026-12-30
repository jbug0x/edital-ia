import { ErroDaConta } from "../conta/erros";
import { LIMITES } from "./limites";

/** De quem é o cálculo. O sinal avisa quando a conexão acaba. */
export type Quem = { conta: string; sinal: AbortSignal };
const interrompido = () => new ErroDaConta("interrompido");

const cheia = () => new ErroDaConta("muitas_tentativas", { esperarS: 5 });
/** Depois deste tempo na fila, a pessoa é atendida pela ordem de chegada, sem contar o peso. */
const ESPERA_LONGA = 5_000;
type Lugar = { conta: string; desde: number; chamar: () => void; recusar: (erro: Error) => void };

/**
 * Um de cada vez em cada nome. Passa na frente a conta de menor `peso` e, no empate, quem chegou antes. Com `espera`
 * pedidos à frente, sai o de maior peso, que pode ser o que acabou de chegar. Quem vai embora sai da fila.
 */
export function criarFila(espera: number, peso: (conta: string) => number = () => 0) {
  const filas = new Map<string, Lugar[]>();
  return async function naVez<T>(nome: string, { conta, sinal }: Quem, fn: () => Promise<T>): Promise<T> {
    if (sinal.aborted) throw interrompido();
    const fila = filas.get(nome);
    if (!fila) filas.set(nome, []);
    else {
      if (fila.length >= espera) {
        const pesos = fila.map((e) => peso(e.conta));
        const maior = Math.max(...pesos);
        if (peso(conta) >= maior) throw cheia();
        fila.splice(pesos.lastIndexOf(maior), 1)[0]?.recusar(cheia());
      }
      await new Promise<void>((chegou, recusar) => {
        const sair = () => {
          fila.splice(fila.indexOf(lugar), 1);
          recusar(interrompido());
        };
        const parar = () => sinal.removeEventListener("abort", sair);
        const lugar: Lugar = { conta, desde: performance.now(), chamar: () => (parar(), chegou()), recusar: (erro) => (parar(), recusar(erro)) };
        fila.push(lugar);
        sinal.addEventListener("abort", sair, { once: true });
      });
    }
    try {
      return await fn();
    } finally {
      const esperando = filas.get(nome) ?? [];
      // Na ordem de chegada, o primeiro é sempre quem espera há mais tempo.
      const demorou = performance.now() - (esperando[0]?.desde ?? Infinity) >= ESPERA_LONGA;
      const pesos = esperando.map((e) => peso(e.conta));
      const [proximo] = esperando.splice(demorou ? 0 : pesos.indexOf(Math.min(...pesos)), 1);
      if (proximo) proximo.chamar();
      else filas.delete(nome);
    }
  };
}

/** Quanto cada conta calculou há pouco, em ms. O que passou perde metade do peso a cada `metadeS`. */
export function criarGastos(metadeS: number) {
  const gastos = new Map<string, { ms: number; em: number }>();
  const de = (conta: string) => {
    const { ms, em } = gastos.get(conta) ?? { ms: 0, em: 0 };
    return ms * 0.5 ** ((performance.now() - em) / 1000 / metadeS);
  };
  return {
    de,
    somar(conta: string, ms: number) {
      gastos.set(conta, { ms: de(conta) + ms, em: performance.now() });
      for (const outra of gastos.keys()) if (de(outra) < 1) gastos.delete(outra);
    },
  };
}

/** Planos já calculados, o último de cada edital. `chave` traz tudo que muda o plano: se ela mudou, o guardado não serve. */
export function criarProntos(maximo: number) {
  const guardados = new Map<string, { chave: string; corpo: Uint8Array }>();
  let total = 0;
  function tirar(nome: string) {
    total -= guardados.get(nome)?.corpo.byteLength ?? 0;
    guardados.delete(nome);
  }
  const nomeDe = (conta: string, edital: string) => `${conta}:${edital}`;
  return {
    ler(conta: string, edital: string, chave: string): Uint8Array | undefined {
      const nome = nomeDe(conta, edital);
      const achado = guardados.get(nome);
      if (achado?.chave !== chave) return undefined;
      // Vai para o fim: quando falta espaço, sai antes o que ninguém pede há mais tempo.
      guardados.delete(nome);
      guardados.set(nome, achado);
      return achado.corpo;
    },
    guardar(conta: string, edital: string, chave: string, corpo: Uint8Array) {
      const nome = nomeDe(conta, edital);
      tirar(nome);
      if (corpo.byteLength > maximo) return;
      guardados.set(nome, { chave, corpo });
      total += corpo.byteLength;
      for (const antigo of guardados.keys()) {
        if (total <= maximo) break;
        tirar(antigo);
      }
    },
    /** Sem `edital`, tudo da conta. */
    esquecer(conta: string, edital = "") {
      for (const nome of guardados.keys()) if (nome.startsWith(nomeDe(conta, edital))) tirar(nome);
    },
    bytes: () => total,
  };
}

/** Com cada rota em um pacote do Next, o global é o que faz todas dividirem a mesma fila e a mesma memória. */
const global = globalThis as typeof globalThis & { calculosDoApp?: ReturnType<typeof criarCalculos> };
function criarCalculos() {
  const gastos = criarGastos(LIMITES.fila.metadeS);
  return { daConta: criarFila(LIMITES.fila.conta), doServidor: criarFila(LIMITES.fila.total, gastos.de), gastos, prontos: criarProntos(LIMITES.prontos) };
}
export const calculos = () => (global.calculosDoApp ??= criarCalculos());

const PASSO_LONGO = 1_000;
/**
 * Roda cada parte de um cálculo e, entre elas, descansa pelo tempo que a parte levou. Assim o plano nunca ocupa mais
 * que metade do servidor, e os outros pedidos passam no intervalo. Depois de começar, vai até o fim mesmo se quem pediu
 * for embora: o plano fica pronto para a próxima vez.
 */
export const emPartes = <T>(quem: Quem, fn: (parte: <P>(calcular: () => P) => Promise<P>) => Promise<T>): Promise<T> =>
  calculos().doServidor("", quem, () =>
    fn(async (calcular) => {
      const inicio = performance.now();
      const resultado = calcular();
      const levou = performance.now() - inicio;
      calculos().gastos.somar(quem.conta, levou);
      await new Promise((pronto) => setTimeout(pronto, Math.min(PASSO_LONGO, levou)));
      return resultado;
    }),
  );
