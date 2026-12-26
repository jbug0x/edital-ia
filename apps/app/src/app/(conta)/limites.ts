import { SENHA_MAXIMA, SENHA_MINIMA } from "@/servidor/conta/validacao";

/** As páginas passam os números para as telas, e a validação fica no servidor. */
export const LIMITES_DE_SENHA = { minimo: SENHA_MINIMA, maximo: SENHA_MAXIMA };
