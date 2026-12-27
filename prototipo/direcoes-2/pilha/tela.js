"use strict";
/* Direção "Pilha": cada tarefa é um livro deitado, visto pela lombada. A espessura é o tempo. O dia é uma pilha, e a estante termina na prova. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const topo = (atual, fora) => `<a class="pular" href="#conteudo">Ir para o conteúdo</a><header class="topo"><a class="marca" href="index.html">edital-app</a>${
  fora ? `<a class="entrar" href="hoje.html">Já tenho conta</a>` : `<nav aria-label="Principal">${[["hoje", "Hoje"], ["plano", "Plano"]].map(([h, n]) => `<a href="${h}.html"${h === atual ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>`}</header>`;
const nota = (x) => `${x.min} min${revisao(x) ? ", revisão" : x.tipo === "cont" ? ", parte 2" : ""}`;
/* desencontro das pontas, fixo por posição, para a pilha não parecer uma tabela */
const JOGO = [[0, 5], [4, 0], [1, 7], [6, 2], [0, 3], [3, 6]];
const livro = (x, i, extra = "") => `<li class="livro ${x.mat} ${revisao(x) ? "fino" : ""}" style="--min:${x.min};--e:${JOGO[i % 6][0]}%;--d:${JOGO[i % 6][1]}%"><span class="titulo">${x.assunto}</span><small>${nota(x)}</small>${extra}</li>`;

const GATO = `<svg class="gato" viewBox="0 0 220 120" role="img" aria-label="Um gato dormindo no lugar vazio"><path class="g1" d="M20 118c-14-34 6-74 58-80 30-4 52 0 74 8l6-20 16 13 17-9 3 22c14 11 18 27 12 41-5 13-16 20-30 23z"/><path class="g2" d="M150 84c5 5 11 5 15 1M177 82c4 4 9 4 13 0M170 92l4 4 4-4M24 112c26 8 62 8 98 2 14-2 14-15 1-15-28 1-54 0-70-8"/><path class="g2" d="M72 40c4 9 4 17 0 25M92 37c4 9 4 18 0 27M112 39c3 8 3 16 0 24"/></svg>`;
const prateleira = (sem, hoje, fitas = {}) => `<ol class="prateleira">${sem.map((d, i) => `<li class="${i === hoje ? "hoje" : ""}"><div class="pilha">${d.tarefas.length ? `<ul>${d.tarefas.map((x, k) => { const f = fitas[`${i}-${k}`]; return livro(x, k + i, f ? `<span class="fita">era ${f}</span>` : ""); }).join("")}</ul>` : i === 3 ? GATO : `<p class="livre">Quinta ficou livre</p>`}</div>
  <h3>${d.curto} <b>${d.n}</b> <span>${i === hoje ? "hoje" : d.total ? tempo(d.total) : i === 3 ? "folga" : "livre"}</span></h3></li>`).join("")}</ol>`;
const ALT = [88, 100, 80, 94, 84, 97];
const estante = () => `<ol class="estante">${SEMANAS.map((s) => `<li class="${s.w === 1 ? "hoje" : ""}"><ul>${Object.keys(MATS).filter((i) => s.min[i]).map((i, k) => { const n = s.novos.filter((x) => x[0] === i).map((x) => x[1]); return `<li class="de-pe ${i} ${s.geral ? "fino" : ""} ${s.min[i] < 100 ? "estreito" : ""}" style="flex-grow:${s.min[i]};--alt:${ALT[(k * 2 + s.w) % 6]}%"><span>${s.geral || !n.length || s.min[i] < 100 ? MATS[i].breve : n[0]}</span><span class="so-leitor">, ${tempo(s.min[i])}</span></li>`; }).join("")}</ul>
  <h3><b>Semana ${s.w}</b> <span>${s.de} a ${s.ate}${s.geral ? ", revisão geral" : ""}</span></h3><p class="novos">${s.geral ? "Volta a tudo o que você já estudou" : s.w === 1 ? "Os assuntos estão nas pilhas da semana" : s.novos.length ? s.novos.map((x) => x[1]).join(", ") : "Continuação e revisões"}</p></li>`).join("")}<li class="fim-prova"><p><span>Prova</span><b>25/04</b></p></li></ol>`;
const mudancas = (linhas) => `<ul class="mudancas">${linhas.map(([id, a, det, de, para, min], i) => `<li class="livro ${id} ${det ? "fino" : ""}" style="--min:${min};--e:${JOGO[i][0]}%;--d:${JOGO[i][1]}%"><span class="titulo" data-cabe>${a}</span><small>${tempo(min)}${det ? `, ${det}` : ""}</small><span class="fita"><s>${de}</s> <b>${para}</b></span></li>`).join("")}</ul>`;

