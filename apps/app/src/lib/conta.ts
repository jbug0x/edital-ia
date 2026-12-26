import type { CodigoDeErro, ErroDeCampo } from "@/servidor/conta/erros";

import type { LimitesDeSenha } from "./senha";

/** Do servidor vêm só os tipos: o navegador não leva o código dele. */
export type Rota = "cadastrar" | "confirmar" | "entrar" | "esqueci-a-senha" | "redefinir-senha" | "sair" | "sair-de-todos" | "trocar-senha";
export type NomeDoCampo = "email" | "senha" | "senhaAtual" | "senhaNova";
type Codigo = CodigoDeErro | "sem_internet";
export type Falha = { codigo: Codigo; campos: Record<string, ErroDeCampo>; esperarS: number };

type Texto = { titulo: string; texto: string };
const NOSSA: Texto = { titulo: "Não deu certo agora", texto: "A falha é nossa. Tente de novo em alguns minutos." };
const TEXTOS: Record<Codigo, Texto> = {
  dados_invalidos: { titulo: "Confira os campos", texto: "Algum dado não chegou como devia. Corrija e tente de novo." },
  link_invalido: { titulo: "Este link não vale mais", texto: "Peça outro e abra a mensagem mais recente." },
  credenciais_invalidas: {
    titulo: "E-mail e senha não conferem",
    texto: "Confira os dois e tente de novo. Se você acabou de se cadastrar, abra antes o link que está no seu e-mail.",
  },
  sem_sessao: { titulo: "Você saiu da conta", texto: "Entre de novo para continuar." },
  origem_recusada: { titulo: "Este não é o endereço do site", texto: "Abra o site pelo endereço oficial e tente de novo." },
  senha_atual_incorreta: { titulo: "Esta não é a sua senha atual", texto: "Confira e tente de novo." },
  corpo_grande: NOSSA,
  formato_recusado: NOSSA,
  erro_interno: NOSSA,
  muitas_tentativas: { titulo: "Foram muitas tentativas seguidas", texto: "" },
  conta_indisponivel: { titulo: "As contas estão fora do ar", texto: "Tente de novo mais tarde." },
  envio_indisponivel: { titulo: "Não conseguimos enviar e-mails agora", texto: "Esta etapa depende da mensagem. Tente de novo mais tarde." },
  ocupado: { titulo: "Tem muita gente usando agora", texto: "Espere um minuto e tente de novo." },
  sem_internet: { titulo: "Não deu para enviar", texto: "Confira a internet e tente de novo." },
};

/** "Espere 1 minuto" ou "Espere 12 minutos", sempre para cima. */
const esperar = (segundos: number) => {
  const minutos = Math.max(1, Math.ceil(segundos / 60));
  return `Espere ${minutos} ${minutos === 1 ? "minuto" : "minutos"} e tente de novo.`;
};
export const dizerFalha = ({ codigo, esperarS }: Pick<Falha, "codigo" | "esperarS">): Texto =>
  codigo === "muitas_tentativas" ? { ...TEXTOS[codigo], texto: esperar(esperarS) } : TEXTOS[codigo];

export function dizerCampo(erro: ErroDeCampo | "vazio", campo: NomeDoCampo, limites?: LimitesDeSenha): string {
  switch (erro) {
    case "vazio":
      return campo === "email" ? "Informe seu e-mail." : "Digite a senha.";
    case "email_invalido":
      return "Confira o e-mail. Ele tem a forma nome@exemplo.com.";
    case "senha_curta":
      return limites ? `Use pelo menos ${limites.minimo} caracteres.` : "Digite a senha inteira.";
    case "senha_longa":
      return limites ? `Use no máximo ${limites.maximo} caracteres.` : "Essa senha é longa demais. Confira se você colou só a senha.";
    case "senha_obvia":
      return "Essa senha é fácil de adivinhar. Use uma frase sua, que não seja o e-mail.";
    case "invalido":
      return "Confira este campo.";
  }
}

const ehCodigo = (valor: unknown): valor is Codigo => typeof valor === "string" && Object.hasOwn(TEXTOS, valor);

/** Chama uma rota de conta. Devolve a falha, ou null se deu certo. */
export async function pedir(rota: Rota, corpo?: Record<string, string>): Promise<Falha | null> {
  let resposta: Response;
  try {
    resposta = await fetch(`/api/conta/${rota}`, {
      method: "POST",
      ...(corpo && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }),
    });
  } catch {
    return { codigo: "sem_internet", campos: {}, esperarS: 0 };
  }
  if (resposta.ok) return null;
  // Quem responde pode ser o Cloudflare, com HTML.
  const lido = (await resposta.json().catch(() => null)) as { erro?: unknown; campos?: Falha["campos"] } | null;
  return {
    codigo: ehCodigo(lido?.erro) ? lido.erro : "erro_interno",
    campos: lido?.campos ?? {},
    esperarS: Number(resposta.headers.get("Retry-After")) || 0,
  };
}

/** O token do link que foi por e-mail: "#token=...". Cortado ou ausente, não vale. */
export function lerToken(ancora: string): string | null {
  const token = new URLSearchParams(ancora.slice(1)).get("token");
  return token && /^[\w-]{43}$/.test(token) ? token : null;
}

/** Para onde ir depois de entrar. Só estes caminhos: um link de fora não escolhe outro. */
const DESTINOS: readonly string[] = ["/conta"];
export const destinoSeguro = (volta: string | string[] | undefined): string =>
  typeof volta === "string" && DESTINOS.includes(volta) ? volta : "/conta";
