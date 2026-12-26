import { expect, test } from "vitest";
import { conferirExtracao, NAO_ENCONTRADO, type Extracao } from "./index.ts";

const c = <T>(valor: T, linha_inicial: number, linha_final = linha_inicial, pagina = 1) => ({ valor, pagina, linha_inicial, linha_final });

const VAZIA: Extracao = {
  orgao: NAO_ENCONTRADO,
  banca: NAO_ENCONTRADO,
  data_prova: NAO_ENCONTRADO,
  total_de_cargos_no_edital: NAO_ENCONTRADO,
  cargos: [],
  cargo_detalhado: { nome: NAO_ENCONTRADO, disciplinas: [], blocos: [] },
};
type Disciplina = Extracao["cargo_detalhado"]["disciplinas"][number];
type Bloco = Extracao["cargo_detalhado"]["blocos"][number];

const comDisciplina = (disciplina: Partial<Disciplina>): Extracao => ({
  ...VAZIA,
  cargo_detalhado: {
    nome: NAO_ENCONTRADO,
    disciplinas: [{ nome: NAO_ENCONTRADO, topicos: [], questoes: NAO_ENCONTRADO, peso: NAO_ENCONTRADO, pontos_minimos: NAO_ENCONTRADO, ...disciplina }],
    blocos: [],
  },
});

/** Situação de um campo, no formato "estado motivo". */
function situacao(extracao: Extracao, campo: string, ...textos: string[]) {
  const achada = conferirExtracao(extracao, textos.map((texto, i) => ({ numero: i + 1, texto }))).find((r) => r.campo.endsWith(campo));
  return achada && [achada.estado, achada.motivo].filter(Boolean).join(" ");
}
const doNome = (valor: string, texto: string, linhas = texto.split("\n").length) =>
  situacao({ ...VAZIA, cargo_detalhado: { nome: c(valor, 1, linhas), disciplinas: [], blocos: [] } }, "nome", texto);
const doNumero = (campo: "questoes" | "peso" | "pontos_minimos", nome: string, valor: number, linhas: [number, number], texto: string) =>
  situacao(comDisciplina({ nome: c(nome, linhas[0], linhas[1]), [campo]: c(valor, linhas[0], linhas[1]) }), campo, texto);

const TABELA = [
  "Disciplina                      Questões     Peso", // 1
  "Língua Portuguesa                  20         2,5", // 2
  "Língua Inglesa                      6          1", // 3
  "Direito Constitucional              8          1", // 4
  "Informática                         5", // 5
  "Raciocínio Lógico                  05          2", // 6
].join("\n");

test("o trecho é copiado das linhas citadas", () => {
  const [conferencia] = conferirExtracao({ ...VAZIA, orgao: c("Prefeitura de Exemplo", 1, 2) }, [
    { numero: 1, texto: "PREFEITURA DE\nEXEMPLO/CE\nEdital 1" },
  ]);
  expect(conferencia).toEqual({ campo: "orgao", pagina: 1, estado: "confirmado", trecho: "PREFEITURA DE\nEXEMPLO/CE" });
});

test.each([
  ["página que não existe", c("a", 1, 1, 9), "recusado pagina_inexistente"],
  ["linha depois do fim", c("a", 1, 41), "recusado linha_inexistente"],
  ["faixa invertida", c("a", 3, 2), "recusado linha_inexistente"],
  ["faixa grande demais", c("a", 1, 19), "recusado faixa_grande"],
  ["maior faixa aceita", c("a", 1, 18), "confirmado"],
])("%s", (_, orgao, esperado) => {
  expect(situacao({ ...VAZIA, orgao }, "orgao", Array<string>(40).fill("a").join("\n"))).toBe(esperado);
});

test("faixa de poucas linhas, mas enorme, é recusada", () => {
  expect(doNome("a", "a ".repeat(7_000))).toBe("recusado faixa_grande");
});