const TELAS = {
  index: () => `<div class="parede">${topo("", true)}<main id="conteudo" class="inicio">
    <section class="abertura"><h1><span class="linha" data-cabe>O edital inteiro,</span> <span class="linha" data-cabe>em pilhas do tamanho do seu dia</span></h1>
      <div class="chamada"><p>Envie o PDF, escolha o cargo e diga quanto tempo tem. Cada livro é um assunto, e a espessura é o tempo dele.</p><a class="botao" href="conta.html">Enviar meu edital</a></div>
      <h2 class="so-leitor">Uma semana de exemplo</h2>${prateleira(SEMANA, 0)}</section>
    <p class="nota">Edital, órgão e datas deste exemplo são fictícios.</p>
    <section class="bloco"><h2>Quinze semanas, e a estante acaba no dia da prova</h2>${estante()}</section>
    <section class="bloco rosa"><div><h2>Não estudou na quinta? Os livros mudam de pilha.</h2><p>O que ficou aberto vai para outro dia. O que você já fez continua feito, e a data da prova não sai do lugar.</p></div>${mudancas(MUDOU.slice(1, 4))}</section>
    <section class="bloco passos"><h2>Do PDF à primeira pilha</h2><ol><li><b>Envie o edital</b> Vale o PDF inteiro, com todos os cargos.</li><li><b>Escolha o cargo e confira</b> Cada matéria, peso e data mostra a página de onde saiu. O que o edital não diz aparece como não encontrado.</li><li><b>Diga quanto tempo tem</b> Horas por dia da semana, com folga, e o que você já sabe.</li></ol><a class="botao" href="conta.html">Enviar meu edital</a></section></main></div>`,
  hoje: () => `<div class="parede">${topo("hoje")}<main id="conteudo" class="agora"><h1 class="dia">Terça, 12 de janeiro</h1>
    <section class="mesa"><ul id="pilha"></ul><div class="canto"><div id="lidos"></div><p class="aparador"><span>Prova em</span><b>25/04</b></p></div></section>
    <p class="estado" role="status"></p>
    <section class="bloco"><h2>Sua semana</h2>${prateleira(SEMANA, 0)}<a class="elo" href="plano.html">Ver o plano até a prova</a></section></main></div>`,
  plano: () => `<div class="parede">${topo("plano")}<main id="conteudo" class="plano"><div class="cabeca"><h1>Semana 1 de 15</h1><p>12/01 a 18/01, 13h de estudo.<br>Livro grosso é estudo. Livreto claro é revisão.</p></div><h2 class="so-leitor">Dias da semana</h2>${prateleira(SEMANA, 0)}
    <section class="bloco"><h2>Até a prova</h2><p class="intro">Aqui os livros estão em pé, e a largura é o tempo de cada matéria na semana.</p>${estante()}</section></main></div>`,
  refeito: () => `<div class="parede">${topo("hoje")}<main id="conteudo" class="refeito"><p class="dia">Sábado, 16 de janeiro</p>
    <div class="cabeca"><h1>O plano foi refeito</h1><div><p>As tarefas de quinta, 2h, voltaram para o plano. A prova continua em 25/04. O que você já fez está salvo.</p><a class="botao" href="hoje.html">Ir para hoje</a></div></div>
    <h2 class="so-leitor">A semana refeita</h2>${prateleira(REFEITA, 4, { "4-0": "qui 14", "4-1": "qui 14", "4-2": "qui 14", "5-4": "sáb 16", "6-2": "dom 17" })}
    <section class="bloco dois"><div><h2>O que mudou de dia</h2>${mudancas(MUDOU)}</div>
    <form id="marcar"><fieldset><legend><h2>Fez alguma e não marcou?</h2></legend>${SEMANA[2].tarefas.map((x, i) => `<label><input type="checkbox" name="t${i}"> <span>${x.assunto}, ${x.min} min${revisao(x) ? ", revisão" : ""}</span></label>`).join("")}</fieldset><button class="botao vazado">Marcar as que fiz</button><p role="status"></p></form></section></main></div>`,
  conta: () => `<div class="parede cheia">${topo("", true)}<main id="conteudo" class="conta"><div class="aberto"><div class="guarda" aria-hidden="true">${Array.from({ length: 5 }, (_, c) => `<div>${Array.from({ length: [15, 24, 10, 19, 13][c] }, (_, i) => `<i class="${Object.keys(MATS)[(i * 5 + c * 2 + Math.floor(i / 4)) % 6]}" style="--g:${1 + ((i * 7 + c * 3 + (i * c) % 5) % 5)};--e:${(i * 5 + c * 3) % 9}%;--d:${(i * 4 + c) % 8}%"></i>`).join("")}</div>`).join("")}</div>
    <form novalidate><h1>Crie sua conta</h1><p>Com a conta, você sai e volta sem perder nada.</p>
      <label for="email">E-mail</label><input id="email" type="email" autocomplete="email" aria-describedby="e-email"><p class="falta" id="e-email"></p>
      <label for="senha">Senha</label><p class="dica" id="d-senha">Pelo menos 15 caracteres. Uma frase só sua, com espaços, é fácil de lembrar.</p>
      <div class="senha"><input id="senha" type="password" autocomplete="new-password" aria-describedby="d-senha e-senha"><button type="button" id="ver" aria-pressed="false">Mostrar</button></div><p class="falta" id="e-senha"></p>
      <button class="botao">Criar conta</button><p>Já tem conta? <a href="hoje.html">Entrar</a></p></form></div></main></div>`,
};
const qual = document.body.dataset.tela;
document.body.insertAdjacentHTML("beforeend", TELAS[qual]());

