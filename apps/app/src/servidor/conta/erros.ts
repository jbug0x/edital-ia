/** Códigos estáveis: a tela traduz. O número é o status HTTP. */
export const CODIGOS = {
  dados_invalidos: 400,
  link_invalido: 400,
  credenciais_invalidas: 401,
  sem_sessao: 401,
  origem_recusada: 403,
  senha_atual_incorreta: 403,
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

export class ErroDaConta extends Error {
  override name = "ErroDaConta";
  readonly codigo: CodigoDeErro;
  readonly extra: { campos?: Record<string, ErroDeCampo>; esperarS?: number };
  constructor(codigo: CodigoDeErro, extra: ErroDaConta["extra"] = {}) {
    super(codigo);
    this.codigo = codigo;
    this.extra = extra;
  }
}