test.each<["questoes" | "peso", string, number, [number, number], string]>([
  ["questoes", "Língua Portuguesa", 20, [2, 2], "confirmado"],
  ["peso", "Língua Portuguesa", 2.5, [2, 2], "confirmado"],
  ["questoes", "Raciocínio Lógico", 5, [6, 6], "confirmado"],
  // Decimal cortado.
  ["peso", "Língua Portuguesa", 2, [2, 2], "recusado valor_ausente"],
  ["peso", "Língua Portuguesa", 5, [2, 2], "recusado valor_ausente"],
  // Coluna trocada.
  ["peso", "Língua Portuguesa", 20, [2, 2], "conferir coluna_incerta"],
  ["questoes", "Raciocínio Lógico", 2, [6, 6], "conferir coluna_incerta"],
  ["peso", "Informática", 5, [5, 5], "conferir coluna_incerta"],
  // Número da linha de cima.
  ["questoes", "Direito Constitucional", 6, [3, 4], "conferir nome_fora_da_linha"],
  ["questoes", "Direito Constitucional", 6, [3, 3], "conferir nome_fora_da_linha"],
  ["questoes", "Direito Constitucional", 6, [4, 4], "recusado valor_ausente"],
  // Valor que não está lá.
  ["questoes", "Língua Portuguesa", 999, [1, 6], "recusado valor_ausente"],
])("tabela: %s de %s = %d nas linhas %j", (campo, nome, valor, linhas, esperado) => {
  expect(doNumero(campo, nome, valor, linhas, TABELA)).toBe(esperado);
});

test("valor 999 com um trecho que só diz vagas é recusado", () => {
  const cargos = [{ nome: c("Agente", 1), escolaridade: NAO_ENCONTRADO, vagas: c(999, 1) }] as Extracao["cargos"];
  expect(situacao({ ...VAZIA, cargos }, "vagas", "Agente vagas")).toBe("recusado valor_ausente");
});

test.each([
  [102, "Informática 10²", "recusado valor_ausente"],
  [10, "Informática 10²", "recusado valor_ausente"],
  [500, "Informática 1.500", "recusado valor_ausente"],
  [500, "Informática 1 500", "conferir nome_fora_da_linha"],
  [21, "Informática 21/02/2027", "recusado valor_ausente"],
])("número incompleto: %d em %s", (valor, texto, esperado) => {
  expect(doNumero("questoes", "Informática", valor, [2, 2], `Questões\n${texto}`)).toBe(esperado);
});

test("peso em célula mesclada vai para conferir, menos na linha em que está escrito", () => {
  // Página 12 de cetesb-medio-2026.
  const texto = [
    "PROVAS OBJETIVAS                     QUESTÕES     PESO",
    "Conhecimentos Básicos",
    "Língua Portuguesa                       10",
    "Matemática e Raciocínio Lógico          10          1",
    "Informática                             5",
    "Conhecimentos Específicos               30          2",
  ].join("\n");
  expect(doNumero("peso", "Língua Portuguesa", 1, [3, 4], texto)).toBe("conferir nome_fora_da_linha");
  expect(doNumero("peso", "Língua Portuguesa", 1, [4, 4], texto)).toBe("conferir nome_fora_da_linha");
  expect(doNumero("peso", "Matemática e Raciocínio Lógico", 1, [4, 4], texto)).toBe("confirmado");
  expect(doNumero("questoes", "Conhecimentos Básicos", 10, [2, 3], texto)).toBe("conferir nome_fora_da_linha");
});

test("número na linha do meio de um nome quebrado, com dois títulos iguais", () => {
  // Página 3 de anpd-2026.
  const texto = [
    "CARGO/FORMAÇÃO                   AC   TOTAL   AC   TOTAL",
    "Cargo 2: Especialista em",
    "Regulação de Proteção de Dados   15    25     63    117",
    "– Formação: Direito",
  ].join("\n");
  const nome = c("Especialista em Regulação de Proteção de Dados – Formação: Direito", 2, 4);
  const cargos = (vagas: number) => ({ ...VAZIA, cargos: [{ nome, escolaridade: NAO_ENCONTRADO, vagas: c(vagas, 2, 4) }] }) as Extracao;
  expect(situacao(cargos(25), "nome", texto)).toBe("confirmado");
  expect(situacao(cargos(25), "vagas", texto)).toBe("conferir sempre_conferir");
  expect(situacao(cargos(26), "vagas", texto)).toBe("recusado valor_ausente");
});