/* A letra estica ou aperta até o título ocupar a lombada inteira. */
function cabe(raiz = document) {
  for (const el of $$("[data-cabe]", raiz)) {
    el.style.fontSize = ""; el.style.fontStretch = "54%";
    const largo = () => el.scrollWidth > el.clientWidth + 1; let fs = parseFloat(getComputedStyle(el).fontSize);
    while (largo() && fs > 14) { fs *= 0.95; el.style.fontSize = fs + "px"; }
    let a = 54, b = 150; for (let i = 0; i < 7; i++) { const c = (a + b) / 2; el.style.fontStretch = c + "%"; if (largo()) b = c; else a = c; }
    el.style.fontStretch = a + "%";
  }
}

if (qual === "hoje") {
  const T = SEMANA[0].tarefas, feitas = []; let ordem = [0, 1, 2];
  const desenha = (foco) => {
    $("#pilha").innerHTML = ordem.map((n, i) => { const x = T[n]; return i ? `<li class="livro ${x.mat}" style="--min:${x.min};--e:${JOGO[n][0]}%;--d:${JOGO[n + 2][1]}%"><h2 class="titulo">${x.assunto}</h2><small>${x.min} min, ${MATS[x.mat].nome}</small><button data-frente="${n}">Fazer agora</button></li>`
      : `<li class="livro agora-livro ${x.mat}" style="--min:${x.min}"><p class="sobre">Estude agora</p><h2 class="titulo" data-cabe>${x.assunto}</h2><p class="ficha"><b>${x.min} min</b> <span>${MATS[x.mat].nome}, ${TIPO(x.tipo)}</span></p><button class="botao" data-feita="${n}">Marcar como feita</button></li>`; }).join("")
      || `<li class="acabou"><h2 tabindex="-1">Por hoje é só</h2><p>Amanhã: 1h30, começando por uma revisão curta.</p></li>`;
    $("#lidos").innerHTML = feitas.map((n) => `<button class="em-pe ${T[n].mat}" data-volta="${n}" style="--min:${T[n].min}"><span>${T[n].assunto}</span><span class="so-leitor">, feita. Desfazer</span></button>`).join("");
    $(".estado").textContent = feitas.length ? `${feitas.length === 1 ? "Uma feita" : feitas.length + " feitas"}, na ponta da estante. Toque no livro para desfazer.` : "";
    cabe($("#pilha")); if (foco) ($("[data-feita]") || $(".acabou h2")).focus();
  };
  $(".mesa").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.feita) { feitas.push(+d.feita); ordem = ordem.filter((n) => n !== +d.feita); }
    if (d.volta) { feitas.splice(feitas.indexOf(+d.volta), 1); ordem = [+d.volta, ...ordem]; }
    if (d.frente) ordem = [+d.frente, ...ordem.filter((n) => n !== +d.frente)];
    desenha(true);
  });
  desenha();
}
if (qual === "refeito") $("#marcar").addEventListener("submit", (e) => { e.preventDefault(); const n = $$("#marcar :checked").length; $("#marcar [role=status]").textContent = n ? `${n === 1 ? "Uma tarefa marcada" : n + " tarefas marcadas"}. O plano ganhou esse tempo de volta.` : "Escolha pelo menos uma tarefa."; });
if (qual === "conta") {
  const s = $("#senha"), v = $("#ver");
  v.addEventListener("click", () => { const ver = s.type === "password"; s.type = ver ? "text" : "password"; v.textContent = ver ? "Esconder" : "Mostrar"; v.setAttribute("aria-pressed", ver); });
  $("form").addEventListener("submit", (e) => {
    e.preventDefault(); const em = $("#email"), a = em.value.includes("@") ? "" : "Escreva o e-mail completo, como nome@exemplo.com.", b = s.value.length >= 15 ? "" : "A senha precisa de pelo menos 15 caracteres.";
    $("#e-email").textContent = a; $("#e-senha").textContent = b; em.setAttribute("aria-invalid", !!a); s.setAttribute("aria-invalid", !!b);
    if (a) em.focus(); else if (b) s.focus(); else location.href = "hoje.html";
  });
}
document.fonts.ready.then(() => cabe()); addEventListener("resize", () => cabe());
