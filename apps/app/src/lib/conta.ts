import type { CodigoDeErro, ErroDeCampo } from "@/servidor/conta/erros";
import type { CodigoDosEditais } from "@/servidor/editais/erros";

import type { LimitesDeSenha } from "./senha";

/** Do servidor vêm só os tipos: o navegador não leva o código dele. */
export type Rota =
  | "cadastrar"
  | "confirmar"
  | "entrar"
  | "esqueci-a-senha"
  | "excluir"
  | "redefinir-senha"
  | "sair"
  | "sair-de-todos"
  | "trocar-senha";
export type NomeDoCampo = "email" | "senha" | "senhaAtual" | "senhaNova";
type Codigo = CodigoDeErro | CodigoDosEditais | "sem_internet";
export type Falha = { codigo: Codigo; campos: Record<string, ErroDeCampo>; esperarS: number };

type Texto = { titulo: string; texto: string };
const NOSSA: Texto = { titulo: "Não deu certo agora", texto: "A falha é nossa. Tente de novo em alguns minutos." };
const SEM_REDE: Texto = { titulo: "Não deu para enviar", texto: "Confira a internet e tente de novo." };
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
  interrompido: SEM_REDE,
  corpo_grande: NOSSA,
  formato_recusado: NOSSA,
  erro_interno: NOSSA,
  muitas_tentativas: { titulo: "Foram muitas tentativas seguidas", texto: "" },
  conta_indisponivel: { titulo: "As contas estão fora do ar", texto: "Tente de novo mais tarde." },
  envio_indisponivel: { titulo: "Não conseguimos enviar e-mails agora", texto: "Esta etapa depende da mensagem. Tente de novo mais tarde." },
  ocupado: { titulo: "Tem muita gente usando agora", texto: "Espere um minuto e tente de novo." },
  sem_internet: SEM_REDE,
  nao_encontrado: { titulo: "Este edital não existe mais", texto: "Ele foi apagado, talvez em outro aparelho." },
  versao_antiga: {
    titulo: "Este edital mudou em outro aparelho",
    texto: "A sua mudança de agora não foi salva, para não apagar a outra. Confira esta tela e salve de novo.",
  },
  plano_incompleto: { titulo: "Falta um dado para montar o plano", texto: "Informe a data da prova e pelo menos uma matéria." },
  tarefa_fora_do_plano: { titulo: "O plano mudou", texto: "Nada foi marcado. A tela já mostra o plano de agora." },
  limite_atingido: { titulo: "Sua conta chegou ao limite", texto: "Para continuar, apague um edital que você não usa mais." },
  leitura_em_andamento: { titulo: "Já estamos lendo um edital seu", texto: "Espere a leitura acabar ou cancele antes de continuar." },
  envios_demais: { titulo: "Você já enviou 5 PDFs em 24 horas", texto: "Tente de novo amanhã ou digite os dados do edital." },
  // Na tela de envio, quem fala é lib/erros-de-pdf.ts, com os limites da configuração.
  nao_e_pdf: { titulo: "Este arquivo não é um PDF", texto: "Baixe o edital em PDF no site da banca." },
  grande_demais: { titulo: "O arquivo passa de 50 MB", texto: "Veja se a banca oferece uma versão menor ou com os anexos separados." },
};
export const SEM_INTERNET: Falha = { codigo: "sem_internet", campos: {}, esperarS: 0 };

/** "12 minutos" ou "3 horas", sempre para cima. */
export function emQuantoTempo(segundos: number): string {
  const minutos = Math.max(1, Math.ceil(segundos / 60));
  const [n, um] = minutos < 60 ? [minutos, "minuto"] : [Math.ceil(minutos / 60), "hora"];
  return `${n} ${um}${n === 1 ? "" : "s"}`;
}
/** "Espere 1 minuto" ou "Espere 12 minutos", sempre para cima. */
const esperar = (segundos: number) => `Espere ${emQuantoTempo(segundos)} e tente de novo.`;
export const dizerFalha = ({ codigo, esperarS }: Pick<Falha, "codigo" | "esperarS">): Texto =>
  codigo === "muitas_tentativas" ? { ...TEXTOS[codigo], texto: esperar(esperarS) } : TEXTOS[codigo];

/** O que fazer quando a tela não abriu. */
export const dizerComoAbrir = (falha?: Falha): string =>
  !falha || falha.codigo === "sem_internet" ? "Confira a internet e tente de novo." : dizerFalha(falha).texto;

