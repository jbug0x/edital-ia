import type { LIMITES } from "./limites.ts";

export type Papel = keyof typeof LIMITES;
export type Credencial = { variavel: string; usuario: Papel; senha: string; banco: string };

/** Separa a URL já validada. Os erros citam só o nome da variável. */
export function lerCredencial(variavel: string, url: string, usuarioEsperado: Papel): Credencial {
  const partes = new URL(url);
  let usuario: string, senha: string, banco: string;
  try {
    usuario = decodeURIComponent(partes.username);
    senha = decodeURIComponent(partes.password);
    banco = decodeURIComponent(partes.pathname.slice(1));
  } catch {
    throw new Error(`${variavel} tem caractere especial sem codificação de URL`);
  }
  if (usuario !== usuarioEsperado) throw new Error(`${variavel} deve usar o papel ${usuarioEsperado}`);
  if (!senha) throw new Error(`${variavel} está sem senha`);
  return { variavel, usuario: usuarioEsperado, senha, banco };
}
