import { ErroDeRota } from "../conta/erros";

/**
 * Códigos estáveis: a tela traduz. O número é o status HTTP. As rotas daqui também devolvem os de conta/erros.ts:
 * dados_invalidos, sem_sessao, origem_recusada, corpo_grande, formato_recusado, muitas_tentativas e erro_interno.
 */
export const CODIGOS = {
  /** Não existe ou é de outra pessoa: a resposta é a mesma. */
  nao_encontrado: 404,
  /** Outro aparelho gravou antes. Vem com `versao`, a atual. */
  versao_antiga: 409,
  /** Falta a data confirmada ou uma matéria. */
  plano_incompleto: 409,
  /** Alguma tarefa não está no plano de agora. Nada foi marcado. */
  tarefa_fora_do_plano: 409,
  /** Editais ou registros demais nesta conta. */
  limite_atingido: 409,
} as const;
export type CodigoDosEditais = keyof typeof CODIGOS;

export class ErroDosEditais extends ErroDeRota {
  override name = "ErroDosEditais";
  constructor(codigo: CodigoDosEditais, extra?: ErroDeRota["extra"]) {
    super(codigo, CODIGOS[codigo], extra);
  }
}
