export type Numero = { valor: number; inicio: number; fim: number; duvidoso: boolean };

/**
 * Números soltos da linha. Ficam de fora os que fazem parte de outra coisa: data, hora, lei,
 * dinheiro, porcentagem, expoente, ordinal, "40h", "10-20" e a numeração do item no começo da linha.
 */
export function lerNumeros(linha: string): Numero[] {
  const numeros: Numero[] = [];
  for (const m of linha.matchAll(/[\p{N}][\p{N}.,/:]*/gu)) {
    const texto = m[0].replace(/[.,/:]+$/, "");
    const fim = m.index + texto.length;
    const antes = linha.slice(Math.max(0, m.index - 4), m.index);
    const depois = linha.slice(fim, fim + 3);
    if (/[\p{L}\p{No}$]$|\$ $|[\p{L}\p{N}][-\u2010-\u2015]$|[.,/]$/u.test(antes)) continue;
    if (/^[\p{L}\p{No}%‰°]|^ %|^[-\u2010-\u2015]\d/u.test(depois)) continue;
    if (/^\.\s/.test(depois) && linha.slice(0, m.index).trim() === "") continue;

    const comVirgula = /^(?:\d{1,9}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,4})?$/.test(texto);
    // "2.5" pode ser dois e meio ou o item 2.5.
    if (!comVirgula && !/^\d{1,3}\.\d{1,2}$/.test(texto)) continue;
    const valor = Number(comVirgula ? texto.replaceAll(".", "").replace(",", ".") : texto);
    numeros.push({ valor, inicio: m.index, fim, duvidoso: !comVirgula });
  }
  return numeros;
}

const MESES = "janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro".split(" ");

const DIA = String.raw`\d{1,2}[ºo°]?(?: ?\([^()\d]{1,40}\))?`;
/** Um dia ou vários: "12 e 13", "9, 10 e 11", "12 a 14". */
const DIAS = String.raw`(?<![\p{N}.,/-])(${DIA}(?: ?(?:,|e|a|à|ou|até|[-\u2010-\u2015]) ?${DIA}){0,9})`;
const NUMERICA = new RegExp(String.raw`${DIAS} ?([/.-]) ?(\d{1,2})(?: ?\2 ?(\d{4}|\d{2})(?!\p{N})|(?![\p{N}]| ?[/.-] ?\d))`, "gu");
const POR_EXTENSO = new RegExp(String.raw`${DIAS} de (\p{L}{4,9})(?:(?: de|,)? (\d{4})(?!\p{N}))?`, "giu");

/**
 * Datas do texto em AAAA-MM-DD, ou só "-MM-DD" quando o ano não está junto. Ficam de fora as que
 * não existem no calendário. Aceita "21/02/2027", "12 e 13/10" e "24 (vinte e quatro) de janeiro de 2010".
 */
export function lerDatas(texto: string): string[] {
  const corrido = texto.replace(/\s+/g, " ").normalize("NFC");
  const datas = new Set<string>();
  const guardar = (dias = "", mes = 0, ano = "") => {
    const completo = ano.length === 2 ? `20${ano}` : ano;
    for (const [dia] of dias.matchAll(/\d+/g)) {
      // Sem ano, 29/02 vale: 2028 é bissexto.
      const data = new Date(Date.UTC(Number(completo || 2028), mes - 1, Number(dia)));
      if (data.getUTCMonth() === mes - 1 && data.getUTCDate() === Number(dia)) datas.add(`${completo}-${data.toISOString().slice(5, 10)}`);
    }
  };
  for (const m of corrido.matchAll(NUMERICA)) {
    // "2.5" e "2-5" são outra coisa. Sem ano, só com barra.
    if (m[4] || m[2] === "/") guardar(m[1], Number(m[3]), m[4]);
  }
  for (const m of corrido.matchAll(POR_EXTENSO)) {
    const mes = MESES.indexOf((m[2] ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
    if (mes >= 0) guardar(m[1], mes + 1, m[3]);
  }
  return [...datas];
}
