import type { Achado, Extracao } from "./esquema.ts";
import { linhasDaPagina, type Pagina } from "./linhas.ts";
import { lerDatas, lerNumeros } from "./numeros.ts";
import { type Celula, criarBusca, ehCompleta, ehValor, lerCelulas, lerLeituras, type Leitura, type Palavra, recortar, semCortes, separarPalavras } from "./palavras.ts";

/**
 * - confirmado: o valor está nas linhas citadas, sem outra leitura possível que o código conheça.
 * - conferir: o valor está lá, mas falta certeza de que é o dado pedido. A pessoa decide.
 * - recusado: o valor não está nas linhas citadas, ou as linhas não existem.
 */
export type Estado = "confirmado" | "conferir" | "recusado";
export type Motivo =
  | "pagina_inexistente"
  | "linha_inexistente"
  | "faixa_grande"
  | "pagina_grande"
  | "valor_ausente"
  /** O texto está quebrado em linhas ou células que talvez não sejam do mesmo dado. */
  | "texto_emendado"
  | "continua_na_pagina_seguinte"
  /** Data da prova, vagas e total de cargos: a pessoa confirma sempre. */
  | "sempre_conferir"
  /** O nome continua antes ou depois do pedaço citado. */
  | "nome_incompleto"
  /** O nome da disciplina, do cargo ou do bloco não está na linha do número. */
  | "nome_fora_da_linha"
  /** O título da coluna não diz que o número é este. */
  | "coluna_incerta"
  /** O mesmo nome aparece na página com outro número. */
  | "outro_numero_na_pagina"
  | "frase_com_negacao"
  | "disciplina_fora_da_lista";

export type Conferencia = {
  /** Caminho do campo, como "cargos.0.vagas". */
  campo: string;
  pagina: number;
  estado: Estado;
  motivo?: Motivo;
  /** Copiado das linhas citadas. Vazio quando elas não existem ou a faixa é grande demais. */
  trecho: string;
};

type Resultado = { estado: Estado; motivo?: Motivo };
const CONFIRMADO: Resultado = { estado: "confirmado" };
const conferir = (motivo: Motivo): Resultado => ({ estado: "conferir", motivo });
const recusado = (motivo: Motivo): Resultado => ({ estado: "recusado", motivo });

type TipoDeNumero = "questoes" | "peso" | "minimo";
/** O que o título diz que a coluna é. "outro" existe para negar os três primeiros. */
const ROTULOS: Record<TipoDeNumero | "outro", RegExp> = {
  // No singular não vale: "Valor/Questão" é outra coluna.
  questoes: /quest[õo]es|\bitens\b/i,
  peso: /\bpesos?\b/i,
  minimo: /m[ií]nim/i,
  outro: /\bpontos?\b|pontua[çc]|\bvalor|\bnotas?\b|\bvagas?\b|\bhoras?\b|dura[çc][ãa]o|acertos?\b/i,
};
const NEGACAO = /\b(?:n[ãa]o|nem|sem|nenhuma?|exceto|salvo)\b/i;

/** "contagem" são os números que nunca saem confirmados, porque o plano não usa. */
type Tipo = "nome" | "texto" | "topico" | "data" | "contagem" | TipoDeNumero;
const TIPO_POR_CAMPO: Record<string, Tipo> = {
  nome: "nome",
  disciplinas: "nome",
  topicos: "topico",
  data_prova: "data",
  total_de_cargos_no_edital: "contagem",
  vagas: "contagem",
  questoes: "questoes",
  peso: "peso",
  pontos_minimos: "minimo",
  minimo: "minimo",
};

/**
 * Máximo de linhas por citação: o dobro ou mais do maior caso nas fichas de avaliacao/, que foi de
 * 5 no nome, 9 na escolaridade, 12 no tópico e 1 na data e nos números. O número precisa de folga
 * porque a faixa inclui o nome da disciplina ou do cargo, que pode ocupar várias linhas da célula.
 */
const LINHAS_POR_TIPO: Record<Tipo, number> = {
  nome: 10,
  texto: 18,
  topico: 30,
  data: 4,
  questoes: 8,
  peso: 8,
  minimo: 8,
  contagem: 10,
};
const CARACTERES_POR_FAIXA = 12_000;
/** Teto contra página hostil. A maior dos 22 editais de avaliacao/ tem 9.235 caracteres. */
const CARACTERES_POR_PAGINA = 60_000;

type PaginaLida = { linhas: string[]; celulas: Celula[][]; leitura: Leitura; nomes: Map<string, Ocorrencia[]> };

