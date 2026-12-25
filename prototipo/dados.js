/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
/* Tudo aqui é FICTÍCIO: órgão, banca, cargos, datas, matérias e plano. Nenhum edital real foi usado. */
const NOME = "edital-app"; // provisório, igual a NOME_DO_APP

const EDITAL = {
  orgao: "Prefeitura de Exemplópolis",
  banca: "Banca Exemplo",
  cargo: "Assistente Administrativo",
  arquivo: "edital-exemplo.pdf",
  paginas: 118,
};

const CARGOS = [
  ["Agente de Fiscalização", "Nível médio", 6],
  ["Analista de Sistemas", "Nível superior", 2],
  ["Assistente Administrativo", "Nível médio", 40],
  ["Assistente Social", "Nível superior", 8],
  ["Auxiliar de Biblioteca", "Nível médio", 4],
  ["Contador", "Nível superior", 3],
  ["Enfermeiro", "Nível superior", 12],
  ["Motorista", "Nível fundamental", 10],
  ["Professor de Educação Infantil", "Nível superior", 55],
  ["Técnico de Enfermagem", "Nível médio", 20],
].map(([nome, nivel, vagas]) => ({ nome, nivel, vagas }));

/* horas: parte das 169 h de estudo (semanas 1 a 13) que a matéria recebe no plano de exemplo. */
const MATERIAS = [
  { id: "por", nome: "Língua Portuguesa", questoes: 15, peso: 2, pagTopicos: 61, dominio: "Já vi", horas: 40,
    topicos: ["Interpretação de texto", "Concordância verbal", "Concordância nominal", "Crase", "Pontuação", "Regência", "Classes de palavras", "Redação oficial"] },
  { id: "mat", nome: "Matemática", questoes: 10, peso: 1, pagTopicos: 62, dominio: "Sei bem", horas: 7.5,
    topicos: ["Porcentagem", "Regra de três", "Juros simples", "Razão e proporção", "Equações do 1º grau", "Leitura de gráficos"] },
  { id: "inf", nome: "Informática", questoes: 10, peso: null, pagTopicos: 62, dominio: "Já vi", horas: 13.5,
    topicos: ["Planilhas", "Editor de texto", "Navegadores", "Correio eletrônico", "Arquivos e pastas", "Cópias de segurança"] },
  { id: "dir", nome: "Noções de Direito", questoes: 10, peso: 2, pagTopicos: 63, dominio: "Nunca estudei", horas: 38,
    topicos: ["Direitos e deveres individuais", "Poderes da administração", "Controle da administração", "Responsabilidade civil", "Organização do Estado", "Servidores na Constituição", "Processo administrativo"] },
  { id: "adm", nome: "Administração Pública", questoes: 10, peso: 3, pagTopicos: 64, dominio: "Nunca estudei", horas: 57,
    topicos: ["Princípios da administração pública", "Organização administrativa", "Atos administrativos", "Licitações", "Contratos", "Orçamento público", "Arquivo e protocolo", "Atendimento ao público"] },
  { id: "leg", nome: "Legislação Municipal", questoes: 5, peso: 2, pagTopicos: 65, dominio: "Já vi", horas: 13,
    topicos: ["Estatuto dos servidores", "Lei orgânica", "Código de ética", "Plano de carreira", "Transparência"] },
];
const materia = (id) => MATERIAS.find((m) => m.id === id);

/* Tarefa: matéria, assunto, minutos e tipo. Tipo: "novo", "cont" (continuação) ou quando estudou (revisão). */
const t = (mat, assunto, min, tipo = "novo") => ({ id: `${mat}|${assunto}|${tipo}`, mat, assunto, min, tipo });
const SEMANA = [
  { dia: "Terça", data: "12/01", tarefas: [t("adm", "Princípios da administração pública", 50), t("por", "Interpretação de texto", 40), t("dir", "Direitos e deveres individuais", 30)] },
  { dia: "Quarta", data: "13/01", tarefas: [t("adm", "Princípios da administração pública", 15, "ontem"), t("por", "Interpretação de texto", 15, "ontem"), t("dir", "Direitos e deveres individuais", 60, "cont")] },
  { dia: "Quinta", data: "14/01", tarefas: [t("dir", "Direitos e deveres individuais", 15, "ontem"), t("por", "Concordância verbal", 45), t("adm", "Organização administrativa", 60)] },
  { dia: "Sexta", data: "15/01", tarefas: [] },
  { dia: "Sábado", data: "16/01", tarefas: [t("por", "Concordância verbal", 15, "na quinta"), t("adm", "Organização administrativa", 15, "na quinta"), t("por", "Concordância verbal", 60, "cont"), t("leg", "Estatuto dos servidores", 60), t("adm", "Organização administrativa", 60, "cont"), t("mat", "Porcentagem", 30)] },
  { dia: "Domingo", data: "17/01", tarefas: [t("leg", "Estatuto dos servidores", 15, "ontem"), t("mat", "Porcentagem", 15, "ontem"), t("dir", "Poderes da administração", 45), t("inf", "Planilhas", 45)] },
  { dia: "Segunda", data: "18/01", tarefas: [t("dir", "Poderes da administração", 15, "ontem"), t("inf", "Planilhas", 15, "ontem"), t("dir", "Poderes da administração", 60, "cont")] },
];
const SABADO_REFEITO = [t("dir", "Direitos e deveres individuais", 15, "na quarta"), t("por", "Concordância verbal", 45), t("adm", "Organização administrativa", 60), t("leg", "Estatuto dos servidores", 60), t("por", "Concordância verbal", 60, "cont")];

