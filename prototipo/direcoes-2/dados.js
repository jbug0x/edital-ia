/* eslint-disable @typescript-eslint/no-unused-vars -- script clássico: as páginas usam o que este arquivo declara */
"use strict";
/* Tudo aqui é FICTÍCIO: o mesmo exemplo de prototipo/direcoes/dados.js e prototipo/dados.js. */
const MATS = {
  por: { breve: "Português", nome: "Língua Portuguesa", s: "POR", q: 15, p: 2, pag: 61, topicos: ["Interpretação de texto", "Concordância verbal", "Concordância nominal", "Crase", "Pontuação", "Regência", "Classes de palavras", "Redação oficial"] },
  mat: { breve: "Matemática", nome: "Matemática", s: "MAT", q: 10, p: 1, pag: 62, topicos: ["Porcentagem", "Regra de três", "Juros simples", "Razão e proporção", "Equações do 1º grau", "Leitura de gráficos"] },
  inf: { breve: "Informática", nome: "Informática", s: "INF", q: 10, p: null, pag: 62, topicos: ["Planilhas", "Editor de texto", "Navegadores", "Correio eletrônico", "Arquivos e pastas", "Cópias de segurança"] },
  dir: { breve: "Direito", nome: "Noções de Direito", s: "DIR", q: 10, p: 2, pag: 63, topicos: ["Direitos e deveres individuais", "Poderes da administração", "Controle da administração", "Responsabilidade civil", "Organização do Estado", "Servidores na Constituição", "Processo administrativo"] },
  adm: { breve: "Administração", nome: "Administração Pública", s: "ADM", q: 10, p: 3, pag: 64, topicos: ["Princípios da administração pública", "Organização administrativa", "Atos administrativos", "Licitações", "Contratos", "Orçamento público", "Arquivo e protocolo", "Atendimento ao público"] },
  leg: { breve: "Legislação", nome: "Legislação Municipal", s: "LEG", q: 5, p: 2, pag: 65, topicos: ["Estatuto dos servidores", "Lei orgânica", "Código de ética", "Plano de carreira", "Transparência"] },
};
const t = (mat, assunto, min, tipo = "novo") => ({ mat, assunto, min, tipo });
const dia = (nome, curto, data, tarefas) => ({ nome, curto, data, n: data.slice(0, 2), tarefas, total: tarefas.reduce((s, x) => s + x.min, 0) });
const SEMANA = [
  dia("Terça", "ter", "12/01", [t("adm", "Princípios da administração pública", 50), t("por", "Interpretação de texto", 40), t("dir", "Direitos e deveres individuais", 30)]),
  dia("Quarta", "qua", "13/01", [t("adm", "Princípios da administração pública", 15, "ontem"), t("por", "Interpretação de texto", 15, "ontem"), t("dir", "Direitos e deveres individuais", 60, "cont")]),
  dia("Quinta", "qui", "14/01", [t("dir", "Direitos e deveres individuais", 15, "ontem"), t("por", "Concordância verbal", 45), t("adm", "Organização administrativa", 60)]),
  dia("Sexta", "sex", "15/01", []),
  dia("Sábado", "sáb", "16/01", [t("por", "Concordância verbal", 15, "na quinta"), t("adm", "Organização administrativa", 15, "na quinta"), t("por", "Concordância verbal", 60, "cont"), t("leg", "Estatuto dos servidores", 60), t("adm", "Organização administrativa", 60, "cont"), t("mat", "Porcentagem", 30)]),
  dia("Domingo", "dom", "17/01", [t("leg", "Estatuto dos servidores", 15, "ontem"), t("mat", "Porcentagem", 15, "ontem"), t("dir", "Poderes da administração", 45), t("inf", "Planilhas", 45)]),
  dia("Segunda", "seg", "18/01", [t("dir", "Poderes da administração", 15, "ontem"), t("inf", "Planilhas", 15, "ontem"), t("dir", "Poderes da administração", 60, "cont")]),
];
/* A semana depois que a quinta ficou aberta. */
const REFEITA = [SEMANA[0], SEMANA[1], dia("Quinta", "qui", "14/01", []), SEMANA[3],
  dia("Sábado", "sáb", "16/01", [t("dir", "Direitos e deveres individuais", 15, "na quarta"), t("por", "Concordância verbal", 45), t("adm", "Organização administrativa", 60), t("leg", "Estatuto dos servidores", 60), t("por", "Concordância verbal", 60, "cont")]),
  dia("Domingo", "dom", "17/01", [t("leg", "Estatuto dos servidores", 15, "ontem"), t("por", "Concordância verbal", 15, "ontem"), t("adm", "Organização administrativa", 15, "ontem"), t("dir", "Poderes da administração", 45), t("mat", "Porcentagem", 30)]),
  dia("Segunda", "seg", "18/01", [t("dir", "Poderes da administração", 15, "ontem"), t("mat", "Porcentagem", 15, "ontem"), t("inf", "Planilhas", 60)])];
