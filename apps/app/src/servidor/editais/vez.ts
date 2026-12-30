import { ErroDaConta } from "../conta/erros";
import { LIMITES } from "./limites";

/** Um de cada vez em cada nome, na ordem de chegada. Com `espera` pedidos à frente, o próximo é recusado. */
export function criarFila(espera: number) {
  const filas = new Map<string, (() => void)[]>();
  return async function naVez<T>(nome: string, fn: () => Promise<T>): Promise<T> {
    const fila = filas.get(nome);
    if (!fila) filas.set(nome, []);
    else if (fila.length >= espera) throw new ErroDaConta("muitas_tentativas", { esperarS: 5 });
    else await new Promise<void>((chegou) => fila.push(chegou));
    try {
      return await fn();
    } finally {
      const proximo = filas.get(nome)?.shift();
      if (proximo) proximo();
      else filas.delete(nome);
    }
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
const criarCalculos = () => ({ daConta: criarFila(LIMITES.fila.conta), doServidor: criarFila(LIMITES.fila.total), prontos: criarProntos(LIMITES.prontos) });
export const calculos = () => (global.calculosDoApp ??= criarCalculos());

const PASSO_LONGO = 1_000;
/**
 * Roda cada parte de um cálculo e, entre elas, descansa pelo tempo que a parte levou. Assim o plano nunca ocupa mais
 * que metade do servidor, e os outros pedidos passam no intervalo.
 */
export const emPartes = <T>(fn: (parte: <P>(calcular: () => P) => Promise<P>) => Promise<T>): Promise<T> =>
  calculos().doServidor("", () =>
    fn(async (calcular) => {
      const inicio = performance.now();
      const resultado = calcular();
      await new Promise((pronto) => setTimeout(pronto, Math.min(PASSO_LONGO, performance.now() - inicio)));
      return resultado;
    }),
  );
