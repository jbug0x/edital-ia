import "server-only";
import { devolverTentativa, tentar, type Limite } from "@edital/banco/contas";
import type { Banco } from "@edital/banco";
import { porEndereco, type Endereco } from "./endereco";
import { ErroDaConta } from "./erros";

const MINUTO = 60;

/**
 * Tentativas por janela. Toda contagem é por nome do contador, e não diz se a conta existe. Uma recusa
 * não gasta nenhum limite. `ip` e `par` valem por IPv4 ou /64, e o /48 inteiro pode o triplo (endereco.ts).
 *
 * Ninguém tranca a conta de outra pessoa: o limite por conta só atinge aparelho desconhecido, e um
 * endereço, ou um /48, para no limite do par antes de encher o da conta. Com a conta sob ataque de muitas
 * redes, quem está em aparelho novo entra redefinindo a senha por e-mail.
 */
export const LIMITES = {
  /** Só conta senha errada. O do IP é alto porque operadora de celular põe muita gente no mesmo. */
  entrar: { janelaS: 15 * MINUTO, ip: 50, par: 10, conta: 100, aparelho: 10 },
  /**
   * Todo cálculo de senha, certa ou errada, em qualquer rota. São 20 por minuto, folga para muita gente no
   * mesmo IP. Quatro núcleos fazem perto de 45 por segundo: os 600 são 1,5% do que cabe na janela. A segunda
   * metade fica para aparelho conhecido: quem não tem conta não a gasta.
   */
  calculo: { janelaS: 15 * MINUTO, ip: 300, ipDeConhecido: 600 },
  cadastrar: { janelaS: 60 * MINUTO, ip: 20, email: 3 },
  /**
   * Só conta mensagem enviada. A janela por e-mail é igual à validade do link: enquanto o limite barra um
   * novo envio, há um link válido na caixa de entrada. Mudar um exige mudar o outro (migration 0003).
   */
  esqueci: { janelaS: 30 * MINUTO, ip: 20, email: 3 },
  link: { janelaS: 15 * MINUTO, ip: 50, link: 10 },
  trocar: { janelaS: 15 * MINUTO, sessao: 10 },
} as const;

export async function exigirVaga(db: Banco, limites: Limite[], janelaS: number): Promise<void> {
  const esperarS = await tentar(db, limites, janelaS);
  if (esperarS > 0) throw new ErroDaConta("muitas_tentativas", { esperarS });
}

/** Conta antes de rodar. Se `fn` falhar, devolve a contagem. */
export async function comContagem<T>(db: Banco, limites: Limite[], janelaS: number, fn: () => Promise<T>): Promise<T> {
  await exigirVaga(db, limites, janelaS);
  try {
    return await fn();
  } catch (erro) {
    await devolverTentativa(db, limites);
    throw erro;
  }
}

/** Envolve cada cálculo de senha. */
export function comCalculo<T>(db: Banco, endereco: Endereco, calcular: () => Promise<T>, aparelhoConhecido = false): Promise<T> {
  const { janelaS, ip, ipDeConhecido } = LIMITES.calculo;
  return comContagem(db, porEndereco("calculo", endereco, aparelhoConhecido ? ipDeConhecido : ip), janelaS, calcular);
}

/** Reserva a tentativa antes de conferir, e só a mantém se `conferir` devolver undefined. */
export async function comTentativa<T>(db: Banco, limites: Limite[], janelaS: number, conferir: () => Promise<T | undefined>): Promise<T | undefined> {
  const resultado = await comContagem(db, limites, janelaS, conferir);
  if (resultado !== undefined) await devolverTentativa(db, limites);
  return resultado;
}
