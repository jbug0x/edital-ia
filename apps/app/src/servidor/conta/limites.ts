import "server-only";
import { devolverTentativa, tentar, type Limite } from "@edital/banco/contas";
import type { Banco } from "@edital/banco";
import { ErroDaConta } from "./erros";

const MINUTO = 60;

/**
 * Tentativas por janela. Toda contagem é por nome do contador, e não diz se a conta existe.
 *
 * Ninguém tranca a conta de outra pessoa: o limite por conta só atinge aparelho desconhecido, e um
 * endereço sozinho para no limite do par antes de encher o da conta. Com a conta sob ataque de muitos
 * endereços, quem está em aparelho novo entra redefinindo a senha por e-mail.
 */
export const LIMITES = {
  /** Só conta senha errada. O do IP é alto porque operadora de celular põe muita gente no mesmo. */
  entrar: { janelaS: 15 * MINUTO, ip: 50, par: 10, conta: 100, aparelho: 10 },
  cadastrar: { janelaS: 60 * MINUTO, ip: 20, email: 3 },
  /**
   * A janela por e-mail é igual à validade do link: enquanto o limite barra um novo envio, há um link
   * válido na caixa de entrada. Mudar um exige mudar o outro (migration 0003).
   */
  esqueci: { janelaS: 30 * MINUTO, ip: 20, email: 3 },
  link: { janelaS: 15 * MINUTO, ip: 50, link: 10 },
  trocar: { janelaS: 15 * MINUTO, sessao: 10 },
} as const;

export async function exigirVaga(db: Banco, limites: Limite[], janelaS: number): Promise<void> {
  const esperarS = await tentar(db, limites, janelaS);
  if (esperarS > 0) throw new ErroDaConta("muitas_tentativas", { esperarS });
}

/** Reserva a tentativa antes de conferir a senha, e devolve se não foi senha errada. */
export async function comTentativa<T>(db: Banco, limites: Limite[], janelaS: number, conferir: () => Promise<T | undefined>): Promise<T | undefined> {
  await exigirVaga(db, limites, janelaS);
  let errada = false;
  try {
    const resultado = await conferir();
    errada = resultado === undefined;
    return resultado;
  } finally {
    if (!errada) await devolverTentativa(db, limites);
  }
}
