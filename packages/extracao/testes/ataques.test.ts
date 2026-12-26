import { describe, expect, test } from "vitest";
import { conferirExtracao, dividirEmBlocos, linhasDaPagina, NAO_ENCONTRADO as N, numerarPagina, type Achado, type Extracao, type Pagina } from "../src/index.ts";
import { lerNumeros } from "../src/numeros.ts";

// Dados falsos que a IA poderia devolver citando linhas de verdade. Os casos copiam a forma de tabelas de
// editais reais, com nomes trocados quando não fazem falta. Regra: nenhum pode sair "confirmado".

type Numero = "questoes" | "peso" | "pontos_minimos" | "vagas";

const vazia = (): Extracao => ({
  orgao: N,
  banca: N,
  data_prova: N,
  total_de_cargos_no_edital: N,
  cargos: [],
  cargo_detalhado: { nome: N, disciplinas: [], blocos: [] },
});

const estado = (extracao: Extracao, campo: string, texto: string) =>
  conferirExtracao(extracao, [{ numero: 1, texto }]).find((c) => c.campo.endsWith(campo))?.estado;

const citar = <T>(valor: T, texto: string): Achado<T> => ({ valor, pagina: 1, linha_inicial: 1, linha_final: linhasDaPagina(texto).length });

/** Cita só a linha `linha`, para o número não ser recusado por causa de faixa larga. */
function numero(campo: Numero, nome: string, valor: number, texto: string, linha?: number) {
  const faixa = linha === undefined ? {} : { linha_inicial: linha, linha_final: linha };
  const extracao = vazia();
  const dado = { nome: { ...citar(nome, texto), ...faixa }, [campo]: { ...citar(valor, texto), ...faixa } };
  if (campo === "vagas") extracao.cargos.push({ escolaridade: N, vagas: N, ...dado });
  else extracao.cargo_detalhado.disciplinas.push({ questoes: N, peso: N, pontos_minimos: N, topicos: [], ...dado });
  return estado(extracao, campo, texto);
}
const data = (valor: string, texto: string) => estado({ ...vazia(), data_prova: citar(valor, texto) }, "data_prova", texto);
const total = (valor: number, texto: string) => estado({ ...vazia(), total_de_cargos_no_edital: citar(valor, texto) }, "total_de_cargos_no_edital", texto);

describe("número de vagas de outra coluna", () => {
  const SEM_TITULO_DE_VAGAS = ["4 DAS VAGAS", "Cargo                    AC     PCD    PP    Total", "Cargo 1: Analista        1      *      1     2", "Cargo 2: Contador        1      *      *     1"].join("\n");
  const TITULOS_COLADOS = ["Cargo                    AC     PCD     PPIQ TOTAL", "AGENTE                   37     3       20      60"].join("\n");
  const COM_CODIGO = ["2 DAS VAGAS", "Cod.    Cargo                    AC    PCD    Total de vagas", "200     Agente de Apoio          7     1      48"].join("\n");

  test("o valor certo não é recusado", () => {
    expect(numero("vagas", "Analista", 2, SEM_TITULO_DE_VAGAS, 3)).toBe("conferir");
    expect(numero("vagas", "Agente de Apoio", 48, COM_CODIGO, 3)).toBe("conferir");
  });
  test("ampla concorrência no lugar do total, com título de seção acima da tabela", () => {
    expect(numero("vagas", "Analista", 1, SEM_TITULO_DE_VAGAS, 3)).not.toBe("confirmado");
  });
  test("número do cargo no lugar das vagas", () => {
    expect(numero("vagas", "Contador", 2, SEM_TITULO_DE_VAGAS, 4)).not.toBe("confirmado");
  });
  test("código do cargo no lugar das vagas", () => {
    expect(numero("vagas", "Agente de Apoio", 200, COM_CODIGO, 3)).not.toBe("confirmado");
  });
  test("coluna vizinha quando os dois títulos saem colados", () => {
    expect(numero("vagas", "AGENTE", 20, TITULOS_COLADOS, 2)).not.toBe("confirmado");
  });
  test("número que faz parte do nome do cargo", () => {
    const texto = "DAS VAGAS\nCargo                        AC    PCD   TOTAL\nTÉCNICO PSF 1                6     3     10";
    expect(numero("vagas", "TÉCNICO PSF 1", 1, texto, 3)).not.toBe("confirmado");
  });
});

