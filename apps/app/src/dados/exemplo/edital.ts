/* FICTÍCIO: órgão, banca, cargos, datas e matérias. Nenhum edital real foi usado. Só existe no modo de exemplo. */
import type { Assunto, Edital, Materia, MateriaConferida } from "../tipos";

const cargos: Edital["cargos"] = [
  { nome: "Agente de Fiscalização", escolaridade: "Nível médio", vagas: 6 },
  { nome: "Analista de Sistemas", escolaridade: "Nível superior", vagas: 2 },
  { nome: "Assistente Administrativo", escolaridade: "Nível médio", vagas: 40 },
  { nome: "Assistente Social", escolaridade: "Nível superior", vagas: 8 },
  { nome: "Auxiliar de Biblioteca", escolaridade: "Nível médio", vagas: 4 },
  { nome: "Contador", escolaridade: "Nível superior", vagas: 3 },
  { nome: "Enfermeiro", escolaridade: "Nível superior", vagas: 12 },
  { nome: "Motorista", escolaridade: "Nível fundamental", vagas: 10 },
  { nome: "Professor de Educação Infantil", escolaridade: "Nível superior", vagas: 55 },
  { nome: "Técnico de Enfermagem", escolaridade: "Nível médio", vagas: 20 },
];
export const CARGO_DO_EXEMPLO = "Assistente Administrativo";

const assuntosDe = (materia: string, nomes: string[]): Assunto[] => nomes.map((nome, i) => ({ id: `${materia}-${i + 1}`, nome }));

const materias: Materia[] = [
  {
    id: "por", nome: "Língua Portuguesa", questoes: 15, peso: 2, pagina: 12, paginaDosAssuntos: 61,
    assuntos: assuntosDe("por", [
      "Interpretação de texto", "Tipos e gêneros textuais", "Coesão e coerência", "Sentido próprio e figurado", "Sinônimos e antônimos",
      "Ortografia oficial", "Acentuação gráfica", "Classes de palavras", "Verbos: tempos e modos", "Colocação de pronomes",
      "Termos da oração", "Orações coordenadas e subordinadas", "Concordância verbal", "Concordância nominal", "Regência verbal e nominal",
      "Crase", "Pontuação", "Discurso direto e indireto", "Reescrita de frases", "Redação oficial",
    ]),
  },
  {
    id: "mat", nome: "Matemática", questoes: 10, peso: 1, pagina: 12, paginaDosAssuntos: 62,
    assuntos: assuntosDe("mat", [
      "Operações com números inteiros", "Frações e números decimais", "Múltiplos e divisores", "Razão e proporção", "Divisão proporcional",
      "Regra de três", "Porcentagem", "Juros simples", "Equações do 1º grau", "Sistemas de equações", "Medidas de comprimento, massa e tempo",
      "Áreas e perímetros", "Leitura de gráficos e tabelas", "Média aritmética",
    ]),
  },
  {
    id: "inf", nome: "Informática", questoes: 10, peso: null, pagina: 12, paginaDosAssuntos: 62,
    assuntos: assuntosDe("inf", [
      "Partes do computador", "Sistema operacional", "Arquivos e pastas", "Editor de texto", "Planilhas: fórmulas", "Planilhas: gráficos",
      "Apresentações", "Navegadores", "Pesquisa na internet", "Correio eletrônico", "Armazenamento em nuvem", "Cópias de segurança",
      "Vírus e golpes comuns",
    ]),
  },
  {
    id: "dir", nome: "Noções de Direito", questoes: 10, peso: 2, pagina: 12, paginaDosAssuntos: 63,
    assuntos: assuntosDe("dir", [
      "Direitos e deveres individuais", "Direitos sociais", "Nacionalidade e direitos políticos", "Organização do Estado",
      "Servidores na Constituição", "Poderes da administração", "Controle da administração", "Responsabilidade civil do Estado",
      "Improbidade administrativa", "Processo administrativo", "Serviços públicos", "Bens públicos", "Crimes contra a administração",
    ]),
  },
  {
    id: "adm", nome: "Administração Pública", questoes: 10, peso: 3, pagina: 12, paginaDosAssuntos: 64,
    assuntos: assuntosDe("adm", [
      "Princípios da administração pública", "Organização administrativa", "Atos administrativos", "Licitações: modalidades", "Licitações: fases",
      "Contratos administrativos", "Planejamento e metas", "Orçamento público", "Receita e despesa", "Gestão de pessoas", "Gestão de materiais",
      "Controle de patrimônio", "Arquivo: tipos e prazos", "Protocolo de documentos", "Atendimento ao público", "Trabalho em equipe",
    ]),
  },
  {
    id: "leg", nome: "Legislação Municipal", questoes: 5, peso: 2, pagina: 12, paginaDosAssuntos: 65,
    assuntos: assuntosDe("leg", [
      "Estatuto dos servidores: direitos", "Estatuto dos servidores: deveres", "Lei orgânica do município", "Código de ética",
      "Plano de carreira", "Regimento interno", "Transparência e acesso à informação",
    ]),
  },
];

