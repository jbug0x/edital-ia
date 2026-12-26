/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
/* Conteúdo FICTÍCIO, o mesmo do protótipo principal. Nenhum edital real foi usado. */
const MATS = {
  por: { nome: "Língua Portuguesa", s2: "PT", s3: "POR", q: 15, p: 2 },
  mat: { nome: "Matemática", s2: "MA", s3: "MAT", q: 10, p: 1 },
  inf: { nome: "Informática", s2: "IN", s3: "INF", q: 10, p: null },
  dir: { nome: "Noções de Direito", s2: "DI", s3: "DIR", q: 10, p: 2 },
  adm: { nome: "Administração Pública", s2: "AD", s3: "ADM", q: 10, p: 3 },
  leg: { nome: "Legislação Municipal", s2: "LE", s3: "LEG", q: 5, p: 2 },
};
const t = (mat, assunto, min, tipo = "novo") => ({ id: `${mat}-${assunto}-${tipo}`.replace(/[^a-zA-Z0-9]/g, ""), mat, assunto, min, tipo });
const SEMANA = [
  { dia: "Terça", curto: "ter", data: "12/01", tarefas: [t("adm", "Princípios da administração pública", 50), t("por", "Interpretação de texto", 40), t("dir", "Direitos e deveres individuais", 30)] },
  { dia: "Quarta", curto: "qua", data: "13/01", tarefas: [t("adm", "Princípios da administração pública", 15, "ontem"), t("por", "Interpretação de texto", 15, "ontem"), t("dir", "Direitos e deveres individuais", 60, "cont")] },
  { dia: "Quinta", curto: "qui", data: "14/01", tarefas: [t("dir", "Direitos e deveres individuais", 15, "ontem"), t("por", "Concordância verbal", 45), t("adm", "Organização administrativa", 60)] },
  { dia: "Sexta", curto: "sex", data: "15/01", tarefas: [] },
  { dia: "Sábado", curto: "sáb", data: "16/01", tarefas: [t("por", "Concordância verbal", 15, "na quinta"), t("adm", "Organização administrativa", 15, "na quinta"), t("por", "Concordância verbal", 60, "cont"), t("leg", "Estatuto dos servidores", 60), t("adm", "Organização administrativa", 60, "cont"), t("mat", "Porcentagem", 30)] },
  { dia: "Domingo", curto: "dom", data: "17/01", tarefas: [t("leg", "Estatuto dos servidores", 15, "ontem"), t("mat", "Porcentagem", 15, "ontem"), t("dir", "Poderes da administração", 45), t("inf", "Planilhas", 45)] },
  { dia: "Segunda", curto: "seg", data: "18/01", tarefas: [t("dir", "Poderes da administração", 15, "ontem"), t("inf", "Planilhas", 15, "ontem"), t("dir", "Poderes da administração", 60, "cont")] },
];
const CENAS = {
  normal: { rotulo: "dia comum", dia: "Terça, 12 de janeiro", curto: "Ter 12/01", falta: 103, tarefas: SEMANA[0].tarefas, amanha: "Amanhã: 1h30, começando por uma revisão curta." },
  atraso: { rotulo: "depois de um atraso", dia: "Sábado, 16 de janeiro", curto: "Sáb 16/01", falta: 99, amanha: "Amanhã: 2h, começando por uma revisão curta.",
    tarefas: [t("dir", "Direitos e deveres individuais", 15, "na quarta"), t("por", "Concordância verbal", 45), t("adm", "Organização administrativa", 60), t("leg", "Estatuto dos servidores", 60), t("por", "Concordância verbal", 60, "cont")] },
};
const MUDOU = [["Direitos e deveres, revisão", "qui 14", "hoje"], ["Concordância verbal", "qui 14", "hoje"], ["Organização administrativa", "qui 14", "hoje"], ["Porcentagem", "hoje", "dom 17"], ["Planilhas", "dom 17", "seg 18"]];