/* Semanas 2 a 15. Até a 13, os assuntos que ainda não apareceram; depois, revisão geral. */
const SEMANAS = (() => {
  const usados = new Set(SEMANA.flatMap((d) => d.tarefas.map((x) => x.assunto)));
  const filas = MATERIAS.map((m) => m.topicos.filter((x) => !usados.has(x)).map((x) => [m.nome, x]));
  const fila = [];
  while (filas.some((f) => f.length)) filas.forEach((f) => f.length && fila.push(f.shift()));
  const total = fila.length;
  const f = (d) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return Array.from({ length: 14 }, (_, i) => {
    const n = i + 2;
    const revisao = n > 13;
    const quantos = Math.ceil((total * (i + 1)) / 12) - Math.ceil((total * i) / 12);
    return {
      n,
      datas: [f(new Date(2027, 0, 12 + (n - 1) * 7)), n === 15 ? "24/04" : f(new Date(2027, 0, 18 + (n - 1) * 7))],
      min: n === 15 ? 570 : 780,
      revisao,
      assuntos: revisao ? [] : fila.splice(0, quantos),
    };
  });
})();

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const NIVEIS = ["Nunca estudei", "Já vi", "Sei bem"];

const PLANOS = {
  mensal: { nome: "Mensal", preco: "R$ 29,90", periodo: "por mês", nota: "Até a sua prova são 4 pagamentos: R$ 119,60.", proxima: "12/02/2027" },
  semestral: { nome: "Semestral", preco: "R$ 119,40", periodo: "a cada 6 meses", nota: "Equivale a R$ 19,90 por mês. Um pagamento cobre até a sua prova.", proxima: "12/07/2027" },
};

/* cod: código do leitor no contrato da rodada 2. "app" é caso que o leitor não conhece. */
const ERROS_PDF = {
  protegido: { cod: "protegido_por_senha", rotulo: "PDF com senha", titulo: "Este PDF tem senha", texto: "Baixe o edital de novo no site da banca ou salve uma cópia sem senha." },
  grande: { cod: "grande_demais", rotulo: "Arquivo grande", titulo: "O arquivo passa de 50 MB", texto: "Veja se a banca oferece uma versão menor ou com os anexos separados." },
  paginas: { cod: "paginas_demais", rotulo: "Páginas demais", titulo: "O PDF passa de 300 páginas", texto: "Envie só o edital, sem outros documentos no mesmo arquivo." },
  "nao-pdf": { cod: "nao_e_pdf", rotulo: "Não é PDF", titulo: "Este arquivo não é um PDF", texto: "Foto e documento do Word não funcionam aqui. Baixe o edital em PDF no site da banca." },
  corrompido: { cod: "corrompido", rotulo: "Arquivo com defeito", titulo: "Não conseguimos abrir o arquivo", texto: "Ele pode ter sido baixado pela metade. Baixe de novo e envie outra vez." },
  "nao-edital": { cod: "app", rotulo: "Não é edital", titulo: "Não achamos um concurso neste PDF", texto: "Ele não traz cargos nem matérias. Confira se é o edital de abertura. Este envio não gastou seu edital grátis." },
  demorou: { cod: "tempo_esgotado", rotulo: "Leitura demorou demais", titulo: "A leitura demorou demais e parou", texto: "Acontece mais com edital escaneado. Envie de novo. Este envio não gastou seu edital grátis." },
  conexao: { cod: "app", rotulo: "Conexão caiu", titulo: "O envio parou no meio", texto: "A conexão caiu. Quando a internet voltar, envie de novo." },
};
