import type { CodigoDeErro, Limites } from "@/dados/tipos";

/** O que a pessoa lê para cada código do leitor (tabela em docs/design.md). */
export function explicarErro(codigo: CodigoDeErro, limites: Limites): { titulo: string; texto: string } {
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
    case "nao_e_pdf":
      return {
        titulo: "Este arquivo não é um PDF",
        texto: "Foto e documento do Word não funcionam aqui. Baixe o edital em PDF no site da banca.",
      };
    case "corrompido":
      return { titulo: "Não conseguimos abrir o arquivo", texto: "Ele pode ter sido baixado pela metade. Baixe de novo e envie outra vez." };
    case "tempo_esgotado":
      return { titulo: "A leitura demorou demais e parou", texto: "Acontece mais com edital escaneado. Envie de novo." };
    case "pedido_invalido":
      return { titulo: "Não conseguimos ler agora", texto: "A falha foi nossa. Envie de novo." };
    case "nao_e_edital":
      return { titulo: "Não achamos um concurso neste PDF", texto: "Ele não traz cargos nem matérias. Confira se é o edital de abertura." };
    case "conexao":
      return { titulo: "O envio parou no meio", texto: "A conexão caiu. Quando a internet voltar, envie de novo." };
  }
}

/** Só o que dá para saber sem abrir o arquivo. O leitor confere o resto. */
export function recusarArquivo(arquivo: { name: string; size: number }, limites: Limites): CodigoDeErro | null {
  if (!/\.pdf$/i.test(arquivo.name)) return "nao_e_pdf";
  return arquivo.size > limites.megabytes * 1024 * 1024 ? "grande_demais" : null;
}
