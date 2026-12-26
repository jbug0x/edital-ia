/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tempo = (min) => {
  const h = Math.floor(min / 60), m = min % 60;
  return !h ? `${m} min` : `${h}h${m ? String(m).padStart(2, "0") : ""}`;
};
const minuscula = (s) => s[0].toLowerCase() + s.slice(1);
const SETA = '<svg class="seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
/* O símbolo usa as duas tintas da paleta: feito agora, próximo depois. */
const SIMBOLO = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 22 22 10" stroke="var(--tinta)" stroke-width="3"/><circle cx="22.5" cy="9.5" r="6" fill="var(--background)" stroke="var(--tinta)" stroke-width="3"/><circle cx="9.5" cy="22.5" r="7.5" fill="var(--primary)"/></svg>';
const so = (txt) => `<span class="so-leitor">${txt}</span>`;
const ir = (rota, txt, cls = "botao") => `<a class="${cls}" href="#/${rota}">${txt}</a>`;
const acao = (nome, txt, cls = "botao", extra = "") => `<button type="button" class="${cls}" data-acao="${nome}" ${extra}>${txt}</button>`;
const h1 = (txt) => `<h1 id="titulo" tabindex="-1">${txt}</h1>`;
const passo = (n, txt) => ({ nota: `Passo ${n} de 4<br>${txt}` });

/* Os sinais da marca. Cada um tem um trabalho só. */
const bolha = (txt = "", cls = "") => `<span class="bolha ${cls}" aria-hidden="true"><span>${txt}</span></span>`; // resposta da pessoa
const ehRevisao = (x) => !["novo", "cont"].includes(x.tipo);
const capsula = (min, cls = "", dito = "") => `<span class="capsula ${cls}">${min}${so(` minutos${dito}`)}</span>`; // tempo
const capsulaMin = (min, cls = "") => `<span class="capsula solta ${cls}">${tempo(min)}</span>`;
const MARCA = '<i class="marca-aqui" aria-hidden="true"></i>'; // você está aqui

/* Estado em memória: recarregar a página volta ao começo do exemplo. */
const S = {
  tema: "sistema",
  paleta: "azul",
  cargo: null,
  horas: [90, 120, 90, 120, 0, 240, 120],
  dominio: {}, // começa vazio, para não presumir
  conf: null,
  hoje: null,
  prontas: [], // tarefas feitas na semana 1: Hoje e o mapa mostram a mesma coisa
  dia: 0,
  ret: null,
  assinante: false,
  pag: { plano: null, meio: null },
};

/* ---------- Página do edital (no app, uma imagem JPEG; aqui, desenhada) ---------- */
const paginaDe = (chave) => (chave === "data" ? 7 : materia(chave)?.questoes === null ? 41 : 12);
function folha(chave, inteira) {
  if (chave === "data") return `<div class="folha"><p class="tit">5. DAS PROVAS</p>${inteira ? "<p>5.1. As provas objetivas terão duração de quatro horas e serão aplicadas nos locais informados no cartão de convocação.</p>" : ""}<p>5.2. <span class="m">A prova objetiva será aplicada em 25 de abril de 2027, no turno da tarde.</span></p><p>5.3. O candidato deverá chegar com antecedência, com documento de identidade original.</p>${inteira ? "<p>5.4. Não será permitido o uso de aparelhos eletrônicos.</p>" : ""}</div>`;
  const semNumeros = materia(chave).questoes === null;
  const todas = semNumeros ? MATS14 : MATERIAS, i = todas.findIndex((m) => m.id === chave), de = Math.min(Math.max(0, i - 1), todas.length - 3);
  const vistas = inteira ? todas : todas.slice(de, de + 3);
  return `<div class="folha"><p class="tit">ANEXO II. PROVA OBJETIVA</p><table><tr><th>Disciplina</th>${semNumeros ? "" : "<th>Questões</th><th>Peso</th>"}</tr>${vistas.map((m) => `<tr class="${m.id === chave ? "m" : ""}"><td>${m.nome}</td>${semNumeros ? "" : `<td>${m.questoes}</td><td>${m.peso ?? ""}</td>`}</tr>`).join("")}</table>${inteira ? "<p>A nota final será a soma dos pontos obtidos em cada disciplina.</p>" : ""}</div>`;
}
const recorte = (chave) => `<figure class="papel"><figcaption>Página ${paginaDe(chave)} do edital</figcaption><div role="img" aria-label="Trecho marcado: ${esc(trechoDe(chave))}">${folha(chave)}</div></figure>`;
const trechoDe = (chave) => {
  if (chave === "data") return "A prova objetiva será aplicada em 25 de abril de 2027, no turno da tarde.";
  const m = materia(chave);
  return m.questoes === null ? m.nome : `${m.nome} ${m.questoes}${m.peso ? ` ${m.peso}` : ", peso em branco"}`;
};
