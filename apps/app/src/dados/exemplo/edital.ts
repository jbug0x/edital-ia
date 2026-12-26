/* FICTÍCIO: órgão, banca, cargos, datas e matérias. Nenhum edital real foi usado. Só existe no modo de exemplo. */
import type { Edital, Materia, MateriaConferida } from "../tipos";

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

const materias: Materia[] = [
  {
    id: "por", nome: "Língua Portuguesa", questoes: 15, peso: 2, pagina: 12, paginaDosAssuntos: 61,
    assuntos: ["Interpretação de texto", "Concordância verbal", "Concordância nominal", "Crase", "Pontuação", "Regência", "Classes de palavras", "Redação oficial"],
  },
  {
    id: "mat", nome: "Matemática", questoes: 10, peso: 1, pagina: 12, paginaDosAssuntos: 62,
    assuntos: ["Porcentagem", "Regra de três", "Juros simples", "Razão e proporção", "Equações do 1º grau", "Leitura de gráficos"],
  },
  {
    id: "inf", nome: "Informática", questoes: 10, peso: null, pagina: 12, paginaDosAssuntos: 62,
    assuntos: ["Planilhas", "Editor de texto", "Navegadores", "Correio eletrônico", "Arquivos e pastas", "Cópias de segurança"],
  },
  {
    id: "dir", nome: "Noções de Direito", questoes: 10, peso: 2, pagina: 12, paginaDosAssuntos: 63,
    assuntos: ["Direitos e deveres individuais", "Poderes da administração", "Controle da administração", "Responsabilidade civil", "Organização do Estado", "Servidores na Constituição", "Processo administrativo"],
  },
  {
    id: "adm", nome: "Administração Pública", questoes: 10, peso: 3, pagina: 12, paginaDosAssuntos: 64,
    assuntos: ["Princípios da administração pública", "Organização administrativa", "Atos administrativos", "Licitações", "Contratos", "Orçamento público", "Arquivo e protocolo", "Atendimento ao público"],
  },
  {
    id: "leg", nome: "Legislação Municipal", questoes: 5, peso: 2, pagina: 12, paginaDosAssuntos: 65,
    assuntos: ["Estatuto dos servidores", "Lei orgânica", "Código de ética", "Plano de carreira", "Transparência"],
  },
];

/** Teste de esforço: 14 matérias, nomes longos, sem questões nem pesos. */
const nomes: [nome: string, assunto: string][] = [
  ["Língua Portuguesa", "Interpretação de texto"],
  ["Língua Inglesa", "Leitura de textos técnicos"],
  ["Raciocínio Lógico e Quantitativo", "Proposições e conectivos"],
  ["Ética Pública e Responsabilidade Profissional", "Código de ética"],
  ["Noções de Direito Administrativo", "Atos administrativos"],
  ["Noções de Direito Constitucional", "Direitos e garantias fundamentais"],
  ["Noções de Proteção de Dados Pessoais e de Proteção de Crianças e Adolescentes no Ambiente Digital", "Bases legais para o tratamento de dados"],
  ["Gestão de Riscos, Governança e Conformidade", "Controles internos"],
  ["Gestão Pública", "Planejamento estratégico"],
  ["Metodologia de Pesquisa e Produção de Conhecimento", "Pesquisa qualitativa e quantitativa"],
  ["Políticas Públicas Digitais", "Governo digital"],
  ["Administração Financeira e Orçamentária", "Ciclo orçamentário"],
  ["Estatística", "Medidas de posição"],
  ["Conhecimentos Específicos", "Processo de fiscalização"],
];
const muitas = nomes.map(([nome, assunto], i): Materia => ({
  id: `m${i + 1}`, nome, questoes: null, peso: null, pagina: 41, paginaDosAssuntos: 41,
  assuntos: [assunto, "Outro assunto de exemplo"],
}));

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

/** Se o edital não traz peso nenhum, não há pergunta por matéria (D26). */
export const aConferir = ({ materias: lidas }: Edital): MateriaConferida[] => {
  const nenhumTemPeso = lidas.every((m) => m.peso === null);
  return lidas.map((m) => ({ ...m, pesoDispensado: nenhumTemPeso, situacao: "lida" }));
};