function lerPagina(pagina: Pagina): PaginaLida | "pagina_grande" {
  const linhas = linhasDaPagina(pagina.texto);
  if (linhas.reduce((soma, linha) => soma + linha.length, 0) > CARACTERES_POR_PAGINA) return "pagina_grande";
  const celulas = linhas.map(lerCelulas);
  // Um cabeçalho mais largo que o corpo não define a largura do parágrafo. A folga existe porque a
  // letra do PDF tem largura variável, e linhas cheias têm números diferentes de caracteres.
  const fins = linhas.map((linha) => linha.length).sort((a, b) => b - a);
  return { linhas, celulas, leitura: lerLeituras(celulas, 0.9 * (fins[Math.floor(fins.length / 10)] ?? 0)), nomes: new Map() };
}

const seTocam = (a: Celula, b: Celula) => a.inicio < b.fim && b.inicio < a.fim;

const ALTURA_DO_TITULO = 60;
const TITULO_MAXIMO = 40;
// Tetos para página hostil. Acima deles, o dado vai para conferir.
const CELULAS_POR_LINHA = 100;
const OCORRENCIAS_MAXIMAS = 20;

/**
 * O título da coluna é o primeiro texto acima do número. Ele tem de ser do tipo pedido, sem outro
 * tipo mais acima, porque uma linha solta do texto pode imitar um título.
 */
function acharTitulo(celulas: readonly Celula[][], indice: number, numero: Celula, tipo: TipoDeNumero): Celula | undefined {
  let titulo: Celula | undefined;
  for (let i = indice - 1; i >= Math.max(0, indice - ALTURA_DO_TITULO); i--) {
    const linha = celulas[i] as Celula[];
    if (linha.length > CELULAS_POR_LINHA) return undefined;
    for (const celula of linha) {
      if (!seTocam(celula, titulo ?? numero) || ehValor(celula)) continue;
      const curta = celula.texto.length <= TITULO_MAXIMO;
      const tipos = curta ? (Object.keys(ROTULOS) as (keyof typeof ROTULOS)[]).filter((t) => ROTULOS[t].test(celula.texto)) : [];
      const outroTipo = tipos.some((t) => t !== tipo && !(tipo === "minimo" && t !== "peso"));
      if (outroTipo || (!titulo && !tipos.includes(tipo))) return undefined;
      if (titulo) continue;
      // Dois títulos iguais na linha são de duas tabelas lado a lado, e não dizem qual é a coluna.
      if (linha.some((c) => c !== celula && ROTULOS[tipo].test(c.texto))) return undefined;
      titulo = celula;
    }
  }
  return titulo;
}

const valorDe = (celula: Celula) => {
  const [numero, ...resto] = lerNumeros(celula.texto);
  return numero && resto.length === 0 && !numero.duvidoso && numero.fim - numero.inicio === celula.texto.length ? numero.valor : undefined;
};

type Faixa = { primeira: number; ultima: number; texto: string; pagina: PaginaLida; lerSeguinte: () => ReturnType<typeof lerPagina> | undefined };

type Ocorrencia = { completo: boolean; numeros: { celula: Celula; linha: number }[] };

/** Cada lugar da página em que o nome aparece, com os números à direita dele, sem outro texto entre os dois. */
function acharNomes(nome: string, { celulas, leitura, nomes }: PaginaLida): Ocorrencia[] {
  const guardados = nomes.get(nome);
  if (guardados) return guardados;
  const procurar = criarBusca(separarPalavras(nome));
  const achados = leitura.colunas.flatMap((coluna) =>
    procurar(coluna).achadas.slice(0, OCORRENCIAS_MAXIMAS + 1).map((achada) => {
      const palavras = coluna.slice(achada.posicao, achada.ultima + 1);
      const fim = Math.max(...palavras.map((p) => p.fim));
      const numeros: Ocorrencia["numeros"] = [];
      for (let linha = (palavras[0] as Palavra).linha; linha <= (palavras.at(-1) as Palavra).ultimaLinha; linha++) {
        const direita = (celulas[linha - 1] as Celula[]).filter((c) => c.inicio >= fim).slice(0, CELULAS_POR_LINHA);
        const texto = direita.findIndex((c) => !ehValor(c));
        for (const celula of texto < 0 ? direita : direita.slice(0, texto)) numeros.push({ celula, linha });
      }
      return { completo: ehCompleta(coluna, achada), numeros };
    }),
  );
  nomes.set(nome, achados);
  return achados;
}