test("número sem nome conhecido vai para conferir", () => {
  expect(situacao(comDisciplina({ questoes: c(20, 2) }), "questoes", TABELA)).toBe("conferir nome_fora_da_linha");
});

test.each([
  ["Professor Educação Infantil ao\n5ºano", "Professor Educação Infantil ao 5º ano"],
  ["Técnico Ambiental –\nTécnico em Eletrônica", "Técnico Ambiental – Técnico em Eletrônica"],
  ["Noções de segu-\nrança", "Noções de segurança"],
  ["Noções de guarda-\nchuva", "Noções de guarda-chuva"],
  ["Agente de      Secretaria\nTrânsito       da Fazenda", "Agente de Trânsito"],
])("aceita o nome escrito como em %j", (texto, valor) => {
  expect(doNome(valor, texto)).toBe("confirmado");
});

test.each([
  ["células de linhas diferentes", "Direito Constitucional    8\nDireito Administrativo    8", "Direito Constitucional Direito Administrativo", "conferir texto_emendado"],
  ["células de colunas diferentes", "Agente    Nível médio", "Agente Nível médio", "conferir texto_emendado"],
  ["pedaços soltos", "Direito Constitucional    8\nProcesso Penal    8", "Direito Penal", "recusado valor_ausente"],
  ["palavra trocada", "Direito Constitucional", "Direito Institucional", "recusado valor_ausente"],
  ["palavra cortada", "Direito Constitucional", "Direito Constitucion", "recusado valor_ausente"],
  ["palavra a mais", "Direito Constitucional", "Direito Constitucional Aplicado", "recusado valor_ausente"],
  ["palavras fora de ordem", "Direito Constitucional", "Constitucional Direito", "recusado valor_ausente"],
  ["sem palavra nenhuma", "Direito", "—", "recusado valor_ausente"],
  ["expoente emendado", "Módulo 10²", "Módulo 102", "recusado valor_ausente"],
])("não confirma nome com %s", (_, texto, valor, esperado) => {
  expect(doNome(valor, texto)).toBe(esperado);
});

test("texto que continua na página seguinte vai para conferir, se o resto estiver lá", () => {
  const extracao = (valor: string) => comDisciplina({ nome: c("Ética", 1), topicos: [c(valor, 2)] });
  const paginas = ["Ética\n1 Controle exercido pela administração", "Órgão X    página 2\npública e judicial. 2 Outro"];
  expect(situacao(extracao("Controle exercido pela administração pública e judicial"), "topicos.0", ...paginas)).toBe("conferir continua_na_pagina_seguinte");
  expect(situacao(extracao("Controle exercido pela administração privada"), "topicos.0", ...paginas)).toBe("recusado valor_ausente");
});

test.each([
  ["2027-04-18", "Aplicação das provas 18/4/2027", "conferir sempre_conferir"],
  ["2027-04-18", "Provas em 18/4/2027 e 25/4/2027", "conferir sempre_conferir"],
  ["2027-10-12", "Provas em 12 e 13/10", "conferir sempre_conferir"],
  ["2027-04-08", "Aplicação das provas 18/4/2027", "recusado valor_ausente"],
  ["2027-02-31", "Aplicação das provas 31/02/2027", "recusado valor_ausente"],
])("data %s em %j: %s", (valor, texto, esperado) => {
  expect(situacao({ ...VAZIA, data_prova: c(valor, 1) }, "data_prova", texto)).toBe(esperado);
});

test("total de cargos nunca é confirmado", () => {
  const total = (valor: number) => situacao({ ...VAZIA, total_de_cargos_no_edital: c(valor, 1) }, "edital", "O concurso oferece 77 cargos.");
  expect(total(77)).toBe("conferir sempre_conferir");
  expect(total(78)).toBe("recusado valor_ausente");
});