describe("questões e pesos", () => {
  const TABELA = ["Disciplina                                Questões    Peso    Total de pontos", "Direito Constitucional                    8           2,5     20,00", "Direito Tributário e Previdenciário       20          1       20,00"].join("\n");

  test.each([
    ["peso no lugar de questões", "peso", "Direito Constitucional", 8],
    ["questões no lugar do peso", "questoes", "Direito Constitucional", 20],
    ["decimal cortado", "peso", "Direito Constitucional", 2],
  ] as const)("%s", (_, campo, nome, valor) => {
    expect(numero(campo, nome, valor, TABELA, 2)).not.toBe("confirmado");
  });
  test("questões da disciplina de baixo, com a faixa citada pegando as duas", () => {
    const duas = { pagina: 1, linha_inicial: 2, linha_final: 3 };
    const extracao = vazia();
    extracao.cargo_detalhado.disciplinas.push({ nome: { valor: "Direito Constitucional", ...duas }, questoes: { valor: 20, ...duas }, peso: N, pontos_minimos: N, topicos: [] });
    expect(estado(extracao, "questoes", TABELA)).not.toBe("confirmado");
  });
  test("nome incompleto não leva o número da disciplina maior", () => {
    expect(numero("questoes", "Direito Tributário e Previdenciário", 20, TABELA, 3)).toBe("confirmado");
    expect(numero("questoes", "Direito Tributário", 20, TABELA, 3)).not.toBe("confirmado");
  });
  test("título de outra tabela não vale quando a de baixo tem título próprio", () => {
    const texto = "Disciplina           Questões\nPortuguês            10\nDisciplina           Pontos\nPortuguês            50";
    expect(numero("questoes", "Português", 50, texto, 4)).not.toBe("confirmado");
  });
  test("número com ponto, que pode ser item ou decimal", () => {
    expect(numero("peso", "Português", 2.5, "Disciplina     Peso\nPortuguês      2.5", 2)).toBe("conferir");
  });
  test("tabela sem título nenhum", () => {
    expect(numero("questoes", "Português", 10, "Português     10     2")).not.toBe("confirmado");
  });
  test("frase com negação", () => {
    expect(numero("questoes", "Matemática", 10, "Matemática não terá 10 questões.")).not.toBe("confirmado");
  });
  test("linha do texto que imita o título da tabela", () => {
    const texto = "Disciplina           Questões     Pontos\nleia as                           questões\nPortuguês            10           50";
    expect(numero("questoes", "Português", 50, texto, 3)).not.toBe("confirmado");
  });
});

describe("data da prova", () => {
  test("data da aplicação da prova fica para a pessoa confirmar", () => {
    expect(data("2027-03-21", "Aplicação das Provas Objetivas     21/03/2027")).toBe("conferir");
  });
  test.each([
    ["inscrição", "2027-01-10", "As inscrições terminam em 10/01/2027."],
    ["locais de prova", "2027-03-15", "Divulgação dos locais de prova     15/03/2027"],
    ["gabarito", "2027-03-23", "Gabarito preliminar da Prova Objetiva     23/03/2027"],
    ["resultado", "2027-05-17", "Resultado definitivo da Prova Objetiva     17/05/2027"],
    ["lei", "2016-04-28", "Decreto nº 8.727, de 28 de abril de 2016, durante a realização das provas"],
    ["negação", "2027-05-10", "Não haverá prova em 10/05/2027."],
    ["fim de um período", "2027-10-13", "Recurso contra a prova objetiva     12 e 13/10/2027"],
    ["dia que não existe", "2027-02-31", "Aplicação das Provas Objetivas     31/02/2027"],
  ])("%s não é data de prova", (_, valor, texto) => {
    expect(data(valor, texto)).not.toBe("confirmado");
  });
});

describe("total de cargos", () => {
  test("total escrito como total fica para a pessoa conferir", () => {
    expect(total(77, "O concurso oferece vagas em 77 cargos.")).toBe("conferir");
  });
  test.each([
    ["número de um cargo", 4, "CARGO 4: CONTADOR"],
    ["idade", 18, "ter 18 anos para tomar posse no cargo"],
    ["questões", 20, "DISCIPLINAS PARA CARGOS DE MAGISTÉRIO (20 QUESTÕES)"],
  ])("%s não é o total", (_, valor, texto) => {
    expect(total(valor, texto)).not.toBe("confirmado");
  });
});

test("pedaços de colunas diferentes não formam um nome", () => {
  const texto = "Cargo                Requisito\nAnalista da          registrado, com diploma\nDefensoria           no conselho";
  const orgao = { ...citar("Analista da registrado", texto), linha_inicial: 2, linha_final: 2 };
  expect(estado({ ...vazia(), orgao }, "orgao", texto)).not.toBe("confirmado");
});