/** Só confirma o número de tabela: célula só dele, título em cima e o nome inteiro à esquerda. */
function conferirNumero(valor: number, tipo: TipoDeNumero, faixa: Faixa, nome: string | undefined): Resultado {
  if (!lerNumeros(faixa.texto).some((n) => n.valor === valor)) return recusado("valor_ausente");
  if (nome === undefined) return conferir("nome_fora_da_linha");
  if (NEGACAO.test(faixa.texto)) return conferir("frase_com_negacao");

  const { celulas } = faixa.pagina;
  const nomes = acharNomes(nome, faixa.pagina);
  if (nomes.length > OCORRENCIAS_MAXIMAS) return conferir("outro_numero_na_pagina");

  const candidatos = nomes.flatMap(({ completo, numeros }) =>
    numeros
      .filter((n) => valorDe(n.celula) === valor && faixa.primeira <= n.linha && n.linha <= faixa.ultima)
      .map((n) => ({ ...n, completo })),
  );
  if (candidatos.length === 0) return conferir("nome_fora_da_linha");
  const completos = candidatos.filter((n) => n.completo);
  if (completos.length === 0) return conferir("nome_incompleto");

  for (const { celula, linha } of completos) {
    const titulo = acharTitulo(celulas, linha - 1, celula, tipo);
    // Um título em cima de dois números é de duas colunas coladas.
    if (!titulo || (celulas[linha - 1] as Celula[]).filter((c) => seTocam(c, titulo)).length > 1) continue;
    // Em tabelas desalinhadas, a coluna não serve de comparação, mas o valor teria de estar na linha.
    const outro = nomes.some(
      ({ completo, numeros }) =>
        completo &&
        numeros.length > 0 &&
        (!numeros.some((n) => valorDe(n.celula) === valor) ||
          numeros.some((n) => (seTocam(n.celula, celula) || seTocam(n.celula, titulo)) && valorDe(n.celula) !== valor)),
    );
    return outro ? conferir("outro_numero_na_pagina") : CONFIRMADO;
  }
  return conferir("coluna_incerta");
}

/** Linhas do começo da página seguinte em que o resto do texto pode estar, depois do cabeçalho. */
const LINHAS_DA_SEGUINTE = 60;

function conferirTexto(valor: string, tipo: Tipo, faixa: Faixa): Resultado {
  const padrao = separarPalavras(valor);
  if (padrao.length === 0) return recusado("valor_ausente");
  const procurar = criarBusca(padrao);
  const { colunas, corridas } = faixa.pagina.leitura;
  let achou = false;
  let emendado = false;
  for (const coluna of colunas) {
    const recorte = recortar(coluna, faixa.primeira, faixa.ultima);
    if (recorte.length < padrao.length) continue;
    if (procurar(recorte).achadas.length === 0) {
      emendado ||= procurar(semCortes(recorte)).achadas.length > 0;
      continue;
    }
    if (tipo !== "nome") return CONFIRMADO;
    achou = true;
    // O nome pode continuar fora das linhas citadas, por isso a coluna inteira.
    const naFaixa = (posicao: number) => (coluna[posicao] as Palavra).linha >= faixa.primeira;
    const inteiras = procurar(coluna).achadas.filter((a) => naFaixa(a.posicao) && (coluna[a.ultima] as Palavra).ultimaLinha <= faixa.ultima);
    if (inteiras.some((a) => ehCompleta(coluna, a))) return CONFIRMADO;
  }
  if (achou) return conferir("nome_incompleto");

  const [corrida, semHifen] = corridas.map((c) => recortar(c, faixa.primeira, faixa.ultima)) as [readonly Palavra[], readonly Palavra[]];
  const { achadas, sobra } = procurar(corrida);
  const procurarSemHifen = criarBusca(separarPalavras(valor.replace(/[-\u2010\u2011]/g, " ")));
  if (emendado || achadas.length > 0 || procurarSemHifen(semHifen).achadas.length > 0) return conferir("texto_emendado");
  const seguinte = sobra > 0 ? faixa.lerSeguinte() : undefined;
  if (seguinte && seguinte !== "pagina_grande") {
    const comeco = recortar(seguinte.leitura.corridas[0], 1, LINHAS_DA_SEGUINTE).slice(0, CARACTERES_POR_FAIXA / 2);
    if (criarBusca(padrao.slice(sobra))(comeco).achadas.length > 0) return conferir("continua_na_pagina_seguinte");
  }
  return recusado("valor_ausente");
}

