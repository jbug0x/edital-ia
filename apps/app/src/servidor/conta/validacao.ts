import { z } from "zod";
import type { ErroDeCampo } from "./erros";

/** Mínimo da OWASP e do NIST (SP 800-63B-4) para senha sem segundo fator. */
export const SENHA_MINIMA = 15;
export const SENHA_MAXIMA = 128;

const erro = (codigo: ErroDeCampo) => ({ error: codigo });
/** Conta caracteres como a pessoa vê, e não bytes. */
const tamanho = (senha: string) => [...senha.normalize("NFC")].length;

const email = z.string(erro("email_invalido")).trim().toLowerCase().max(254, erro("email_invalido")).pipe(z.email(erro("email_invalido")));
const token = z.string(erro("invalido")).regex(/^[\w-]{43}$/, erro("invalido"));
/** Para conferir uma senha que já existe. O mínimo não se aplica, para poder mudar um dia. */
const senhaExistente = z.string(erro("invalido")).min(1, erro("invalido")).max(4 * SENHA_MAXIMA, erro("senha_longa"));
const senhaNova = z
  .string(erro("senha_curta"))
  .refine((s) => tamanho(s) >= SENHA_MINIMA, erro("senha_curta"))
  .refine((s) => tamanho(s) <= SENHA_MAXIMA, erro("senha_longa"));

export const cadastro = z
  .strictObject({ email, senha: senhaNova })
  .refine((v) => v.senha.trim().toLowerCase() !== v.email, { path: ["senha"], ...erro("senha_obvia") });
export const confirmacao = z.strictObject({ token, senha: senhaExistente });
export const entrada = z.strictObject({ email, senha: senhaExistente });
export const pedidoDeRedefinicao = z.strictObject({ email });
export const redefinicao = z.strictObject({ token, senha: senhaNova });
export const trocaDeSenha = z.strictObject({ senhaAtual: senhaExistente, senhaNova });
export const exclusao = z.strictObject({ senhaAtual: senhaExistente });
