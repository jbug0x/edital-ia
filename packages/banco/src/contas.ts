import { createHash, randomBytes } from "node:crypto";
import type { Banco } from "./banco.ts";

/*
 * Acesso às tabelas de conta, só pelas funções das migrations 0003 a 0005. Aqui o token vira hash: nem a
 * consulta nem o log do Postgres veem o token. Prazos de sessão e de link ficam nelas.
 */

export type Finalidade = "cadastro" | "redefinicao";
export type Conta = { id: string; email: string };

/** Token aleatório de 256 bits, em 43 letras que podem ir em URL e cookie. */
export const novoToken = (): string => randomBytes(32).toString("base64url");
export const ehToken = (valor: string | undefined): valor is string => valor !== undefined && /^[\w-]{43}$/.test(valor);

const hash = (texto: string) => createHash("sha256").update(texto).digest();
const hashOpcional = (token: string | undefined) => (ehToken(token) ? hash(token) : null);

async function linha<T extends object>(db: Banco, funcao: string, parametros: unknown[]): Promise<T | undefined> {
  const marcas = parametros.map((_, i) => `$${i + 1}`).join(", ");
  const { rows } = await db.$client.query<T>(`select * from edital.${funcao}(${marcas})`, parametros);
  return rows[0];
}

async function valor<T>(db: Banco, funcao: string, parametros: unknown[]): Promise<T | undefined> {
  return (await linha<Record<string, T>>(db, funcao, parametros))?.[funcao];
}

/** Um contador. O nome, que pode ter e-mail ou IP, é guardado só em hash. */
export type Limite = { nome: string; maximo: number };

/**
 * Conta a tentativa em todos os limites, ou em nenhum se algum já encheu. Devolve 0 se pode seguir, ou os
 * segundos de espera. A janela vai até 1 hora. Limites em comum vêm sempre na mesma ordem.
 */
export async function tentar(db: Banco, limites: Limite[], janelaS: number): Promise<number> {
  const espera = await valor<number>(db, "tentar", [limites.map((l) => hash(l.nome)), limites.map((l) => l.maximo), janelaS]);
  if (espera === undefined) throw new Error("O limite de tentativas não respondeu");
  return espera;
}

export async function devolverTentativa(db: Banco, limites: Limite[]): Promise<void> {
  await linha(db, "devolver_tentativa", [limites.map((l) => hash(l.nome))]);
}

export async function contaParaEntrar(db: Banco, email: string, aparelho: string | undefined) {
  const achada = await linha<{ id: string; senha_hash: string; aparelho_conhecido: boolean }>(db, "conta_para_entrar", [
    email,
    hashOpcional(aparelho),
  ]);
  return achada && { id: achada.id, senhaHash: achada.senha_hash, aparelhoConhecido: achada.aparelho_conhecido };
}

/** Tokens de uma entrada: o da sessão e o que marca o aparelho como conhecido. */
export type Entrada = { sessao: string; aparelho: string };
export const novaEntrada = (): Entrada => ({ sessao: novoToken(), aparelho: novoToken() });

/** Falso se a senha mudou ou a conta sumiu desde a conferência. */
export async function abrirSessao(
  db: Banco,
  conta: { id: string; senhaHash: string },
  nova: Entrada,
  anterior: { sessao: string | undefined; aparelho: string | undefined },
): Promise<boolean> {
  return (
    (await valor<boolean>(db, "abrir_sessao", [
      conta.id,
      conta.senhaHash,
      hash(nova.sessao),
      hash(nova.aparelho),
      hashOpcional(anterior.sessao),
      hashOpcional(anterior.aparelho),
    ])) === true
  );
}

/** A conta dona da sessão, ou undefined se ela venceu, foi encerrada ou a conta não existe mais. */
export async function contaDaSessao(db: Banco, sessao: string | undefined): Promise<Conta | undefined> {
  if (!ehToken(sessao)) return undefined;
  return linha<Conta>(db, "conta_da_sessao", [hash(sessao)]);
}

export async function fecharSessao(db: Banco, sessao: string | undefined, todas: boolean): Promise<void> {
  if (ehToken(sessao)) await linha(db, "fechar_sessao", [hash(sessao), todas]);
}

/** Falso se o e-mail já tem conta. */
export async function pedirCadastro(db: Banco, email: string, senhaHash: string, token: string): Promise<boolean> {
  return (await valor<boolean>(db, "pedir_cadastro", [email, senhaHash, hash(token)])) === true;
}

/** Falso se o e-mail não tem conta nem cadastro esperando confirmação. */
export async function pedirRedefinicao(db: Banco, email: string, token: string): Promise<boolean> {
  return (await valor<boolean>(db, "pedir_redefinicao", [email, hash(token)])) === true;
}

/** Olha o link sem gastar. */
export async function lerLink(db: Banco, token: string, finalidade: Finalidade) {
  const link = await linha<{ email: string; senha_hash: string | null }>(db, "ler_link", [hash(token), finalidade]);
  return link && { email: link.email, senhaHash: link.senha_hash };
}

/** Gasta o link, cria a conta e abre a sessão. Falso se o link não vale mais. */
export async function confirmarCadastro(db: Banco, token: string, nova: Entrada): Promise<boolean> {
  return (await valor<boolean>(db, "confirmar_cadastro", [hash(token), hash(nova.sessao), hash(nova.aparelho)])) === true;
}

/** Gasta o link, grava a senha e derruba todas as sessões. Devolve o e-mail, ou undefined se o link não vale mais. */
export async function redefinirSenha(db: Banco, token: string, senhaHash: string, aparelho: string): Promise<string | undefined> {
  return (await valor<string | null>(db, "redefinir_senha", [hash(token), senhaHash, hash(aparelho)])) ?? undefined;
}

export async function senhaDaSessao(db: Banco, sessao: string | undefined) {
  if (!ehToken(sessao)) return undefined;
  const conta = await linha<{ email: string; senha_hash: string }>(db, "senha_da_sessao", [hash(sessao)]);
  return conta && { email: conta.email, senhaHash: conta.senha_hash };
}

/** Falso se a sessão acabou ou a senha atual já não é a conferida. */
export async function trocarSenha(db: Banco, sessao: string, atualHash: string, novaHash: string, nova: Entrada): Promise<boolean> {
  return (
    (await valor<boolean>(db, "trocar_senha", [hash(sessao), atualHash, novaHash, hash(nova.sessao), hash(nova.aparelho)])) === true
  );
}

/** Apaga a conta e tudo que é dela. Falso se a sessão acabou ou a senha atual já não é a conferida. */
export async function excluirConta(db: Banco, sessao: string, atualHash: string): Promise<boolean> {
  return (await valor<boolean>(db, "excluir_conta", [hash(sessao), atualHash])) === true;
}

/** Apaga sessões, aparelhos, links e contadores vencidos. Só o worker pode chamar. */
export async function limparContas(db: Banco): Promise<void> {
  await linha(db, "limpar_contas", []);
}
