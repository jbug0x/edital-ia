/** Formatos das respostas e códigos de erro das rotas POST /extrair e POST /paginas. */
/**
 * De onde veio a maior parte do texto da página. Uma página "texto" pode ter linhas lidas por OCR no fim. Em "nao_lida", o OCR não acabou a
 * tempo, e `texto` traz só o que era digital: a página pode ter mais.
 */
export type Origem = "texto" | "ocr" | "vazia" | "nao_lida";

export type PaginaExtraida = { numero: number; origem: Origem; texto: string };

export type RespostaExtrair = { totalPaginas: number; paginas: PaginaExtraida[] };

export type ImagemDePagina = { numero: number; tipo: "image/jpeg"; base64: string };

export type RespostaPaginas = { imagens: ImagemDePagina[] };

export const STATUS_POR_ERRO = {
  pedido_invalido: 400,
  grande_demais: 413,
  nao_e_pdf: 415,
  paginas_demais: 422,
  /** Páginas em imagem demais para ler no prazo. */
  ocr_demais: 422,
  /** Só com "?ocr=0": há página em imagem, e quem pediu não quis esperar pelo OCR agora. */
  precisa_de_ocr: 422,
  protegido_por_senha: 422,
  corrompido: 422,
  falha_interna: 500,
  ocupado: 503,
  tempo_esgotado: 504,
} as const;

export type CodigoDeErro = keyof typeof STATUS_POR_ERRO;

export type RespostaErro = { erro: CodigoDeErro };

/** Falha prevista. A mensagem é só o código, então pode ir para o log. */
export class ErroDoLeitor extends Error {
  readonly codigo: CodigoDeErro;
  constructor(codigo: CodigoDeErro) {
    super(codigo);
    this.codigo = codigo;
    this.name = "ErroDoLeitor";
  }
}
