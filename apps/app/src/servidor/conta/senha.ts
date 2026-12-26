import "server-only";
import crypto from "node:crypto";
import { ErroDaConta } from "./erros";

/** OWASP Password Storage Cheat Sheet, conferido em 26/12/2026: m=19456 (19 MiB), t=2, p=1. */
const ATUAL = { memory: 19_456, passes: 2, parallelism: 1 };
const TAMANHO = 32;

/** Dois cálculos usam 38 MiB e deixam livres duas das quatro threads do Node. */
const SIMULTANEOS = 2;
/** Cada cálculo leva centésimos de segundo. Fila maior que esta é ataque: melhor recusar. */
const NA_FILA = 40;

/** Conta e fila de cálculos. Separada para o teste. */
export class Vagas {
  #livres: number;
  readonly #fila: (() => void)[] = [];
  readonly #maximoNaFila: number;
  constructor(vagas: number, maximoNaFila: number) {
    this.#livres = vagas;
    this.#maximoNaFila = maximoNaFila;
  }

  async usar<T>(fn: () => Promise<T>): Promise<T> {
    if (this.#livres > 0) this.#livres--;
    else if (this.#fila.length >= this.#maximoNaFila) throw new ErroDaConta("ocupado", { esperarS: 5 });
    else await new Promise<void>((ok) => this.#fila.push(ok));
    try {
      return await fn();
    } finally {
      // A vaga passa direto para o próximo da fila.
      const proximo = this.#fila.shift();
      if (proximo) proximo();
      else this.#livres++;
    }
  }
}

// O build separa as rotas em arquivos: sem o global, cada uma poderia ter as próprias vagas.
const global = globalThis as typeof globalThis & { vagasDeSenha?: Vagas };
const vagas = () => (global.vagasDeSenha ??= new Vagas(SIMULTANEOS, NA_FILA));

function calcular(senha: string, sal: Buffer, parametros: typeof ATUAL): Promise<Buffer> {
  if (typeof crypto.argon2 !== "function") throw new Error("O login exige Node 24.7 ou mais novo, que traz o Argon2");
  return vagas().usar(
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
export async function gerarHash(senha: string): Promise<string> {
  const sal = crypto.randomBytes(16);
  const chave = await calcular(senha, sal, ATUAL);
  return `$argon2id$v=19$m=${ATUAL.memory},t=${ATUAL.passes},p=${ATUAL.parallelism}$${semPreenchimento(sal)}$${semPreenchimento(chave)}`;
}

/** Hash de ninguém, com os parâmetros atuais: gasta o mesmo tempo quando o e-mail não tem conta. */
const DE_NINGUEM = `$argon2id$v=19$m=${ATUAL.memory},t=${ATUAL.passes},p=${ATUAL.parallelism}$${"A".repeat(22)}$${"A".repeat(43)}`;

export async function conferirSenha(senha: string, hash: string | null | undefined): Promise<boolean> {
  const partes = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([\w+/]+)\$([\w+/]+)$/.exec(hash ?? DE_NINGUEM);
  if (!partes) throw new Error("Hash de senha em formato desconhecido");
  const [, m, t, p, sal = "", esperada = ""] = partes;
  const chave = await calcular(senha, Buffer.from(sal, "base64"), { memory: Number(m), passes: Number(t), parallelism: Number(p) });
  const guardada = Buffer.from(esperada, "base64");
  return guardada.length === chave.length && crypto.timingSafeEqual(guardada, chave) && Boolean(hash);
}
