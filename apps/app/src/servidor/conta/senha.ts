import "server-only";
import crypto from "node:crypto";
import { porEndereco, type Endereco } from "./endereco";
import { ErroDaConta } from "./erros";

/** OWASP Password Storage Cheat Sheet, conferido em 26/12/2026: m=19456 (19 MiB), t=2, p=1. */
const ATUAL = { memory: 19_456, passes: 2, parallelism: 1 };
const TAMANHO = 32;

/** Dois cálculos usam 38 MiB e deixam livres duas das quatro threads do Node. */
const SIMULTANEOS = 2;
/** Cada cálculo leva centésimos de segundo: a fila cheia anda em poucos segundos. */
const NA_FILA = 100;
/** Em andamento e em espera, por endereço. Muita gente no mesmo IP raramente entra no mesmo décimo de segundo. */
const POR_ENDERECO = 4;

type Espera = { seguir: () => void; desistir: (erro: Error) => void; sair: () => void };

/**
 * Vagas de cálculo, em rodízio entre endereços: quem manda muitos pedidos espera atrás dos próprios.
 * Os /64 de um /48 dividem a mesma vez, porque uma pessoa só pode ter o /48 inteiro.
 */
export class Vagas {
  #livres: number;
  #esperando = 0;
  /** A ordem do Map é a ordem do rodízio. */
  readonly #filas = new Map<string, Espera[]>();
  readonly #ocupadas = new Map<string, number>();
  readonly #maximoNaFila: number;
  readonly #porEndereco: number;
  constructor(vagas: number, maximoNaFila: number, porEndereco: number) {
    this.#livres = vagas;
    this.#maximoNaFila = maximoNaFila;
    this.#porEndereco = porEndereco;
  }

  async usar<T>(endereco: Endereco, fn: () => Promise<T>): Promise<T> {
    const limites = porEndereco("vagas", endereco, this.#porEndereco);
    if (limites.some((l) => (this.#ocupadas.get(l.nome) ?? 0) >= l.maximo)) throw ocupado();
    for (const { nome } of limites) this.#ocupadas.set(nome, (this.#ocupadas.get(nome) ?? 0) + 1);
    const sair = () => {
      for (const { nome } of limites) {
        const restam = (this.#ocupadas.get(nome) ?? 0) - 1;
        if (restam > 0) this.#ocupadas.set(nome, restam);
        else this.#ocupadas.delete(nome);
      }
    };
    if (this.#livres > 0) this.#livres--;
    else await this.#esperar(endereco.rede ?? endereco.ip, sair);
    try {
      return await fn();
    } finally {
      sair();
      this.#passarAVez();
    }
  }

  async #esperar(quem: string, sair: () => void): Promise<void> {
    if (this.#esperando >= this.#maximoNaFila && !this.#abrirEspaco(quem)) {
      sair();
      throw ocupado();
    }
    this.#esperando++;
    await new Promise<void>((seguir, desistir) => {
      const fila = this.#filas.get(quem);
      const espera = { seguir, desistir, sair };
      if (fila) fila.push(espera);
      else this.#filas.set(quem, [espera]);
    });
  }

  /** Com a fila cheia, quem tem mais pedidos esperando cede o último a quem tem menos. */
  #abrirEspaco(quem: string): boolean {
    let maior: Espera[] = [];
    for (const fila of this.#filas.values()) if (fila.length > maior.length) maior = fila;
    // Sobra pelo menos um na fila que cede, por isso ela nunca fica vazia no Map.
    if (maior.length <= (this.#filas.get(quem)?.length ?? 0) + 1) return false;
    const cedida = maior.pop();
    this.#esperando--;
    cedida?.sair();
    cedida?.desistir(ocupado());
    return true;
  }

  /** A vaga passa direto ao primeiro do próximo endereço, que volta para o fim do rodízio. */
  #passarAVez(): void {
    const [proximo] = this.#filas;
    if (!proximo) {
      this.#livres++;
      return;
    }
    const [quem, fila] = proximo;
    const espera = fila.shift();
    this.#filas.delete(quem);
    if (fila.length > 0) this.#filas.set(quem, fila);
    this.#esperando--;
    espera?.seguir();
  }
}

const ocupado = () => new ErroDaConta("ocupado", { esperarS: 5 });

// O build separa as rotas em arquivos: sem o global, cada uma poderia ter as próprias vagas.
const global = globalThis as typeof globalThis & { vagasDeSenha?: Vagas };
const vagas = () => (global.vagasDeSenha ??= new Vagas(SIMULTANEOS, NA_FILA, POR_ENDERECO));

function calcular(endereco: Endereco, senha: string, sal: Buffer, parametros: typeof ATUAL): Promise<Buffer> {
  if (typeof crypto.argon2 !== "function") throw new Error("O login exige Node 24.7 ou mais novo, que traz o Argon2");
  return vagas().usar(
    endereco,
    () =>
      new Promise((ok, falha) => {
        // NFC: a mesma letra acentuada tem mais de uma forma, conforme o teclado.
        const message = senha.normalize("NFC");
        crypto.argon2("argon2id", { message, nonce: sal, tagLength: TAMANHO, ...parametros }, (erro, chave) => {
          if (erro) falha(erro);
          else ok(chave);
        });
      }),
  );
}

const semPreenchimento = (b: Buffer) => b.toString("base64").replace(/=+$/, "");

/** Devolve o hash no formato PHC, que guarda junto os parâmetros e o sal. */
export async function gerarHash(endereco: Endereco, senha: string): Promise<string> {
  const sal = crypto.randomBytes(16);
  const chave = await calcular(endereco, senha, sal, ATUAL);
  return `$argon2id$v=19$m=${ATUAL.memory},t=${ATUAL.passes},p=${ATUAL.parallelism}$${semPreenchimento(sal)}$${semPreenchimento(chave)}`;
}

/** Hash de ninguém, com os parâmetros atuais: gasta o mesmo tempo quando o e-mail não tem conta. */
const DE_NINGUEM = `$argon2id$v=19$m=${ATUAL.memory},t=${ATUAL.passes},p=${ATUAL.parallelism}$${"A".repeat(22)}$${"A".repeat(43)}`;

export async function conferirSenha(endereco: Endereco, senha: string, hash: string | null | undefined): Promise<boolean> {
  const partes = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([\w+/]+)\$([\w+/]+)$/.exec(hash ?? DE_NINGUEM);
  if (!partes) throw new Error("Hash de senha em formato desconhecido");
  const [, m, t, p, sal = "", esperada = ""] = partes;
  const chave = await calcular(endereco, senha, Buffer.from(sal, "base64"), { memory: Number(m), passes: Number(t), parallelism: Number(p) });
  const guardada = Buffer.from(esperada, "base64");
  return guardada.length === chave.length && crypto.timingSafeEqual(guardada, chave) && Boolean(hash);
}