/* [matéria, assunto, detalhe, de, para, minutos] */
const MUDOU = [
  ["dir", "Direitos e deveres individuais", "revisão", "qui 14", "hoje", 15], ["por", "Concordância verbal", "", "qui 14", "hoje", 45], ["adm", "Organização administrativa", "", "qui 14", "hoje", 60],
  ["mat", "Porcentagem", "", "hoje", "dom 17", 30], ["inf", "Planilhas", "", "dom 17", "seg 18", 60],
];
const tempo = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`);
const TIPO = (x) => (x === "novo" ? "assunto novo" : x === "cont" ? "continuação" : `revisão do que você viu ${x}`);
const revisao = (x) => x.tipo !== "novo" && x.tipo !== "cont";

/* As 15 semanas. Ilustração com os totais do exemplo (169 h até a semana 13, depois revisão geral). Não é o motor do plano. */
const HORAS = { por: 40, mat: 7.5, inf: 13.5, dir: 38, adm: 57, leg: 13 };
const SEMANAS = (() => {
  const ids = Object.keys(MATS), dado = Object.fromEntries(ids.map((i) => [i, 0])), visto = Object.fromEntries(ids.map((i) => [i, 0])), out = [];
  const dt = (k) => { const d = new Date(2027, 0, 12 + k); return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`; };
  for (let w = 1; w <= 15; w++) {
    let min = {};
    if (w === 1) SEMANA.forEach((d) => d.tarefas.forEach((x) => { min[x.mat] = (min[x.mat] || 0) + x.min; }));
    else if (w === 14) min = { adm: 165, por: 225, dir: 165, inf: 105, leg: 120 };
    else if (w === 15) min = { adm: 150, por: 150, dir: 120, inf: 60, mat: 45, leg: 45 };
    else for (let r = 780; r > 0; r -= 60) {
      const m = ids.map((i) => [i, (HORAS[i] * 60 * w) / 13 - dado[i] - (min[i] || 0)]).sort((a, b) => b[1] - a[1])[0][0];
      min[m] = (min[m] || 0) + 60;
    }
    const novos = [];
    if (w < 14) for (const i of ids) { const ate = Math.min(MATS[i].topicos.length, w === 1 ? { por: 2, mat: 1, inf: 1, dir: 2, adm: 2, leg: 1 }[i] : Math.ceil((MATS[i].topicos.length * w) / 13)); if (min[i]) while (visto[i] < ate) novos.push([i, MATS[i].topicos[visto[i]++]]); }
    ids.forEach((i) => { dado[i] += min[i] || 0; });
    out.push({ w, de: dt((w - 1) * 7), ate: w === 15 ? "24/04" : dt(w * 7 - 1), min, total: ids.reduce((s, i) => s + (min[i] || 0), 0), geral: w > 13, novos });
  }
  return out;
})();