/** Teste de esforço: 14 matérias, nomes longos, sem questões nem pesos. */
const muitas = ([
  ["Língua Portuguesa", ["Interpretação de texto", "Coesão e coerência", "Concordância", "Regência e crase", "Pontuação", "Redação oficial"]],
  ["Língua Inglesa", ["Leitura de textos técnicos", "Vocabulário", "Tempos verbais", "Conectivos"]],
  ["Raciocínio Lógico e Quantitativo", ["Proposições e conectivos", "Tabelas-verdade", "Conjuntos", "Contagem", "Probabilidade"]],
  ["Ética Pública e Responsabilidade Profissional", ["Código de ética", "Conflito de interesses", "Deveres do servidor"]],
  ["Noções de Direito Administrativo", ["Atos administrativos", "Poderes da administração", "Licitações", "Contratos", "Processo administrativo"]],
  ["Noções de Direito Constitucional", ["Direitos e garantias fundamentais", "Organização do Estado", "Administração pública na Constituição"]],
  [
    "Noções de Proteção de Dados Pessoais e de Proteção de Crianças e Adolescentes no Ambiente Digital",
    ["Bases legais para o tratamento de dados", "Direitos do titular", "Incidentes de segurança", "Dados de crianças e adolescentes"],
  ],
  ["Gestão de Riscos, Governança e Conformidade", ["Controles internos", "Mapa de riscos", "Linhas de defesa", "Auditoria"]],
  ["Gestão Pública", ["Planejamento estratégico", "Indicadores", "Gestão de processos", "Gestão de projetos"]],
  ["Metodologia de Pesquisa e Produção de Conhecimento", ["Pesquisa qualitativa e quantitativa", "Amostragem", "Citação de fontes"]],
  ["Políticas Públicas Digitais", ["Governo digital", "Inclusão digital", "Dados abertos"]],
  ["Administração Financeira e Orçamentária", ["Ciclo orçamentário", "Receita pública", "Despesa pública", "Responsabilidade fiscal"]],
  ["Estatística", ["Medidas de posição", "Medidas de dispersão", "Gráficos e tabelas", "Correlação"]],
  ["Conhecimentos Específicos", ["Processo de fiscalização", "Autos e notificações", "Relatórios técnicos", "Atendimento a denúncias", "Vistoria"]],
] as [string, string[]][]).map(([nome, nomes], i): Materia => ({
  id: `m${i + 1}`, nome, questoes: null, peso: null, pagina: 41, paginaDosAssuntos: 41, assuntos: assuntosDe(`m${i + 1}`, nomes),
}));

const ASSUNTO_LONGO =
  "Princípios constitucionais da administração pública: legalidade, impessoalidade, moralidade, publicidade e eficiência; responsabilidade civil do Estado e direito de regresso";

export const PROVA = "2027-04-25";
export const EDITAL: Edital = {
  orgao: "Prefeitura de Exemplópolis",
  banca: "Banca Exemplo",
  totalDePaginas: 118,
  paginas: { banca: 1, cargos: 3, data: 7 },
  cargos,
  prova: PROVA,
  materias,
  minimoPorMateria: null,
};
export const EDITAL_SEM_DATA: Edital = { ...EDITAL, prova: null };
export const EDITAL_COM_14_MATERIAS: Edital = { ...EDITAL, materias: muitas };
/** Mais matérias que cores, e nomes do tamanho dos que os editais de verdade têm. */
export const EDITAL_COM_18_MATERIAS: Edital = {
  ...EDITAL,
  materias: [
    ...muitas,
    ...["Direito Tributário", "Contabilidade Pública", "Arquivologia", "Legislação sobre Pessoas com Deficiência, Acessibilidade e Atendimento Prioritário no Serviço Público Municipal"].map(
      (nome, i): Materia => ({ id: `m${i + 15}`, nome, questoes: null, peso: null, pagina: 41, paginaDosAssuntos: 41, assuntos: assuntosDe(`m${i + 15}`, [`${ASSUNTO_LONGO}; ${ASSUNTO_LONGO.toLowerCase()}`, "Conceitos gerais"]) }),
    ),
  ],
};
export const comProvaEm = (prova: string): Edital => ({ ...EDITAL, prova });
export const EDITAL_COM_ASSUNTO_LONGO: Edital = {
  ...EDITAL,
  materias: materias.map((m) => (m.id === "adm" ? { ...m, assuntos: [{ id: "adm-1", nome: ASSUNTO_LONGO }, ...m.assuntos.slice(1)] } : m)),
};

/** Se o edital não traz peso nenhum, não há pergunta por matéria (D26). */
export const aConferir = ({ materias: lidas }: Edital): MateriaConferida[] => {
  const nenhumTemPeso = lidas.every((m) => m.peso === null);
  return lidas.map((m) => ({ ...m, pesoDispensado: nenhumTemPeso, situacao: "lida" }));
};