type Contexto = { tipo: Tipo; nome: string | undefined };

function conferirAchado(achado: Achado, { tipo, nome }: Contexto, lerDaPagina: (numero: number) => ReturnType<typeof lerPagina> | undefined) {
  const pagina = lerDaPagina(achado.pagina);
  if (!pagina) return { ...recusado("pagina_inexistente"), trecho: "" };
  if (pagina === "pagina_grande") return { ...recusado(pagina), trecho: "" };
  const { linha_inicial: primeira, linha_final: ultima } = achado;
  if (primeira < 1 || ultima < primeira || ultima > pagina.linhas.length) {
    return { ...recusado("linha_inexistente"), trecho: "" };
  }
  const linhas = ultima - primeira < LINHAS_POR_TIPO[tipo] ? pagina.linhas.slice(primeira - 1, ultima) : [];
  const trecho = linhas.join("\n");
  if (linhas.length === 0 || trecho.length > CARACTERES_POR_FAIXA) return { ...recusado("faixa_grande"), trecho: "" };

  const faixa: Faixa = { primeira, ultima, texto: trecho, pagina, lerSeguinte: () => lerDaPagina(achado.pagina + 1) };
  let resultado: Resultado;
  if (tipo === "data") {
    resultado = lerDatas(trecho).some((data) => String(achado.valor).endsWith(data)) ? conferir("sempre_conferir") : recusado("valor_ausente");
  } else if (tipo === "contagem") {
    resultado = lerNumeros(trecho).some((n) => n.valor === achado.valor) ? conferir("sempre_conferir") : recusado("valor_ausente");
  } else if (tipo === "nome" || tipo === "texto" || tipo === "topico") resultado = conferirTexto(String(achado.valor), tipo, faixa);
  else resultado = conferirNumero(Number(achado.valor), tipo, faixa, nome);
  return { ...resultado, trecho };
}

const ehAchado = (no: object): no is Achado => "linha_inicial" in no && "pagina" in no;

/**
 * Confere cada dado com as linhas que a IA citou. Devolve um resultado por campo preenchido; os
 * "nao_encontrado" ficam de fora. Mesmo confirmado, o dado ainda passa pela conferência da pessoa.
 */
export function conferirExtracao(extracao: Extracao, paginas: readonly Pagina[]): Conferencia[] {
  const porNumero = new Map(paginas.map((pagina) => [pagina.numero, pagina]));
  const lidas = new Map<number, ReturnType<typeof lerPagina>>();
  // Só lê a página citada, e uma vez.
  const lerDaPagina = (numero: number) => {
    const pagina = porNumero.get(numero);
    if (pagina && !lidas.has(numero)) lidas.set(numero, lerPagina(pagina));
    return lidas.get(numero);
  };
  const conferencias: Conferencia[] = [];
  const visitar = (no: unknown, caminho: string[], nome?: string) => {
    if (typeof no !== "object" || no === null) return;
    if (ehAchado(no)) {
      const chave = caminho.findLast((parte) => !/^\d+$/.test(parte)) ?? "";
      const contexto = { tipo: TIPO_POR_CAMPO[chave] ?? "texto", nome };
      conferencias.push({ campo: caminho.join("."), pagina: no.pagina, ...conferirAchado(no, contexto, lerDaPagina) });
      return;
    }
    const proprio = (no as { nome?: unknown }).nome;
    const nomeDaqui = typeof proprio === "object" && proprio !== null && ehAchado(proprio) ? String(proprio.valor) : undefined;
    for (const [chave, valor] of Object.entries(no)) visitar(valor, [...caminho, chave], nomeDaqui);
  };
  visitar(extracao, []);

  // O bloco só pode citar disciplina que também está na lista do cargo.
  const chaveDe = (valor: unknown) => separarPalavras(String(valor)).join(" ");
  const { disciplinas, blocos } = extracao.cargo_detalhado;
  const conhecidas = new Set(disciplinas.map(({ nome }) => (typeof nome === "object" ? chaveDe(nome.valor) : "")));
  return conferencias.map((conferencia) => {
    const m = /^cargo_detalhado\.blocos\.(\d+)\.disciplinas\.(\d+)$/.exec(conferencia.campo);
    const citada = m && blocos[Number(m[1])]?.disciplinas[Number(m[2])];
    if (!citada || typeof citada !== "object" || conferencia.estado !== "confirmado") return conferencia;
    return conhecidas.has(chaveDe(citada.valor)) ? conferencia : { ...conferencia, ...conferir("disciplina_fora_da_lista") };
  });
}