/** O mesmo, quando o que falhou foi guardar uma mudança: diz sempre que ela não ficou salva. */
export function dizerFalhaAoSalvar(falha: Falha): Texto {
  switch (falha.codigo) {
    case "sem_internet":
    case "interrompido":
      return { titulo: "Não deu para salvar", texto: "Esta mudança não foi salva. Confira a internet e tente de novo." };
    case "sem_sessao":
      return { titulo: "Você saiu da conta", texto: "Esta mudança não foi salva. Entre em outra aba, volte para esta e salve de novo." };
    case "corpo_grande":
      return { titulo: "Este edital ficou grande demais", texto: "Esta mudança não foi salva. Encurte os nomes dos assuntos ou junte alguns, e salve de novo." };
    case "muitas_tentativas":
      return { titulo: "Foram muitas mudanças seguidas", texto: `Esta não foi salva. ${esperar(falha.esperarS)}` };
    default:
      return dizerFalha(falha);
  }
}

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

/** O que o servidor recusou. Quem responde também pode ser o Cloudflare, com HTML. */
export function lerFalha(corpo: string, esperar: string | null): Falha {
  let lido = null as { erro?: unknown; campos?: Falha["campos"] } | null;
  try {
    lido = JSON.parse(corpo) as typeof lido;
  } catch {
    // Não é JSON.
  }
  return { codigo: ehCodigo(lido?.erro) ? lido.erro : "erro_interno", campos: lido?.campos ?? {}, esperarS: Number(esperar) || 0 };
}

export type Resposta<T> = { ok: true; dados: T } | { ok: false; falha: Falha };
type Pedido = {
  metodo?: "GET" | "POST" | "PUT" | "DELETE";
  corpo?: unknown;
  /** Desiste depois disto, em ms. Sem ele, espera o que for preciso. */
  desistirEm?: number;
  /** O pedido termina mesmo se a pessoa fechar a página. Só para corpo pequeno. */
  manter?: boolean;
};

/** Chama uma rota da API e traduz a resposta. Nunca lança erro. */
export async function chamar<T>(caminho: string, { metodo = "GET", corpo, desistirEm, manter }: Pedido = {}): Promise<Resposta<T>> {
  try {
    const resposta = await fetch(caminho, {
      method: metodo,
      ...(corpo !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }),
      ...(desistirEm && { signal: AbortSignal.timeout(desistirEm) }),
      ...(manter && { keepalive: true }),
    });
    if (resposta.ok) return { ok: true, dados: (resposta.status === 200 || resposta.status === 201 ? await resposta.json() : undefined) as T };
    return { ok: false, falha: lerFalha(await resposta.text().catch(() => ""), resposta.headers.get("Retry-After")) };
  } catch {
    return { ok: false, falha: SEM_INTERNET };
  }
}

/** Chama uma rota de conta. Devolve a falha, ou null se deu certo. */
export async function pedir(rota: Rota, corpo?: Record<string, string>): Promise<Falha | null> {
  const resposta = await chamar(`/api/conta/${rota}`, { metodo: "POST", corpo });
  return resposta.ok ? null : resposta.falha;
}

/** O token do link que foi por e-mail: "#token=...". Cortado ou ausente, não vale. */
export function lerToken(ancora: string): string | null {
  const token = new URLSearchParams(ancora.slice(1)).get("token");
  return token && /^[\w-]{43}$/.test(token) ? token : null;
}

/** O proxy diz à página qual é o caminho dela, para a volta depois de entrar. */
export const CABECALHO_DO_CAMINHO = "x-caminho-da-pagina";

/** Para onde ir depois de entrar. Só estes caminhos: um link de fora não escolhe outro. */
export const DESTINOS: readonly string[] = [
  "/hoje", "/plano", "/edital", "/conta", "/enviar", "/lendo", "/cargo", "/conferir", "/horas", "/quanto-ja-sabe", "/plano-pronto", "/nao-cabe", "/o-que-mudou",
];
export const destinoSeguro = (volta: string | string[] | undefined): string =>
  typeof volta === "string" && DESTINOS.includes(volta) ? volta : "/hoje";
/** Leva a entrar e volta para a tela em que a pessoa estava. */
export const paraEntrar = (caminho: string | undefined) => `/entrar?volta=${destinoSeguro(caminho)}`;