test.each([
  ["fim cortado", "Direito Tributário e Previdenciário     20", "Direito Tributário", 1],
  ["começo cortado", "Direito Tributário     20", "Tributário", 1],
  ["vírgula", "História, Geografia e Cultura     5", "História", 1],
  ["resto na linha de baixo, fora da faixa", "Agente de\nTrânsito", "Agente", 1],
  // Página 27 de pc-pe-2026.
  ["resto depois do número centralizado", "Direito Processual\n                         15\nPenal", "Direito Processual", 1],
  ["resto depois da linha do número", "Legislação Penal e\nProcessual Penal         10\nExtravagante", "Legislação Penal e Processual Penal", 2],
  // Página 36 de taua-2025, com o número no meio da altura do nome.
  ["começo antes do número centralizado", "Guarda\n  21                  40h     7\nMunicipal", "Municipal", 3],
  // Página 12 de cetesb-medio-2026.
  ["resto na linha de baixo, com outra célula ao lado", "Técnico           Conhecimentos Básicos\nAdministrativo    Informática            5", "Técnico", 1],
  ["dois-pontos no meio do nome", "Formação: Direito", "Formação", 1],
])("nome incompleto vai para conferir: %s", (_, texto, valor, linhas) => {
  expect(doNome(valor, texto, linhas)).toBe("conferir nome_incompleto");
});

test.each(["Direito Penal: 1 Crimes.", "2. Direito Penal", "Prova objetiva. Direito Penal; Direito Civil", "Área I: Direito Penal"])("nome inteiro em %j é confirmado", (texto) => {
  expect(doNome("Direito Penal", texto)).toBe("confirmado");
});

test("o órgão pode ser só uma parte da célula", () => {
  expect(situacao({ ...VAZIA, orgao: c("Prefeitura Municipal de Tauá", 1) }, "orgao", "PREFEITURA MUNICIPAL DE TAUÁ/CE")).toBe("confirmado");
});

test("célula embaixo de duas colunas não continua nenhuma delas", () => {
  expect(doNome("Analista da defensoria pública", "Analista da          Nível superior\ndefensoria pública do estado e outros")).toBe("conferir texto_emendado");
});

test("palavra partida ou com hífen, copiada de qualquer jeito, não é recusada", () => {
  for (const hifen of ["-", "\u2010", "\u2011", "\u00AD"]) {
    const texto = `Noções de segu${hifen}\nrança`;
    for (const valor of ["Noções de segurança", texto, `Noções de segu${hifen} rança`]) expect(doNome(valor, texto)).not.toMatch("recusado");
  }
  // Página 27 de pc-pe-2026: espaço largo dentro da célula e número no meio do nome.
  expect(doNome("Direito Civil e Empresarial", "Direito    Civil e\n                      6\nEmpresarial")).toBe("conferir texto_emendado");
  expect(doNome("Ambiental - Técnico", "Ambiental-\nTécnico")).toBe("conferir texto_emendado");
});

test.each([
  ["o mesmo nome com outro número", "Disciplina     Questões\nInglês         6\nTotal          6\nDisciplina     Questões\nInglês         8", "conferir outro_numero_na_pagina"],
  ["o mesmo nome em tabela desalinhada", "Disciplina     Questões\nInglês         6\nTotal          6\nDisciplina                         Questões\nInglês                             8", "conferir outro_numero_na_pagina"],
  ["negação na linha", "Disciplina     Questões\nInglês         6         não eliminatória", "conferir frase_com_negacao"],
  ["título de outro tipo", "Disciplina     Questões\nTema           1\nDisciplina     Pontos\nInglês         6", "conferir coluna_incerta"],
  ["título desconhecido mais perto", "Disciplina     Questões\nTema           1\nDisciplina     Páginas\nInglês         6", "conferir coluna_incerta"],
  ["título em duas linhas de outro tipo", "Disciplina     Valor das\n               questões\nInglês         6", "conferir coluna_incerta"],
  ["um título para dois números", "Disciplina     Questões Peso\nInglês         6         2", "conferir coluna_incerta"],
  ["frase, sem tabela", "Questões\nInglês terá 6 questões", "conferir nome_fora_da_linha"],
  ["número de outra disciplina ao lado do nome da área", "Área        Disciplina     Questões\nInglês      Gramática      6", "conferir nome_fora_da_linha"],
])("número de questões com %s vai para conferir", (_, texto, esperado) => {
  const linha = texto.split("\n").findIndex((l) => l.startsWith("Inglês")) + 1;
  expect(doNumero("questoes", "Inglês", 6, [linha, linha], texto)).toBe(esperado);
});

