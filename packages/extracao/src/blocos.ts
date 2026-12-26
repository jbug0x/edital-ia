import { numerarPagina, type Pagina } from "./linhas.ts";

/** `texto` é o que vai para a IA, com as linhas numeradas. `tokens` é a estimativa dele. */
export type Bloco = { paginas: number[]; texto: string; tokens: number };

/**
 * Teto de tokens estimados por bloco. O preço do Haiku 5.5 sobe quando o prompt passa de 100 mil:
 * https://platform.claude.com/docs/en/about-claude/pricing
 * Os 20 mil de folga cobrem instruções, schema e erro da estimativa.
 */
export const LIMITE_DE_TOKENS = 80_000;

/**
 * Estimativa por cima, sem chamar a API: palavra em letra latina e sequência de espaços valem um
 * token a cada 2 bytes, arredondando para cima, e o resto vale um token por byte. Só não conta o
 * espaço sozinho antes de palavra.
 * HIPÓTESE: um token por byte em tudo seria o teto garantido, mas dobraria o número de blocos. A
 * margem ainda não foi medida com o contador de tokens da Anthropic.
 */
export function estimarTokens(texto: string): number {
  let tokens = 0;
  let contados = 0;
  for (const [parte] of texto.matchAll(/[\p{Script=Latin}\p{M}]+| +/gu)) {
    const bytes = Buffer.byteLength(parte);
    contados += bytes;
    tokens += Math.ceil(bytes / 2);
  }
  const espacosDePalavra = texto.match(/(?<! ) (?=\p{Script=Latin})/gu)?.length ?? 0;
  return tokens - espacosDePalavra + Buffer.byteLength(texto) - contados;
}

/**
 * Numera as linhas e agrupa páginas em sequência sem passar do limite. O corte é só entre páginas,
 * então uma página que sozinha passa do limite é erro: cortá-la ou pulá-la esconderia dado.
 */
export function dividirEmBlocos(paginas: readonly Pagina[], limite = LIMITE_DE_TOKENS): Bloco[] {
  const blocos: Bloco[] = [];
  for (const pagina of paginas) {
    const texto = numerarPagina(pagina);
    const tokens = estimarTokens(texto);
    if (tokens > limite) throw new RangeError(`a página ${pagina.numero} passa sozinha do limite de tokens`);
    const atual = blocos.at(-1);
    if (atual && atual.tokens + tokens <= limite) {
      atual.paginas.push(pagina.numero);
      atual.texto += texto;
      atual.tokens += tokens;
    } else {
      blocos.push({ paginas: [pagina.numero], texto, tokens });
    }
  }
  return blocos;
}
