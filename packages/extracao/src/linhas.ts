export type Pagina = { numero: number; texto: string };

/** Espaços entre colunas que ficam depois de compactar. Dois bastam para separar células. */
const ENTRE_COLUNAS = 2;

/** Iguala os espaços do Unicode e tira caracteres invisíveis, que gastam tokens e escondem texto da pessoa. */
const limpar = (texto: string) =>
  texto
    .replace(/(?!\n)[\s\x1C-\x1F\x85]/g, " ")
    // O hífen opcional no fim da linha é o de uma palavra partida.
    .replace(/\u00AD(?=\n)/g, "-")
    // Entre dígitos vira espaço: sem ele, "10" e "20" virariam 1020.
    .replace(/(?<=\p{N})(?:(?!\n)[\p{Cf}\p{Cc}])+(?=\p{N})/gu, " ")
    .replace(/(?!\n)[\p{Cf}\p{Cc}]/gu, "")
    .split("\n");

/**
 * Encurta as faixas verticais em branco na página inteira. Cada coluna anda junto em todas as
 * linhas, então o número continua embaixo do título dele.
 */
function compactar(linhas: string[]): string[] {
  const largura = linhas.reduce((maior, linha) => Math.max(maior, linha.length), 0);
  const usada = new Uint8Array(largura);
  for (const linha of linhas) {
    for (let i = 0; i < linha.length; i++) if (linha[i] !== " ") usada[i] = 1;
  }
  const mantida = new Uint8Array(largura);
  // A margem esquerda em branco sai toda.
  let vazias = ENTRE_COLUNAS;
  for (let i = 0; i < largura; i++) {
    vazias = usada[i] ? 0 : vazias + 1;
    mantida[i] = vazias <= ENTRE_COLUNAS ? 1 : 0;
  }
  return linhas.map((linha) => {
    let saida = "";
    let inicio = 0;
    for (let i = 0; i <= linha.length; i++) {
      if (i < linha.length && mantida[i]) continue;
      saida += linha.slice(inicio, i);
      inicio = i + 1;
    }
    return saida.trimEnd();
  });
}

/** Linhas da página na forma que a IA vê, com "" onde havia linha em branco. */
const lerLinhas = (texto: string) => compactar(limpar(texto));

/** Só as linhas com texto. A linha 1 da IA é a posição 0 desta lista. */
export const linhasDaPagina = (texto: string): string[] => lerLinhas(texto).filter((linha) => linha !== "");

/**
 * Texto da página para o prompt, com cada linha numerada. Como toda linha do PDF começa com o
 * número dela, o edital não consegue imitar a marca de início de página.
 */
export function numerarPagina({ numero, texto }: Pagina): string {
  const partes = [`=== PÁGINA ${numero} ===`];
  let linha = 0;
  for (const conteudo of lerLinhas(texto)) {
    if (conteudo !== "") partes.push(`${++linha}|${conteudo}`);
    // Uma linha em branco separa as linhas da tabela. Mais de uma não acrescenta nada.
    else if (partes.at(-1) !== "") partes.push("");
  }
  return `${partes.join("\n").trimEnd()}\n`;
}
