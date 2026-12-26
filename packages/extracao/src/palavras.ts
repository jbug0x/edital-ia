/** Um pedaço da linha separado por dois espaços ou mais, com a coluna em que está. */
export type Celula = { texto: string; inicio: number; fim: number };

export const lerCelulas = (linha: string): Celula[] =>
  [...linha.matchAll(/\S+(?: \S+)*/g)].map((m) => ({ texto: m[0], inicio: m.index, fim: m.index + m[0].length }));

/** Uma palavra, com as linhas de onde veio (duas quando está partida) e as colunas da célula. */
export type Palavra = { texto: string; linha: number; ultimaLinha: number; inicio: number; fim: number; fecho: Fecho };
/** Pontuação de fim de frase logo depois da palavra. */
type Fecho = "" | "." | ":";
/** Separa o que talvez não seja o mesmo texto. */
const CORTE = "|";
/** Corte em que o texto de cima talvez não tenha acabado, porque as linhas não são duas linhas completas da tabela. */
const CORTE_ABERTO = "?";
/** Corte em que os dois lados podem ser um nome só, com o número centralizado ao lado dele. */
const CORTE_NO_MEIO = "!";
type Corte = typeof CORTE | typeof CORTE_ABERTO | typeof CORTE_NO_MEIO;
const ehCorte = ({ texto }: Palavra) => texto === CORTE || texto === CORTE_ABERTO || texto === CORTE_NO_MEIO;
export const semCortes = (palavras: readonly Palavra[]) => palavras.filter((palavra) => !ehCorte(palavra));

/** Ignora maiúscula, acento, pontuação e hífen dentro da palavra. "10²" vira duas palavras, e não 102. */
export const separarPalavras = (texto: string): string[] =>
  texto
    .replace(/[\p{No}ºª]/gu, " $& ")
    .normalize("NFKD")
    .replace(/\p{M}|(?<=\p{L})[-\u2010\u2011](?=\p{L})|\u00AD/gu, "")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

const LIGACOES = new Set("a ao aos as com da das de do dos e em na nas no nos o os ou para pela pelo por que sem sob".split(" "));

