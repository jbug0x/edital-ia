import { ErroDeRota } from "../conta/erros";

/**
 * Códigos estáveis: a tela traduz. O número é o status HTTP. As rotas daqui também devolvem os de conta/erros.ts:
 * dados_invalidos, sem_sessao, origem_recusada, corpo_grande, formato_recusado, muitas_tentativas,
 * interrompido, ocupado e erro_interno.
 */
export const CODIGOS = {
  /** Não existe ou é de outra pessoa: a resposta é a mesma. */
  nao_encontrado: 404,
  /** Já há um PDF desta conta chegando, na fila ou em leitura. Também recusa editar o edital que está sendo lido. */
  leitura_em_andamento: 409,
  /** 5 PDFs em 24 horas. Vem com Retry-After. */
  envios_demais: 429,
  /** Os mesmos nomes dos códigos do leitor. */
  nao_e_pdf: 415,
  grande_demais: 413,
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