/* ---------- Papéis de cor ---------- */
const PAPEIS = [
  ["bg", "Fundo", "página"], ["sup", "Segunda camada", "área de apoio"], ["texto", "Texto", "leitura"], ["suave", "Texto secundário", "detalhe"],
  ["linha", "Linha", "separação, nunca o único sinal"], ["controle", "Contorno", "borda de campo e botão"], ["acao", "Ação", "botão principal"], ["acaotexto", "Texto da ação", "dentro do botão"],
  ["foco", "Foco", "anel do teclado"], ["marca", "Marca-texto", "trecho do edital"], ["marcatexto", "Texto marcado", "sobre o marca-texto"], ["aviso", "Aviso", "dado que falta, estimativa"], ["avisotexto", "Texto do aviso", "sobre o aviso"], ["erro", "Erro", "só falha e exclusão, nunca atraso"],
];
const PAPEIS_DE = {
  linha: [["placa", "Placa", "faixa do topo"], ["placatexto", "Texto da placa", "sobre a placa"], ["trilho", "Trilho", "a linha do dia"], ["por", "Português", "matéria"], ["mat", "Matemática", "matéria"], ["inf", "Informática", "matéria"], ["dir", "Direito", "matéria"], ["adm", "Administração", "matéria"], ["leg", "Legislação", "matéria"], ["mtexto", "Texto na matéria", "sobre as seis cores"]],
  gabarito: [["faixa", "Faixa impressa", "linhas alternadas"], ["tinta", "Tinta do formulário", "molduras e bolhas vazias"], ["tintatexto", "Texto impresso", "rótulos do formulário"], ["caneta", "Caneta", "o que a pessoa preencheu"], ["canetatexto", "Texto na caneta", "dentro da bolha cheia"]],
  cartaz: [["tom1", "Faixa 1", "blocos de tempo"], ["tom2", "Faixa 2", "blocos de tempo"], ["tom3", "Faixa 3", "blocos de tempo"]],
};

/* Valores em OKLCH: "luz croma matiz". A página calcula o hex. */
const comum = {
  claro: { marca: ".92 .13 100", marcatexto: ".22 .02 260", aviso: ".94 .06 90", avisotexto: ".36 .07 70", erro: ".48 .17 25" },
  escuro: { marca: ".45 .08 95", marcatexto: ".97 .02 100", aviso: ".31 .045 85", avisotexto: ".9 .07 90", erro: ".8 .1 22" },
};
const vivas = { por: ".8 .1 245", mat: ".87 .16 95", inf: ".84 .11 185", dir: ".8 .12 350", adm: ".8 .14 62", leg: ".86 .17 128", mtexto: ".2 .02 260" };
const cer = (h, c = 1) => ({ bg: `.8 ${0.145 * c} ${h}`, sup: `.87 ${0.1 * c} ${h + 8}`, texto: `.23 ${0.05 * c} ${h - 18}`, suave: `.32 ${0.06 * c} ${h - 18}`, linha: `.62 ${0.115 * c} ${h - 10}`, controle: `.38 ${0.07 * c} ${h - 18}`, acao: `.23 ${0.05 * c} ${h - 18}`, acaotexto: `.94 ${0.05 * c} ${h + 15}`, foco: ".3 .12 262", tom1: `.87 ${0.1 * c} ${h + 8}`, tom2: `.74 ${0.145 * c} ${h - 8}`, tom3: `.93 ${0.055 * c} ${h + 15}` });
const noite = (h, c = 1, l = 0) => ({ bg: `${0.29 + l} ${0.08 * c} ${h}`, sup: `${0.35 + l} ${0.09 * c} ${h}`, texto: `.95 .03 ${h + 30}`, suave: `.85 .055 ${h + 25}`, linha: `.47 .1 ${h}`, controle: `.74 .09 ${h + 12}`, acao: `.84 .13 ${h + 26}`, acaotexto: `.22 .05 ${h}`, foco: ".92 .08 200", tom1: `${0.37 + l} ${0.1 * c} ${h}`, tom2: `${0.43 + l} ${0.115 * c} ${h + 3}`, tom3: `${0.235 + l} ${0.06 * c} ${h}` });

