import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NOME_DO_APP } from "@edital/config";
import type { ConfiguracaoDeConta } from "./configuracao";
import { ErroDaConta } from "./erros";

export type Mensagem = { para: string; assunto: string; texto: string };
/** Um serviço de verdade entra aqui, com outra implementação. Não pode registrar a mensagem em log. */
export type Envio = (mensagem: Mensagem) => Promise<void>;

const PASTA = "emails-locais";

/** Só para o desenvolvimento: grava em vez de enviar. A pasta é ignorada pelo Git. */
const gravarEmArquivo: Envio = async ({ para, assunto, texto }) => {
  const pasta = path.join(/* turbopackIgnore: true */ process.cwd(), PASTA);
  await mkdir(pasta, { recursive: true, mode: 0o700 });
  const nome = `${new Date().toISOString().replace(/[:.]/g, "-")}-${randomBytes(3).toString("hex")}.txt`;
  await writeFile(path.join(pasta, nome), `NÃO ENVIADO: mensagem de desenvolvimento.\nPara: ${para}\nAssunto: ${assunto}\n\n${texto}\n`, { mode: 0o600 });
};

/** Falha fechado: sem envio, não há cadastro nem redefinição. */
export function obterEnvio(configuracao: ConfiguracaoDeConta): Envio {
  if (configuracao.emailEmArquivo) return gravarEmArquivo;
  throw new ErroDaConta("envio_indisponivel");
}

/** Páginas que recebem o token. As telas precisam existir nestes endereços. */
export const PAGINA_DE_CONFIRMACAO = "/confirmar";
export const PAGINA_DE_REDEFINICAO = "/redefinir-senha";

/** O token vai depois do #, que o navegador não envia: não aparece em log de servidor nem em Referer. */
const link = (origem: string, pagina: string, token: string) => `${origem}${pagina}#token=${token}`;

export const mensagens = {
  confirmar: (para: string, origem: string, token: string): Mensagem => ({
    para,
    assunto: `Confirme seu e-mail no ${NOME_DO_APP}`,
    texto: `Para terminar o cadastro, abra o link e digite a senha que você escolheu. Ele vale por 24 horas.\n\n${link(origem, PAGINA_DE_CONFIRMACAO, token)}\n\nSe a senha não for aceita, use “Esqueci a senha” em ${origem} para criar outra.\n\nSe não foi você, ignore esta mensagem: nenhuma conta será criada.`,
  }),
  jaTemConta: (para: string, origem: string): Mensagem => ({
    para,
    assunto: `Você já tem conta no ${NOME_DO_APP}`,
    texto: `Alguém tentou criar uma conta com este e-mail, mas ela já existe. Para entrar ou trocar a senha, acesse:\n\n${origem}\n\nSe não foi você, ignore esta mensagem: nada mudou na sua conta.`,
  }),
  redefinir: (para: string, origem: string, token: string): Mensagem => ({
    para,
    assunto: `Nova senha no ${NOME_DO_APP}`,
    texto: `Para criar uma nova senha, abra o link. Ele vale por 30 minutos e só funciona uma vez.\n\n${link(origem, PAGINA_DE_REDEFINICAO, token)}\n\nSe não foi você, ignore esta mensagem: sua senha continua a mesma.`,
  }),
  senhaMudou: (para: string, origem: string): Mensagem => ({
    para,
    assunto: `Sua senha do ${NOME_DO_APP} mudou`,
    texto: `A senha da sua conta acabou de mudar, e os outros aparelhos foram desconectados.\n\nSe não foi você, peça uma nova senha agora em ${origem}`,
  }),
};