describe("texto numerado para a IA", () => {
  /** Sorteio com semente, para a falha se repetir. */
  function sortear(semente: number) {
    return (limite: number) => {
      semente = (semente * 48_271) % 2_147_483_647;
      return semente % limite;
    };
  }
  const PEDACOS = [" ", "  ", "      ", "\t", "\n", "\n\n", "\r\n", "\u00a0", "\u2003", "\u200b", "\u2028", "\u202e", "\f", "1", "20", "2,5", "1.500", "a", "é", "|", "7|", "=== PÁGINA 9 ===", "🧬", "-"];
  const visivel = (texto: string) => texto.replace(/[\s\p{Cf}\p{Cc}]/gu, "");

  test("numera as mesmas linhas de linhasDaPagina, sem perder nem imitar nada", () => {
    const n = sortear(42);
    for (let caso = 0; caso < 3_000; caso++) {
      const texto = Array.from({ length: n(40) }, () => PEDACOS[n(PEDACOS.length)]).join("");
      const linhas = linhasDaPagina(texto);
      const [cabecalho, ...resto] = numerarPagina({ numero: 1, texto }).split("\n");
      expect(cabecalho).toBe("=== PÁGINA 1 ===");
      expect(resto.filter(Boolean)).toEqual(linhas.map((linha, i) => `${i + 1}|${linha}`));
      expect(visivel(linhas.join(""))).toBe(visivel(texto));
    }
  });

  test("compactar espaços não muda os números nem junta colunas", () => {
    const n = sortear(7);
    for (let caso = 0; caso < 500; caso++) {
      const linhas = Array.from({ length: 6 }, () => Array.from({ length: 5 }, () => `${" ".repeat(2 + n(30))}${n(3) ? n(2_000) : "2,5"}`).join(""));
      const lidas = linhasDaPagina(linhas.join("\n"));
      expect(lidas.map((l) => lerNumeros(l).map((x) => x.valor))).toEqual(linhas.map((l) => lerNumeros(l).map((x) => x.valor)));
      expect(lidas.map((l) => l.trim().split(/ {2,}/))).toEqual(linhas.map((l) => l.trim().split(/ {2,}/)));
    }
  });

  test("caractere de controle entre números não os transforma em um só", () => {
    expect(lerNumeros(linhasDaPagina("10\u008520")[0] ?? "").map((x) => x.valor)).not.toContain(1_020);
  });

  test("blocos mantêm todas as páginas, uma vez e em ordem", () => {
    const n = sortear(3);
    for (let caso = 0; caso < 300; caso++) {
      const paginas: Pagina[] = Array.from({ length: n(40) }, (_, i) => ({ numero: i + 1, texto: "ab 12\n".repeat(n(30)) }));
      const blocos = dividirEmBlocos(paginas, 400);
      expect(blocos.flatMap((b) => b.paginas)).toEqual(paginas.map((p) => p.numero));
      expect(blocos.map((b) => b.texto).join("")).toBe(paginas.map(numerarPagina).join(""));
      expect(blocos.every((b) => b.tokens <= 400)).toBe(true);
    }
  });
});

// Folga grande de propósito: pega custo que explode, não máquina ocupada.
test.each([
  ["células", ("a   ".repeat(60) + "\n").repeat(300)],
  ["números", ("1  ".repeat(60) + "\n").repeat(300)],
  ["palavra repetida", ("a ".repeat(200) + "\n").repeat(300)],
  ["dez milhões de espaços", `a${" ".repeat(10_000_000)}b`],
])("página hostil com %s é conferida em tempo aceitável", { timeout: 60_000 }, (_, texto) => {
  const extracao = vazia();
  const ultima = Math.min(8, linhasDaPagina(texto).length);
  const faixa = { pagina: 1, linha_inicial: 1, linha_final: ultima };
  for (let i = 0; i < 100; i++) {
    extracao.cargo_detalhado.disciplinas.push({
      nome: { valor: "a ".repeat(9) + "b", ...faixa },
      questoes: { valor: 1, ...faixa },
      peso: { valor: 1, ...faixa },
      pontos_minimos: { valor: 1, ...faixa },
      topicos: Array.from({ length: 10 }, () => ({ valor: "a ".repeat(900) + "b", ...faixa })),
    });
  }
  const inicio = performance.now();
  expect(conferirExtracao(extracao, [{ numero: 1, texto }])).toHaveLength(1_400);
  expect(performance.now() - inicio).toBeLessThan(15_000);
});
