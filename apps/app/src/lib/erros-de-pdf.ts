import type { CodigoDeErro, Limites } from "@/dados/tipos";

import { dizerFalha, emQuantoTempo, type Falha } from "./conta";

type Texto = { titulo: string; texto: string };

/** O que a pessoa lê para cada motivo de a leitura parar (tabela em docs/design.md). */
export function explicarErro(codigo: CodigoDeErro, limites: Limites): Texto {
  switch (codigo) {
    case "protegido_por_senha":
      return { titulo: "Este PDF tem senha", texto: "Baixe o edital de novo no site da banca ou salve uma cópia sem senha." };
    case "grande_demais":
      return {
        titulo: `O arquivo passa de ${limites.megabytes} MB`,
        texto: "Veja se a banca oferece uma versão menor ou com os anexos separados.",
      };
    case "paginas_demais":
      return { titulo: `O PDF passa de ${limites.paginas} páginas`, texto: "Envie só o edital, sem outros documentos no mesmo arquivo." };
    case "ocr_demais":
      return {
        titulo: "Este PDF tem muitas páginas escaneadas",
        texto: `Lemos até ${limites.escaneadas} páginas escaneadas por arquivo. Procure no site da banca um PDF em que dê para selecionar o texto.`,
      };
    case "nao_e_pdf":
      return {
        titulo: "Este arquivo não é um PDF",
        texto: "Foto e documento do Word não funcionam aqui. Baixe o edital em PDF no site da banca.",
      };
    case "corrompido":
      return { titulo: "Não conseguimos abrir o arquivo", texto: "Ele pode ter sido baixado pela metade. Baixe de novo e envie outra vez." };
    case "tempo_esgotado":
      return { titulo: "A leitura demorou demais e parou", texto: "Acontece mais com edital escaneado. Envie de novo." };
    case "falha_interna":
      return { titulo: "Não conseguimos ler agora", texto: "A falha foi nossa. Envie de novo." };
    case "nao_e_edital":
      return { titulo: "Não achamos um concurso neste PDF", texto: "Ele não traz cargos nem matérias. Confira se é o edital de abertura." };
    case "conexao":
      return { titulo: "O envio parou no meio", texto: "A conexão caiu. Quando a internet voltar, envie de novo." };
  }
}

/** Depois de recebido, "grande demais" fala do texto, e não do tamanho do arquivo, que já foi conferido. */
export const explicarLeitura = (codigo: CodigoDeErro, limites: Limites): Texto =>
  codigo === "grande_demais"
    ? { titulo: "Este PDF tem texto demais", texto: "Envie só o edital de abertura, sem os anexos nem outros documentos no mesmo arquivo." }
    : explicarErro(codigo, limites);

/** Páginas escaneadas que o leitor largou por falta de tempo. O que está nelas a pessoa precisa ver no PDF. */
export function explicarNaoLidas(paginas: readonly number[]): string {
  const lista = new Intl.ListFormat("pt-BR").format(paginas.map(String));
  return paginas.length === 1
    ? `Não conseguimos ler a página ${lista} por inteiro. Confira no PDF o que está nela.`
    : `Não conseguimos ler as páginas ${lista} por inteiro. Confira no PDF o que está nelas.`;
}

/** Por que o envio não deu certo, e o que fazer. */
export function explicarEnvio({ codigo, esperarS }: Pick<Falha, "codigo" | "esperarS">, limites: Limites): Texto {
  switch (codigo) {
    case "nao_e_pdf":
    case "grande_demais":
      return explicarErro(codigo, limites);
    case "interrompido":
    case "sem_internet":
      return { titulo: "O envio parou no meio", texto: "A internet caiu ou ficou lenta demais. Confira a conexão e envie de novo." };
    case "sem_sessao":
      return { titulo: "Você saiu da conta", texto: "O PDF não foi enviado. Entre de novo, e você volta para esta tela." };
    case "leitura_em_andamento":
      return { titulo: "Já tem um PDF seu chegando", texto: "Espere esse envio acabar ou pare ele na outra aba." };
    case "envios_demais":
      return {
        titulo: `Você já enviou ${limites.porDia} PDFs em 24 horas`,
        texto: `Dá para enviar outro em ${emQuantoTempo(esperarS)}. Se não quiser esperar, digite os dados.`,
      };
    case "ocupado":
      return { titulo: "Tem muita gente enviando agora", texto: `Espere ${emQuantoTempo(esperarS)} e envie de novo.` };
    case "nao_encontrado":
      return { titulo: "O envio de PDF está desligado agora", texto: "Por enquanto, digite os dados do edital." };
    default:
      return dizerFalha({ codigo, esperarS });
  }
}

/** Só o que dá para saber sem abrir o arquivo. O leitor confere o resto. */
export function recusarArquivo(arquivo: { name: string; size: number }, limites: Limites): "nao_e_pdf" | "grande_demais" | null {
  if (!/\.pdf$/i.test(arquivo.name)) return "nao_e_pdf";
  return arquivo.size > limites.megabytes * MB ? "grande_demais" : null;
}
/** O mesmo, mais o começo do arquivo, como o servidor confere: evita enviar tudo para depois recusar. */
export async function conferirArquivo(arquivo: File, limites: Limites): Promise<ReturnType<typeof recusarArquivo>> {
  const recusa = recusarArquivo(arquivo, limites);
  if (recusa) return recusa;
  // Se o navegador não conseguir ler agora, quem diz é o envio.
  const inicio = await arquivo.slice(0, 1024).text().catch(() => "%PDF-");
  return inicio.includes("%PDF-") ? null : "nao_e_pdf";
}

const MB = 1024 * 1024;
/** "12 de 38 MB". Arquivo pequeno ganha uma casa: "0,4 de 1,2 MB". O que já foi arredonda para baixo. */
export function dizerMegabytes(enviados: number, total: number): string {
  const casas = total < 10 * MB ? 1 : 0;
  const escrever = (bytes: number, arredondar: (n: number) => number) =>
    (arredondar((bytes / MB) * 10 ** casas) / 10 ** casas).toLocaleString("pt-BR", { minimumFractionDigits: casas });
  return `${escrever(Math.min(enviados, total), Math.floor)} de ${escrever(total, Math.ceil)} MB`;
}
