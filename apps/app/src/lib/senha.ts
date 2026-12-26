/** Os números vêm de servidor/conta/validacao.ts, passados pela página. */
export type LimitesDeSenha = { minimo: number; maximo: number };

/** Conta como o servidor: caracteres que a pessoa vê, e não bytes. O teste confere se os dois concordam. */
export const contarCaracteres = (senha: string) => [...senha.normalize("NFC")].length;

export function tamanhoErrado(senha: string, { minimo, maximo }: LimitesDeSenha): "senha_curta" | "senha_longa" | null {
  const total = contarCaracteres(senha);
  if (total < minimo) return "senha_curta";
  return total > maximo ? "senha_longa" : null;
}

/** Só o tamanho. Não diz se a senha é forte, porque não dá para medir isso aqui. */
export function dizerTamanho(senha: string, { minimo, maximo }: LimitesDeSenha): string {
  const total = contarCaracteres(senha);
  if (total < minimo) return `${total} de ${minimo} caracteres`;
  return total > maximo ? `${total} caracteres. O máximo é ${maximo}.` : `${total} caracteres, tamanho suficiente`;
}