/** O texto de cima pede continuação, ou o de baixo só pode ser continuação. */
const continua = (acima: string, abaixo: string) =>
  /[-\u2010-\u2015/,:(]$/.test(acima) ||
  /^[\p{Ll}\-\u2010-\u2015/(),]/u.test(abaixo) ||
  LIGACOES.has(separarPalavras(acima.slice(-20)).at(-1) ?? "");

/** Junta pedaços de texto em sequência e marca onde a emenda é duvidosa. */
class Corrente {
  readonly palavras: Palavra[] = [];
  private ultimo = "";

  juntar({ texto, inicio, fim }: Celula, linha: number, emenda: "livre" | "cheia" | "proibida", corte: Corte = CORTE) {
    const nova = (palavra: string): Palavra => ({ texto: palavra, linha, ultimaLinha: linha, inicio, fim, fecho: "" });
    const partes = texto.split(/(?<=[.:;]) /);
    const frases = partes.map(separarPalavras);
    const anterior = this.palavras.at(-1);
    if (anterior && emenda !== "proibida" && /\p{L}[-\u2010\u2011]$/u.test(this.ultimo) && /^\p{L}/u.test(texto)) {
      // Palavra partida com hífen no fim da linha.
      anterior.texto += frases[0]?.shift() ?? "";
      anterior.ultimaLinha = linha;
    } else if (anterior && (emenda === "proibida" || (emenda === "livre" && !continua(this.ultimo, texto)))) {
      this.palavras.push(nova(corte));
    }
    frases.forEach((frase, i) => {
      for (const palavra of frase) this.palavras.push(nova(palavra));
      const ultima = this.palavras.at(-1);
      const fecho = /[.:;]$/.exec(partes[i] ?? "")?.[0];
      if (ultima && fecho) ultima.fecho = fecho === ":" ? ":" : ".";
    });
    this.ultimo = texto;
  }
}

/** Linhas que uma célula pode pular na coluna, por causa de uma vizinha mais alta. */
const SALTO_MAXIMO = 4;
/** Célula sem letra: número, traço ou asterisco. */
export const ehValor = (celula: Celula) => !/\p{L}/u.test(celula.texto);

export type Leitura = {
  /** O texto de cada coluna da tabela. Num parágrafo, há uma coluna só. */
  colunas: Palavra[][];
  /** Tudo na ordem das linhas, sem corte: com a palavra partida emendada, e só as células com letra, com o hífen valendo espaço. */
  corridas: [Palavra[], Palavra[]];
};

/** As leituras possíveis da página. `cheia` é a coluna em que a linha de um parágrafo acaba. */
export function lerLeituras(linhas: readonly Celula[][], cheia: number): Leitura {
  const corrida = new Corrente();
  const semHifen = new Corrente();
  const colunas: Corrente[] = [];
  type Aberta = Celula & { linha: number; corrente: Corrente };
  let abertas: Aberta[] = [];
  const valores = linhas.map((celulas) => celulas.findLast(ehValor));

  linhas.forEach((celulas, i) => {
    const linha = i + 1;
    const anteriores = linhas[i - 1] ?? [];
    celulas.forEach((celula, n) => {
      corrida.juntar(celula, linha, n === 0 ? "livre" : "proibida");
      if (!ehValor(celula)) semHifen.juntar({ ...celula, texto: celula.texto.replace(/[-\u2010\u2011]/g, " ") }, linha, "livre");
    });
    // Num parágrafo, a linha só acaba quando a próxima palavra não cabe.
    const primeiraPalavra = celulas[0]?.texto.split(" ", 1)[0] ?? "";
    const paragrafo = celulas.length === 1 && anteriores.length === 1 && (anteriores[0] as Celula).fim + 1 + primeiraPalavra.length > cheia;

    // As duas listas estão em ordem de coluna e sem sobreposição, então basta andar por elas uma vez.
    const novas: Aberta[] = [];
    let a = 0;
    celulas.forEach((celula, n) => {
      while (a < abertas.length && (abertas[a] as Aberta).fim <= celula.inicio) novas.push(abertas[a++] as Aberta);
      const acima = abertas[a];
      if (!acima || acima.inicio >= celula.fim) {
        const corrente = new Corrente();
        colunas.push(corrente);
        // Metade de uma célula larga: a outra metade já ficou com o texto de cima.
        corrente.juntar(celula, linha, "livre");
        novas.push({ ...celula, linha, corrente });
        return;
      }
      const primeira = a;
      while (a < abertas.length && (abertas[a] as Aberta).inicio < celula.fim) a++;
      // Uma célula embaixo de duas, ou duas embaixo de uma, não são continuação certa.
      const dividida = a - primeira > 1 || (celulas[n + 1]?.inicio ?? Infinity) < (abertas[a - 1] as Aberta).fim;
      const emenda = dividida ? "proibida" : paragrafo ? "cheia" : "livre";
      const valorAcima = valores[acima.linha - 1];
      const noMeio = valores.slice(acima.linha, i).some(Boolean) || (!valores[i] && celula.fim <= (valorAcima?.inicio ?? 0));
      const completas = (valores[i] && valorAcima) || (celulas.length === 1 && linhas[acima.linha - 1]?.length === 1);
      acima.corrente.juntar(celula, linha, emenda, noMeio ? CORTE_NO_MEIO : completas ? CORTE : CORTE_ABERTO);
      novas.push({ ...celula, linha, corrente: acima.corrente });
    });
    abertas = [...novas, ...abertas.slice(a)].filter((aberta) => linha - aberta.linha <= SALTO_MAXIMO);
  });
  return { colunas: colunas.map((c) => c.palavras), corridas: [semCortes(corrida.palavras), semCortes(semHifen.palavras)] };
}

/** Parte da leitura que está nas linhas pedidas. As palavras já estão em ordem de linha. */
export function recortar(palavras: readonly Palavra[], primeira: number, ultima: number): readonly Palavra[] {
  if ((palavras[0]?.linha ?? Infinity) > ultima || (palavras.at(-1)?.ultimaLinha ?? 0) < primeira) return [];
  const posicao = (linha: number) => {
    let [a, b] = [0, palavras.length];
    while (a < b) {
      const meio = (a + b) >> 1;
      if ((palavras[meio] as Palavra).linha < linha) a = meio + 1;
      else b = meio;
    }
    return a;
  };
  return palavras.slice(posicao(primeira), posicao(ultima + 1)).filter((palavra) => palavra.ultimaLinha <= ultima);
}

/** O texto achado começa e acaba junto com a célula ou a frase. A numeração antes dele não conta. */
export function ehCompleta(palavras: readonly Palavra[], { posicao, ultima }: Achada): boolean {
  const depois = palavras[ultima + 1];
  const fecho = palavras[ultima]?.fecho;
  // "Direito Penal: 1 Crimes" acaba nos dois-pontos, mas "Formação: Direito" continua.
  const acabou = !depois || depois.texto === CORTE || fecho === "." || (fecho === ":" && /^\d/.test(depois.texto));
  if (!acabou) return false;
  let i = posicao - 1;
  while (i >= 0 && !palavras[i]?.fecho && /^(?:\d+|[a-z]|[ivx]+)$/.test((palavras[i] as Palavra).texto)) i--;
  const antes = palavras[i];
  return !antes || antes.fecho !== "" || (ehCorte(antes) && antes.texto !== CORTE_NO_MEIO);
}

/** Posições da primeira e da última palavra achada. */
export type Achada = { posicao: number; ultima: number };

/**
 * Prepara a busca de `padrao` em sequência (Knuth-Morris-Pratt, sem voltar no texto). `sobra` diz
 * quantas palavras do começo do padrão ficaram no fim do texto, para o que continua na página seguinte.
 */
export function criarBusca(padrao: readonly string[]) {
  const volta = [0];
  for (let i = 1, k = 0; i < padrao.length; i++) {
    while (k > 0 && padrao[i] !== padrao[k]) k = volta[k - 1] as number;
    if (padrao[i] === padrao[k]) k++;
    volta.push(k);
  }
  return (texto: readonly Palavra[]): { achadas: Achada[]; sobra: number } => {
    const achadas: Achada[] = [];
    let k = 0;
    texto.forEach((palavra, i) => {
      if (k === padrao.length) k = volta[k - 1] ?? 0;
      while (k > 0 && palavra.texto !== padrao[k]) k = volta[k - 1] as number;
      if (palavra.texto === padrao[k]) k++;
      if (k > 0 && k === padrao.length) {
        achadas.push({ posicao: i - k + 1, ultima: i });
      }
    });
    return { achadas, sobra: k === padrao.length ? 0 : k };
  };
}
