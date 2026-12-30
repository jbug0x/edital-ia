/** Códigos estáveis: a tela traduz. O número é o status HTTP. */
export const CODIGOS = {
  dados_invalidos: 400,
  link_invalido: 400,
  credenciais_invalidas: 401,
  sem_sessao: 401,
  origem_recusada: 403,
  senha_atual_incorreta: 403,
  /** O envio parou no meio, demorou demais, ou quem pediu foi embora. */
  interrompido: 408,
  corpo_grande: 413,
  formato_recusado: 415,
  muitas_tentativas: 429,
  erro_interno: 500,
  conta_indisponivel: 503,
  envio_indisponivel: 503,
  ocupado: 503,
} as const;
export type CodigoDeErro = keyof typeof CODIGOS;

/** Erros por campo, em `campos`, quando o código é dados_invalidos. */
export type ErroDeCampo = "email_invalido" | "senha_curta" | "senha_longa" | "senha_obvia" | "invalido";

type Extra = { campos?: Record<string, ErroDeCampo>; esperarS?: number; problemas?: { caminho: string; motivo: string }[]; versao?: number };

/** Erro com resposta pronta. Nada aqui pode trazer texto do edital nem dado da pessoa. */
export class ErroDeRota extends Error {
  override name = "ErroDeRota";
  readonly codigo: string;
  readonly status: number;
  readonly extra: Extra;
  constructor(codigo: string, status: number, extra: Extra = {}) {
    super(codigo);
    this.codigo = codigo;
    this.status = status;
    this.extra = extra;
  }
}

export class ErroDaConta extends ErroDeRota {
  override name = "ErroDaConta";
  constructor(codigo: CodigoDeErro, extra?: Extra) {
    super(codigo, CODIGOS[codigo], extra);
  }
}
