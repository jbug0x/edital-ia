import "server-only";
import { comUsuario, type Transacao } from "@edital/banco";
import { contaDaSessao, type Conta } from "@edital/banco/contas";
import { cookies } from "next/headers";
import { cache } from "react";
import { obterBanco } from "../banco";
import { COOKIE_DA_SESSAO } from "./cookies";
import { ErroDaConta } from "./erros";

export type { Conta };

/**
 * Quem está logado, ou undefined. Para páginas, layouts e rotas. Confere no banco uma vez por pedido.
 * Chame em cada página que mostra dado da pessoa: layout não protege as páginas de dentro.
 */
export const obterConta = cache(async (): Promise<Conta | undefined> => {
  const token = (await cookies()).get(COOKIE_DA_SESSAO)?.value;
  return contaDaSessao(obterBanco(), token);
});

/** Lê e grava dados da pessoa logada. É por aqui, e não por comUsuario com um id solto, que as telas chegam aos dados. */
export async function comContaLogada<T>(fn: (tx: Transacao, conta: Conta) => Promise<T>): Promise<T> {
  const conta = await obterConta();
  if (!conta) throw new ErroDaConta("sem_sessao");
  return comUsuario(obterBanco(), conta.id, (tx) => fn(tx, conta));
}

/**
 * Como comContaLogada, para resposta que sai em partes: depois que ela começa, o cookie do pedido já não está à mão. Chame no pedido e use o
 * que ela devolve em cada parte. A sessão é conferida de novo todas as vezes: quem saiu da conta não recebe o resto.
 */
export async function fixarSessao(): Promise<typeof comContaLogada> {
  const token = (await cookies()).get(COOKIE_DA_SESSAO)?.value;
  return async (fn) => {
    const conta = await contaDaSessao(obterBanco(), token);
    if (!conta) throw new ErroDaConta("sem_sessao");
    return comUsuario(obterBanco(), conta.id, (tx) => fn(tx, conta));
  };
}
