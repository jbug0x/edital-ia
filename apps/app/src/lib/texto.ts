/** Quebra de linha e tabulação viram espaço: um nome é sempre uma linha só. */
export const emUmaLinha = (texto: string) => texto.replace(/[\t\n\v\f\r\u0085\u2028\u2029]+/g, " ").trim();
/** O que um nome não pode ter. O banco também recusa o caractere nulo e meio par de UTF-16. */
export const temCaractereInvalido = (texto: string) => /[\p{Cc}\p{Surrogate}]/u.test(texto);

/** Para o que a pessoa digita ou cola: fica só o que o servidor aceita. */
export const limparTexto = (texto: string) => emUmaLinha(texto).replace(/[\p{Cc}\p{Surrogate}]/gu, "").trim();