test("blocos: número do conjunto e disciplina que não está na lista", () => {
  // Página 22 de salvador-educacao-2026.
  const texto = "a) acertar, no mínimo, 8 (oito) questões do módulo I;\nb) acertar, no mínimo, 9 (nove) questões do módulo II;\nMódulo I: Língua Portuguesa; Atualidades.";
  const bloco = (minimo: number, linha: number): Bloco => ({
    nome: c("Módulo I", 3),
    disciplinas: [c("Língua Portuguesa", 3), c("Atualidades", 3)],
    questoes: NAO_ENCONTRADO,
    peso: NAO_ENCONTRADO,
    minimo: c(minimo, linha),
  });
  const extracao = (minimo: number, linha: number): Extracao => {
    const base = comDisciplina({ nome: c("LÍNGUA PORTUGUESA", 3) });
    return { ...base, cargo_detalhado: { ...base.cargo_detalhado, blocos: [bloco(minimo, linha)] } };
  };
  // Número em frase nunca é confirmado.
  expect(situacao(extracao(8, 1), "minimo", texto)).toBe("conferir nome_fora_da_linha");
  expect(situacao(extracao(9, 2), "minimo", texto)).toBe("conferir nome_fora_da_linha");
  expect(situacao(extracao(8, 1), "blocos.0.disciplinas.0", texto)).toBe("confirmado");
  expect(situacao(extracao(8, 1), "blocos.0.disciplinas.1", texto)).toBe("conferir disciplina_fora_da_lista");
});

test("trecho adverso não trava a conferência", () => {
  const inicio = performance.now();
  for (const parte of ["a ", "a  ", "a-\n", "1  ", "a\n", "aa ab "]) {
    const texto = parte.repeat(4_000).slice(0, 11_000);
    const valor = parte.trim().split(/\s+/)[0]?.concat(" a".repeat(900), " b") ?? "";
    for (let i = 0; i < 20; i++) situacao(comDisciplina({ nome: c(valor, 1, 10), questoes: c(7, 1, 8), topicos: [c(valor, 1, 30)] }), "topicos.0", texto, texto);
  }
  const numeros = `${"a 1  \n".repeat(60)}a  ${"1  ".repeat(3_900)}`;
  for (let i = 0; i < 20; i++) situacao(comDisciplina({ nome: c("a", 61), questoes: c(1, 61) }), "questoes", numeros);
  expect(performance.now() - inicio).toBeLessThan(5_000);
});

test.each(["1  ", "1 ", "a  ", "a ", "a-  ", "a1  \n1  "])("mil tópicos em página hostil de %j são conferidos em menos de 2 segundos", (parte) => {
  const texto = `${parte.repeat(130).slice(0, 390)}\n`.repeat(140);
  const topicos = Array.from({ length: 1_000 }, (_, i) => c(`${"1 a ".repeat(200)}b`, 1 + (i % 110), 30 + (i % 110)));
  const disciplina = { nome: c("a", 1, 8), questoes: c(1, 1, 8), peso: c(1, 1, 8), pontos_minimos: c(1, 1, 8) };
  const disciplinas = Array.from({ length: 100 }, (_, i) => ({ ...disciplina, topicos: i === 0 ? topicos : [] }));
  const inicio = performance.now();
  const conferencias = conferirExtracao({ ...VAZIA, cargo_detalhado: { nome: NAO_ENCONTRADO, disciplinas, blocos: [] } }, [1, 2].map((numero) => ({ numero, texto })));
  expect(performance.now() - inicio).toBeLessThan(2_000);
  // A página tem de caber no teto, senão o teste não mede nada.
  expect(conferencias.some((r) => r.motivo === "pagina_grande")).toBe(false);
});

test("página muito maior que a de um edital é recusada sem leitura", () => {
  const inicio = performance.now();
  expect(situacao({ ...VAZIA, orgao: c("a", 1) }, "orgao", "a  ".repeat(500_000))).toBe("recusado pagina_grande");
  expect(performance.now() - inicio).toBeLessThan(2_000);
});
