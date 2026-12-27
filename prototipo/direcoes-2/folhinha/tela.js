"use strict";
/* Direção "Folhinha": o calendário de bloco da parede da cozinha. Cada dia é uma folha, e o bloco termina na prova. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
/* O sinal de cada matéria é um caractere da própria letra da folhinha. */
const SINAL = { por: ",", mat: "%", inf: "@", dir: "§", adm: "&amp;", leg: "¶" };
const SR = (i) => `<span class="so-leitor">${MATS[i].nome}: </span>`;
const sinal = (i) => `<i class="sinal s-${i}" aria-hidden="true">${SINAL[i]}</i>`;
const topo = (atual, fora) => `<a class="pular" href="#conteudo">Ir para o conteúdo</a><header class="topo"><a class="marca" href="index.html">edital-app</a>${
  fora ? `<a class="entrar" href="hoje.html">Já tenho conta</a>` : `<nav aria-label="Principal">${[["hoje", "Hoje"], ["plano", "Plano"]].map(([h, n]) => `<a href="${h}.html"${h === atual ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>`}</header>`;
const nota = (x) => `${x.min} min${revisao(x) ? ", revisão" : x.tipo === "cont" ? ", continua" : ""}`;
const folha = (d, hoje) => `<li class="folha ${hoje ? "hoje" : ""} ${d.curto === "dom" ? "domingo" : ""} ${d.tarefas.length ? "" : "folga"}"><h3><span>${d.nome}</span><b>${d.n}</b></h3><p class="soma">${hoje ? "hoje, " : ""}${d.total ? tempo(d.total) : "folga"}</p>
  ${d.tarefas.length ? `<ul>${d.tarefas.map((x) => `<li class="${revisao(x) ? "rev" : ""}">${sinal(x.mat)}<span>${SR(x.mat)}${x.assunto}<small>${nota(x)}</small></span></li>`).join("")}</ul>` : `<p class="nada">Dia sem estudo, do jeito que você pediu.</p>`}</li>`;
const semana = (s, h) => `<ol class="varal">${s.map((d, i) => folha(d, i === h)).join("")}</ol>`;
const legenda = `<ul class="legenda" aria-label="Sinal de cada matéria">${Object.entries(MATS).map(([i, M]) => `<li>${sinal(i)}${M.nome}</li>`).join("")}</ul>`;
const MES = ["Janeiro", "Fevereiro", "Março", "Abril"];
/* As folhas entre hoje e a prova, uma a uma. */
const lombo = () => Array.from({ length: 102 }, (_, i) => { const d = new Date(2027, 0, 13 + i); return `<i class="${d.getDay() === 0 ? "dom" : ""} ${i % 7 ? "" : "sem"}">${d.getDate()}</i>`; }).join("");
const parede = () => { let mes = -1; return `<ol class="corrido">${SEMANAS.map((s) => {
  const dias = Array.from({ length: 7 }, (_, k) => new Date(2027, 0, 12 + (s.w - 1) * 7 + k)).filter((d) => d <= new Date(2027, 3, 25));
  const novo = dias[0].getMonth() !== mes, titulo = novo ? MES[(mes = dias[0].getMonth())] : "";
  return `<li class="${s.geral ? "geral" : ""} ${s.w === 1 ? "atual" : ""}">${titulo ? `<h3 class="mes">${titulo}</h3>` : ""}<p class="so-leitor">Semana ${s.w}, ${s.de} a ${s.ate}</p>
    <div class="dias" aria-hidden="true">${dias.map((d) => `<b class="${d.getDay() === 5 ? "livre" : ""} ${d.getDay() === 0 ? "dom" : ""} ${d.getMonth() === 0 && d.getDate() === 12 ? "aqui" : ""} ${d.getMonth() === 3 && d.getDate() === 25 ? "fim" : ""}">${d.getDate()}</b>`).join("")}</div>
    <div class="novos"><p class="qual">Semana ${s.w}</p>${s.geral ? `<p class="tudo">Revisão geral, volta a tudo o que você já estudou.</p>` : s.novos.length ? `<ul>${s.novos.map(([i, a]) => `<li>${sinal(i)}${SR(i)}${a}</li>`).join("")}</ul>` : `<p class="tudo">Continua o que já começou.</p>`}</div></li>`; }).join("")}</ol>`; };
const destinos = [["hoje", "Sábado", "16"], ["dom 17", "Domingo", "17"], ["seg 18", "Segunda", "18"]];
const mudou = (quinta) => `<ol class="mudou ${quinta ? "quatro" : ""}">${quinta ? `<li class="folha folga"><h3><span>Quinta</span><b>14</b></h3><p class="nada">Ficou aberta. As tarefas dela já têm outro dia.</p></li>` : ""}${destinos.map(([k, nome, n]) => { const L = MUDOU.filter((x) => x[4] === k); return `<li class="folha ${k === "hoje" ? "hoje" : ""} ${n === "17" ? "domingo" : ""}"><h3><span>${nome}</span><b>${n}</b></h3><ul>${L.map(([i, a, det, de, , min]) => `<li>${sinal(i)}<span>${SR(i)}${a}<small>${tempo(min)}${det ? `, ${det}` : ""}. ${de === "hoje" ? "Era hoje" : `Era ${de}`}</small></span></li>`).join("")}</ul></li>`; }).join("")}</ol>`;

const TELAS = {
  index: () => `${topo("", true)}<main id="conteudo" class="inicio">
    <section class="abertura"><h1>Entre hoje e a prova cabe o edital inteiro</h1>
      <div class="chamada"><p>Envie o PDF, escolha o cargo e diga quanto tempo tem. O plano sai dia por dia, uma folha de cada vez.</p><a class="botao" href="conta.html">Enviar meu edital</a></div>
      <div class="bloco-longo" role="img" aria-label="Um calendário de bloco aberto, da folha de hoje, 12 de janeiro, até a folha da prova, 25 de abril.">
        <div class="folha solta" aria-hidden="true"><p class="topinho"><span>Terça</span><span>Janeiro</span></p><b class="num">12</b><ul>${SEMANA[0].tarefas.map((x) => `<li>${sinal(x.mat)}<span>${x.assunto}<small>${x.min} min</small></span></li>`).join("")}</ul></div>
        <div class="lombo" aria-hidden="true">${lombo()}</div>
        <div class="folha solta final" aria-hidden="true"><p class="topinho"><span>Domingo</span><span>Abril</span></p><b class="num">25</b><p class="dia-prova">Prova</p></div></div></section>
    <div class="barra" aria-hidden="true"></div>
    <section class="parte"><h2>Uma semana na parede</h2>${semana(SEMANA, 0)}${legenda}<p class="nota">Edital, órgão e datas deste exemplo são fictícios.</p></section>
    <section class="parte papel atraso"><div><h2>A quinta passou em branco? As folhas da frente se ajeitam.</h2><p>O que ficou aberto vai para outro dia. O que você já fez continua feito, e a folha da prova não sai do lugar.</p></div>${mudou()}</section>
    <section class="parte passos"><h2>Do PDF à primeira folha</h2><ol><li><b>Envie o edital</b>Vale o PDF inteiro, com todos os cargos.</li><li><b>Escolha o cargo e confira</b>Cada matéria, peso e data mostra a página de onde saiu. O que o edital não diz aparece como não encontrado.</li><li><b>Diga quanto tempo tem</b>Horas por dia da semana, com folga, e o que você já sabe.</li></ol><a class="botao" href="conta.html">Enviar meu edital</a></section></main>`,
  hoje: () => `${topo("hoje")}<main id="conteudo" class="agora"><div class="cena"><article class="folhona"><div class="data"><p>Terça</p><h1><span class="so-leitor">Terça, </span>12<span class="so-leitor"> de janeiro</span></h1><p>Janeiro <span>Prova em 25/04</span></p></div><div id="dia"></div></article>
    <section class="proximas"><h2>Próximas folhas</h2><ol>${SEMANA.slice(1).map((d) => `<li class="${d.curto === "dom" ? "domingo" : ""}"><p><b>${d.n}</b><span>${d.nome}<small>${d.total ? tempo(d.total) : "folga"}</small></span></p><p class="sinais">${[...new Set(d.tarefas.map((x) => x.mat))].map((i) => `${sinal(i)}<span class="so-leitor">${MATS[i].nome}. </span>`).join("")}</p></li>`).join("")}</ol><a href="plano.html">Ver o plano até a prova</a></section></div></main>`,
  plano: () => `${topo("plano")}<main id="conteudo" class="plano"><div class="cabeca"><h1>Semana 1 de 15</h1><p>12/01 a 18/01, 13h de estudo.</p></div><h2 class="so-leitor">Dias da semana</h2>${semana(SEMANA, 0)}${legenda}
    <section class="parte papel longo"><div class="cabeca"><h2>Até a prova</h2><p>Cada linha é uma semana, com os assuntos que começam nela. Sexta é a sua folga.</p></div>${parede()}</section></main>`,
  refeito: () => `${topo("hoje")}<main id="conteudo" class="refeito"><div class="diz"><div><p class="dia">Sábado, 16 de janeiro</p><h1>O plano foi refeito</h1></div><div><p class="lead">As tarefas de quinta, 2h, voltaram para o plano. A prova continua em 25/04. O que você já fez está salvo.</p><a class="botao" href="hoje.html">Ir para hoje</a></div></div>
    <section><h2 class="so-leitor">O que mudou de dia</h2>${mudou(true)}</section>
    <form id="marcar" class="papel"><fieldset><legend>Fez alguma na quinta e não marcou?</legend>${SEMANA[2].tarefas.map((x, i) => `<label><input type="checkbox" name="t${i}"> <span>${x.assunto}, ${x.min} min${revisao(x) ? ", revisão" : ""}</span></label>`).join("")}</fieldset><button class="botao vazado">Marcar as que fiz</button><p role="status"></p></form></main>`,
  conta: () => `${topo("", true)}<main id="conteudo" class="conta"><div class="capa" aria-hidden="true"><p class="ano"><span>20</span><span>27</span></p><p class="fileira">${Object.keys(MATS).map(sinal).join("")}</p></div>
    <form novalidate class="papel"><h1>Crie sua conta</h1><p>Com a conta, você sai e volta sem perder nada.</p>
      <label for="email">E-mail</label><input id="email" type="email" autocomplete="email" aria-describedby="e-email"><p class="falta" id="e-email"></p>
      <label for="senha">Senha</label><p class="dica" id="d-senha">Pelo menos 15 caracteres. Uma frase só sua, com espaços, é fácil de lembrar.</p>
      <div class="senha"><input id="senha" type="password" autocomplete="new-password" aria-describedby="d-senha e-senha"><button type="button" id="ver" aria-pressed="false">Mostrar</button></div><p class="falta" id="e-senha"></p>
      <button class="botao">Criar conta</button><p>Já tem conta? <a href="hoje.html">Entrar</a></p></form></main>`,
};
const qual = document.body.dataset.tela;
document.body.insertAdjacentHTML("beforeend", TELAS[qual]());

if (qual === "hoje") {
  const T = SEMANA[0].tarefas, feitas = new Set(); let frente = 0;
  const desenha = (foco) => {
    const acabou = feitas.size === T.length, x = T[frente];
    $("#dia").innerHTML = (acabou ? `<div class="tarefa"><h2 tabindex="-1">Por hoje é só</h2><p class="ficha">Amanhã: 1h30, começando por uma revisão curta.</p></div>`
      : `<div class="tarefa"><p class="sobre">${sinal(x.mat)} <span>Estude agora<br>${MATS[x.mat].nome}</span></p><h2>${x.assunto}</h2><p class="ficha"><b>${x.min} min</b> ${TIPO(x.tipo)}</p><button class="botao" data-feita>Marcar como feita</button></div>`)
      + `<ul class="resto">${T.map((y, i) => i === frente && !acabou ? "" : `<li class="${feitas.has(i) ? "feita" : ""}">${sinal(y.mat)}<span><b>${y.assunto}</b><small>${y.min} min, ${MATS[y.mat].nome}</small></span>${feitas.has(i) ? `<em>feita</em><button data-volta="${i}" aria-label="Desfazer ${y.assunto}">Desfazer</button>` : `<button data-frente="${i}" aria-label="Fazer agora ${y.assunto}">Fazer agora</button>`}</li>`).join("")}</ul>`;
    if (foco) ($("[data-feita]") || $(".tarefa h2")).focus();
  };
  $("#dia").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if ("feita" in d) { feitas.add(frente); frente = [0, 1, 2].find((i) => !feitas.has(i)) ?? frente; }
    if (d.volta) { frente = +d.volta; feitas.delete(frente); }
    if (d.frente) frente = +d.frente;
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