const DIRECOES = {
  linha: {
    n: 1, nome: "Linha", fonte: "Signika", temaPadrao: "claro",
    ideia: "O dia é uma linha com paradas. Você só precisa ver a próxima, e a linha sempre chega na prova.",
    cena: "Ônibus cheio às 18h40, uma mão no apoio e a outra no celular, com o sol batendo na tela. Pede fundo claro, placa escura e cor chapada que se reconhece de relance.",
    estrategia: "Paleta completa: seis cores, uma por matéria. Cor é sempre matéria, e botão é sempre tinta escura.",
    cliche: "Evitou o azul-marinho com dourado de concurso e, no segundo nível, o painel de curso com anéis de progresso: aqui a cor informa a matéria, e o progresso é o caminho andado.",
    risco: "Seis cores pedem disciplina. Edital com 12 matérias precisa repetir cor, e aí a sigla resolve.",
    tipografia: "Signika foi desenhada para sinalização. Uma família só, com peso forte nos nomes.",
    forma: [["Raio", "6 px em botão, campo e painel. Parada é sempre círculo."], ["Espaço", "4, 8, 12, 16, 24, 40 e 64 px. Entre paradas, 24."], ["Movimento", "Ao marcar, a próxima parada abre em 200 ms. Na página inicial, o desvio se desenha em 700 ms."]],
    paletas: [
      { nome: "Placas", nota: "Cores vivas com texto escuro, como sinalização de rua.",
        claro: { ...comum.claro, bg: ".985 .003 250", sup: ".945 .007 250", texto: ".22 .02 260", suave: ".45 .02 260", linha: ".86 .012 255", controle: ".56 .02 255", acao: ".22 .02 260", acaotexto: ".985 .003 250", foco: ".5 .19 262", placa: ".24 .025 260", placatexto: ".97 .005 250", trilho: ".24 .025 260", ...vivas },
        escuro: { ...comum.escuro, bg: ".205 .018 260", sup: ".255 .02 260", texto: ".94 .008 260", suave: ".76 .015 260", linha: ".36 .02 260", controle: ".62 .02 260", acao: ".94 .008 260", acaotexto: ".19 .015 260", foco: ".8 .12 250", placa: ".31 .03 260", placatexto: ".97 .005 250", trilho: ".86 .01 260", ...vivas } },
      { nome: "Mineral", nota: "Cores fechadas com texto claro, mais quietas.",
        claro: { ...comum.claro, bg: ".96 .007 160", sup: ".915 .012 160", texto: ".24 .02 200", suave: ".44 .02 200", linha: ".83 .015 170", controle: ".53 .02 190", acao: ".3 .045 215", acaotexto: ".97 .008 160", foco: ".5 .16 262", placa: ".3 .045 215", placatexto: ".97 .008 160", trilho: ".3 .045 215", por: ".45 .1 255", mat: ".47 .085 90", inf: ".45 .075 195", dir: ".43 .12 350", adm: ".48 .11 48", leg: ".45 .09 138", mtexto: ".98 .006 160" },
        escuro: { ...comum.escuro, bg: ".2 .015 210", sup: ".26 .02 210", texto: ".94 .01 170", suave: ".77 .018 180", linha: ".37 .02 200", controle: ".63 .02 190", acao: ".87 .04 180", acaotexto: ".2 .02 210", foco: ".8 .12 250", placa: ".32 .045 215", placatexto: ".97 .008 160", trilho: ".8 .025 190", por: ".5 .1 255", mat: ".5 .09 90", inf: ".49 .08 195", dir: ".48 .13 350", adm: ".51 .115 48", leg: ".49 .1 138", mtexto: ".985 .004 160" } },
    ],
  },
  gabarito: {
    n: 2, nome: "Gabarito", fonte: "Gabarito", temaPadrao: "claro",
    ideia: "O dia é um cartão-resposta. Terminou uma tarefa, você preenche a bolha.",
    cena: "Mesa da cozinha às 21h30, luminária acesa, edital impresso e caneta ao lado do celular. Pede papel claro, tinta de formulário e caneta.",
    estrategia: "Comprometida: uma tinta de formulário cobre as faixas, e a caneta só aparece no que você preencheu ou pode tocar.",
    cliche: "Evitou o caderno creme com serifa, saída comum de app de estudo “calmo”, e usou um objeto que é só de quem faz prova: o cartão-resposta.",
    risco: "Cartão-resposta pode lembrar a tensão da prova. É a primeira coisa a testar com pessoas. Já existe um concorrente chamado Gabaritei, então o nome da direção não serve para o produto.",
    tipografia: "Gabarito foi criada para uma plataforma de ensino do Brasil. As letras redondas repetem a bolha.",
    forma: [["Raio", "Bolha e botão são redondos. Cartão tem canto reto, como papel."], ["Espaço", "4, 8, 12, 16, 24, 40 e 64 px. Linha do cartão com 64 no mínimo."], ["Movimento", "A caneta preenche a bolha em 260 ms. Fora isso, só a seta e o toque no botão se movem."]],
    paletas: [
      { nome: "Caneta azul", nota: "Tinta laranja de formulário e caneta azul.",
        claro: { ...comum.claro, bg: ".985 .006 45", sup: ".96 .02 48", texto: ".27 .05 265", suave: ".45 .045 265", linha: ".84 .07 48", controle: ".57 .13 45", acao: ".44 .19 264", acaotexto: ".985 .006 250", foco: ".27 .05 265", faixa: ".935 .04 50", tinta: ".61 .15 45", tintatexto: ".46 .12 42", caneta: ".44 .19 264", canetatexto: ".985 .006 250" },
        escuro: { ...comum.escuro, bg: ".2 .014 45", sup: ".23 .024 45", texto: ".94 .014 70", suave: ".78 .025 60", linha: ".4 .06 45", controle: ".66 .11 48", acao: ".78 .11 255", acaotexto: ".19 .04 262", foco: ".94 .014 70", faixa: ".265 .036 45", tinta: ".66 .12 48", tintatexto: ".81 .085 55", caneta: ".78 .11 255", canetatexto: ".19 .04 262" } },
      { nome: "Caneta preta", nota: "Tinta azul-piscina e caneta preta.",
        claro: { ...comum.claro, bg: ".985 .005 200", sup: ".96 .02 200", texto: ".21 .02 250", suave: ".43 .025 230", linha: ".83 .05 200", controle: ".54 .085 210", acao: ".21 .02 250", acaotexto: ".985 .005 200", foco: ".5 .19 262", faixa: ".935 .038 198", tinta: ".59 .097 205", tintatexto: ".43 .075 215", caneta: ".21 .02 250", canetatexto: ".985 .005 200" },
        escuro: { ...comum.escuro, bg: ".195 .014 215", sup: ".23 .022 212", texto: ".95 .01 200", suave: ".78 .02 205", linha: ".39 .045 208", controle: ".64 .085 205", acao: ".95 .01 200", acaotexto: ".2 .014 215", foco: ".84 .11 90", faixa: ".265 .032 210", tinta: ".64 .085 205", tintatexto: ".82 .07 200", caneta: ".95 .01 200", canetatexto: ".2 .014 215" } },
    ],
  },
  cartaz: {
    n: 3, nome: "Cartaz", fonte: "Archivo", temaPadrao: "escuro",
    ideia: "A tarefa de agora ocupa a tela como um cartaz de rua. O resto do dia aparece embaixo, no tamanho do tempo que leva.",
    cena: "Quarto dividido às 22h15, luz apagada, alguém dormindo ao lado, brilho no mínimo. Pede cor funda e quente, texto enorme e quase nada para ler.",
    estrategia: "Encharcada: a tela inteira é a cor. Uma cor só, em quatro tons, e o tom separa um bloco do outro.",
    cliche: "Evitou o modo escuro cinza com um azul brilhante, cara de ferramenta de tecnologia: o escuro aqui é cor de verdade, e a altura do bloco é o tempo.",
    risco: "É a mais marcante e a que mais cansa se passar da medida. Nas telas com muito dado, a cor perde força para a leitura.",
    tipografia: "Archivo vai da letra bem estreita à larga. Estreita e pesada no assunto, para nome comprido caber grande. Normal no resto.",
    forma: [["Raio", "Zero. Tudo é bloco."], ["Espaço", "4, 8, 12, 16, 24, 40 e 64 px. Bloco de tempo no celular: 2,8 px por minuto, com mínimo de 44."], ["Movimento", "Ao marcar, o bloco seguinte sobe e vira o cartaz em 240 ms."]],
    paletas: [
      { nome: "Jambo", nota: "Rosa de jambo de dia, vinho à noite.", claro: { ...comum.claro, ...cer(358, 0.8), aviso: ".95 .045 85", erro: ".4 .14 25" }, escuro: { ...comum.escuro, ...noite(352), aviso: ".88 .07 90", avisotexto: ".3 .07 60", erro: ".88 .07 25" } },
      { nome: "Caju", nota: "Laranja de caju de dia, ferrugem à noite.", claro: { ...comum.claro, ...cer(66), aviso: ".95 .045 85", erro: ".4 .14 25" }, escuro: { ...comum.escuro, ...noite(42, 1.25, .05), aviso: ".88 .07 90", avisotexto: ".3 .07 60", erro: ".88 .07 25" } },
    ],
  },
};

/* Converte para RGB linear e baixa a croma até a cor existir em qualquer tela (sRGB). */
function rgb(v) {
  const [L, C, H] = v.split(" ").map(Number), h = (H * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
for (const d of Object.values(DIRECOES)) for (const p of d.paletas) for (const m of ["claro", "escuro"]) for (const [k, v] of Object.entries(p[m])) {
  let [L, C, H] = v.split(" ").map(Number);
  const texto = () => `${+L.toFixed(3)} ${+C.toFixed(3)} ${Math.round(H % 360)}`;
  while (C > 0 && rgb(texto()).some((x) => x < -0.001 || x > 1.001)) C -= 0.002;
  p[m][k] = texto();
}
