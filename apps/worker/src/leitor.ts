import { setTimeout as esperar } from "node:timers/promises";

const TENTATIVAS = 10;

/** Espera o leitor responder. Lança se ele não responder em nenhuma tentativa ou se `sinal` abortar. */
export async function aguardarLeitor(urlLeitor: string, sinal: AbortSignal, intervaloMs = 2_000) {
  const endereco = new URL("/saude", urlLeitor);
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    try {
      const resposta = await fetch(endereco, { signal: AbortSignal.any([sinal, AbortSignal.timeout(2_000)]) });
      await resposta.body?.cancel();
      if (resposta.ok) return;
    } catch {
      sinal.throwIfAborted();
    }
    console.log(`Leitor ainda não respondeu (tentativa ${tentativa} de ${TENTATIVAS})`);
    if (tentativa < TENTATIVAS) await esperar(intervaloMs, undefined, { signal: sinal });
  }
  throw new Error("o leitor não respondeu em nenhuma tentativa");
}
