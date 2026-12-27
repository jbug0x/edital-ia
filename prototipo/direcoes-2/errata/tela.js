"use strict";
/* Direção "Errata": o edital é o material gráfico. Texto miúdo é o edital (fictício); o que está marcado é o plano. */
const $ = (s, r = document) => r.querySelector(s);
const m = (id, txt, c = "") => `<mark class="${id} ${c}">${txt}</mark>`;

/* Texto de edital inventado, no jeito burocrático que todo edital tem. */
const CLAUSULAS = ["As inscrições serão recebidas somente pela internet, no período informado neste edital, observado o horário local.", "O candidato é responsável pela veracidade das informações prestadas no ato da inscrição.", "A inscrição implica a aceitação das normas aqui publicadas e das que vierem a ser divulgadas.", "Não será aceita inscrição condicional, por correspondência ou fora do prazo.", "O cartão de confirmação trará o local, a sala e o horário de realização da prova.", "A prova objetiva terá sessenta questões de múltipla escolha, com cinco alternativas cada uma.", "Será considerado aprovado o candidato que obtiver, no mínimo, cinquenta por cento dos pontos.", "O candidato deverá comparecer com uma hora de antecedência, munido de caneta de tubo transparente.", "Não haverá segunda chamada, seja qual for o motivo alegado para a ausência.", "O resultado será publicado na página do concurso, em ordem de classificação.", "Em caso de empate, terá preferência o candidato de idade mais elevada.", "Caberá recurso no prazo de dois dias úteis, contados da publicação do resultado preliminar.", "O prazo de validade do concurso é de dois anos, prorrogável uma única vez por igual período.", "Os casos omissos serão resolvidos pela comissão organizadora.", "A lotação obedecerá à ordem de classificação e à necessidade do serviço.", "É vedado o uso de aparelho eletrônico durante a realização da prova.", "O caderno de questões poderá ser levado nos últimos trinta minutos do tempo previsto.", "A convocação será feita por publicação oficial, cabendo ao candidato o seu acompanhamento."];
const miudo = (n, de = 0) => Array.from({ length: n }, (_, i) => `<b>${Math.floor((de + i) / 9) + 3}.${((de + i) % 9) + 1}</b> ${CLAUSULAS[(de + i) % CLAUSULAS.length]}`).join(" ");

/* O programa da matéria como está no edital, com um assunto marcado. */
const programa = (id, alvo, tag) => {
  const M = MATS[id];
  return `<div class="programa ${tag ? "grande" : ""}">
    <p class="antes"><b>${M.nome.toUpperCase()}</b>${M.topicos.slice(0, M.topicos.indexOf(alvo)).map((x, i) => ` ${i + 1} ${x}.`).join("")}</p>
    <${tag || "h3"} class="alvo">${m(id, alvo)}</${tag || "h3"}>
    <p class="depois">${M.topicos.slice(M.topicos.indexOf(alvo) + 1).map((x, i) => `${M.topicos.indexOf(alvo) + i + 2} ${x}.`).join(" ")}</p></div>`;
};
const topo = (atual, fora) => `<a class="pular" href="#conteudo">Ir para o conteúdo</a><header class="topo"><a class="marca" href="index.html">edital-app</a>${
  fora ? `<a class="entrar" href="hoje.html">Já tenho conta</a>` : `<nav aria-label="Principal">${[["hoje", "Hoje"], ["plano", "Plano"]].map(([h, n]) => `<a href="${h}.html"${h === atual ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>`}</header>`;

const linhaDia = (x) => `<li class="${revisao(x) ? "rev" : ""}" style="--min:${x.min}"><span class="tira ${x.mat}"><strong>${x.assunto}</strong></span><small>${MATS[x.mat].breve}, ${x.min} min${revisao(x) ? ", revisão" : x.tipo === "cont" ? ", continua" : ""}</small></li>`;
const colunas = (sem, hoje) => `<ol class="colunas">${sem.map((d, i) => `<li class="${i === hoje ? "hoje" : ""} ${d.tarefas.length ? "" : "vazia"}">
  <h3><span>${d.curto}</span> <b>${d.n}</b>${i === hoje ? "<em>hoje</em>" : ""}</h3><p class="soma">${d.total ? tempo(d.total) : "folga"}</p>
  ${d.tarefas.length ? `<ul>${d.tarefas.map(linhaDia).join("")}</ul>` : `<p class="nada" aria-hidden="true">${miudo(5, 4)}</p>`}</li>`).join("")}</ol>`;
const legenda = `<ul class="legenda" aria-label="Cor de cada matéria">${Object.entries(MATS).map(([i, M]) => `<li>${m(i, M.nome)}</li>`).join("")}</ul>`;
const errata = (linhas) => `<table class="errata"><thead><tr><th scope="col">Assunto</th><th scope="col">Onde se lê</th><th scope="col">Leia-se</th></tr></thead><tbody>${linhas.map(([id, a, det, de, para, min]) => `<tr>
  <th scope="row">${a}<small>${MATS[id].nome}, ${tempo(min)}${det ? `, ${det}` : ""}</small></th><td class="era"><s>${de}</s></td><td class="fica">${m(id, para)}</td></tr>`).join("")}</tbody></table>`;

const TELAS = {
  index: () => `${topo("", true)}<main id="conteudo" class="inicio">
    <section class="abertura">
      <div class="miudo tira-alta" aria-hidden="true"><p>${miudo(46)}</p></div>
      <h1><span>O edital tem 118 páginas.</span> <span>Hoje você estuda</span> <span class="ampliada">${m("adm", "esta linha.")}</span></h1>
      <div class="chamada"><p>Envie o PDF, escolha o cargo e diga quanto tempo tem. O plano sai pronto, dia por dia, até a prova.</p>
        <a class="botao" href="conta.html">Enviar meu edital</a></div>
      <div class="lado">
        <div class="miudo com-linha" aria-hidden="true"><p><b>ADMINISTRAÇÃO PÚBLICA</b> 1 ${m("adm", "Princípios da administração pública")}. ${MATS.adm.topicos.slice(1).map((x, i) => `${i + 2} ${x}.`).join(" ")} <b>LEGISLAÇÃO MUNICIPAL</b> ${MATS.leg.topicos.map((x, i) => `${i + 1} ${x}.`).join(" ")} ${miudo(54, 9)}</p></div>
      </div>
    </section>
    <section class="faixa"><h2>Amanhã, outra. E assim até o dia 25 de abril.</h2>
      <p class="intro">Cada matéria tem uma cor. A altura da marca é o tempo de estudo, e revisão vem só sublinhada.</p>
      ${colunas(SEMANA, 0)}${legenda}<p class="nota">Edital, órgão e datas deste exemplo são fictícios.</p></section>
    <section class="faixa corrige"><h2>Não deu para estudar na quinta? O plano publica a errata.</h2>
      ${errata(MUDOU.slice(1, 4))}
      <p class="intro">O que ficou aberto vai para outro dia. O que você já fez continua feito, e a data da prova não sai do lugar.</p></section>
    <section class="faixa passos"><h2>Do PDF ao primeiro dia</h2>
      <ol><li><b>Envie o edital.</b> Vale o PDF inteiro, com todos os cargos.</li><li><b>Escolha o seu cargo e confira.</b> Cada matéria, peso e data mostra a página de onde saiu. O que o edital não diz aparece como não encontrado.</li><li><b>Diga quanto tempo tem.</b> Horas por dia da semana, com folga, e o que você já sabe.</li></ol>
      <a class="botao" href="conta.html">Enviar meu edital</a></section></main>`,

  hoje: () => `${topo("hoje")}<main id="conteudo" class="agora">
    <div class="cabeca"><p class="dia">Terça, 12 de janeiro</p><p>Prova em 25/04</p></div>
    <div class="folha"><div id="lista"></div>
    <aside><h2>Sua semana</h2><ol class="semaninha">${SEMANA.map((d, i) => `<li${i ? "" : ' class="hoje"'}><p><b>${d.curto} ${d.n}</b> <span>${i ? (d.total ? tempo(d.total) : "folga") : "hoje, 2h"}</span></p>${d.tarefas.length ? `<ul>${d.tarefas.map((x) => `<li class="${revisao(x) ? "rev" : ""}"><span class="tira ${x.mat}">${x.assunto}</span></li>`).join("")}</ul>` : ""}</li>`).join("")}</ol><a href="plano.html">Ver o plano até a prova</a></aside></div></main>`,

  plano: () => `${topo("plano")}<main id="conteudo" class="plano">
    <section><div class="cabeca"><h1>Semana 1 de 15</h1><p>12/01 a 18/01, 13h de estudo. Prova em 25/04.</p></div><h2 class="so-leitor">Dias da semana</h2>${colunas(SEMANA, 0)}${legenda}</section>
    <section class="faixa"><h2>Até a prova</h2><p class="intro">Cada linha é uma semana. O tamanho da marca é a parte do tempo que a matéria ocupa, e dentro dela está o assunto novo, em negrito.</p>
    <ol class="semanas">${SEMANAS.map((s) => `<li class="${s.w === 1 ? "hoje" : ""} ${s.geral ? "geral" : ""}"><p class="qual"><b>Semana ${s.w}</b> <span>${s.de} a ${s.ate}, ${s.geral ? "revisão geral" : tempo(s.total)}</span></p>
      <ul>${Object.keys(MATS).filter((i) => s.min[i]).map((i) => { const n = s.novos.filter((x) => x[0] === i).map((x) => x[1]); return `<li class="tira ${i} ${n.length ? "" : "segue"}" style="flex-grow:${s.min[i]}"><span>${n.length ? `<i>${MATS[i].s}</i> ${n.join(". ")}` : MATS[i].breve}</span><span class="so-leitor">: ${MATS[i].nome}, ${tempo(s.min[i])}${s.geral ? " de revisão geral" : ""}</span></li>`; }).join("")}</ul></li>`).join("")}</ol>
    <p class="prova"><span>25 de abril</span> <b>Prova</b></p></section></main>`,

  refeito: () => `${topo("hoje")}<main id="conteudo" class="refeito">
    <div class="cabeca"><p class="dia">Sábado, 16 de janeiro</p><p>Prova em 25/04</p></div>
    <div class="diz"><h1>O plano foi refeito</h1><div><p>As tarefas de quinta, 2h, voltaram para o plano. A prova continua em 25/04. O que você já fez está salvo.</p><a class="botao" href="hoje.html">Ir para hoje</a></div></div>
    ${errata(MUDOU)}
    <details><summary>Fez alguma e não marcou?</summary><form id="marcar"><fieldset><legend>Quinta, 14 de janeiro</legend>${SEMANA[2].tarefas.map((x, i) => `<label><input type="checkbox" name="t${i}"> <span>${x.assunto}, ${x.min} min${revisao(x) ? ", revisão" : ""}</span></label>`).join("")}</fieldset><button class="botao vazado">Marcar as que fiz</button><p role="status"></p></form></details></main>`,

  conta: () => `${topo("", true)}<main id="conteudo" class="conta">
    <div class="miudo parede" aria-hidden="true"><p>${miudo(26)}</p><p class="lupa">Com a conta, ${m("adm", "você sai e volta sem perder nada.")}</p><p>${miudo(40, 26)}</p></div>
    <form novalidate><h1>Crie sua conta</h1><p class="intro">Ela guarda o edital, as respostas e o que você já estudou.</p>
      <label for="email">E-mail</label><input id="email" type="email" autocomplete="email" aria-describedby="e-email"><p class="falta" id="e-email"></p>
      <label for="senha">Senha</label><p class="dica" id="d-senha">Pelo menos 15 caracteres. Uma frase só sua, com espaços, é fácil de lembrar.</p>
      <div class="senha"><input id="senha" type="password" autocomplete="new-password" aria-describedby="d-senha e-senha"><button type="button" id="ver" aria-pressed="false">Mostrar</button></div><p class="falta" id="e-senha"></p>
      <button class="botao">Criar conta</button><p>Já tem conta? <a href="hoje.html">Entrar</a></p></form></main>`,
};

const qual = document.body.dataset.tela;
document.body.insertAdjacentHTML("beforeend", TELAS[qual]());

if (qual === "hoje") {
  const feitas = new Set(); let frente = 0;
  const desenha = (foco) => {
    const T = SEMANA[0].tarefas, x = T[frente], abertas = T.map((_, i) => i).filter((i) => !feitas.has(i)), acabou = !abertas.length;
    $("#lista").innerHTML = (acabou ? `<section class="fim"><h1 tabindex="-1">Por hoje é só</h1><p>Amanhã: 1h30, começando por uma revisão curta.</p></section>` : `<section class="tarefa"><h1 class="so-leitor">Hoje</h1>
      ${programa(x.mat, x.assunto, "h2")}
      <div class="acao"><p><b>${x.min} min</b><span>${TIPO(x.tipo)[0].toUpperCase() + TIPO(x.tipo).slice(1)}. No edital, página ${MATS[x.mat].pag}.</span></p><button class="botao" data-feita="${frente}">Marcar como feita</button></div></section>`)
    + (T.length > 1 ? `<section class="resto"><h2>${acabou ? "Feito hoje" : "Depois"}</h2><ul>${T.map((y, i) => i === frente && !acabou ? "" : `<li class="${feitas.has(i) ? "feita" : ""}"><span class="min">${y.min} min</span><span class="nome">${feitas.has(i) ? `<s>${y.assunto}</s>` : m(y.mat, y.assunto)}<small>${MATS[y.mat].nome}${feitas.has(i) ? ", feita" : ""}</small></span>${feitas.has(i) ? `<button data-volta="${i}">Desfazer</button>` : `<button data-frente="${i}">Fazer agora</button>`}</li>`).join("")}</ul></section>` : "");
    if (foco) { const f = $(foco) || $("#lista h1"); f.focus(); }
  };
  desenha();
  $("#lista").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.feita) { feitas.add(frente); frente = [0, 1, 2].find((i) => !feitas.has(i)) ?? frente; }
    if (b.dataset.volta) { frente = +b.dataset.volta; feitas.delete(frente); }
    if (b.dataset.frente) frente = +b.dataset.frente;
    desenha("[data-feita]");
  });
}
if (qual === "refeito") $("#marcar").addEventListener("submit", (e) => { e.preventDefault(); const n = document.querySelectorAll("#marcar :checked").length; $("#marcar [role=status]").textContent = n ? `${n === 1 ? "Uma tarefa marcada" : n + " tarefas marcadas"}. O plano ganhou esse tempo de volta.` : "Escolha pelo menos uma tarefa."; });
if (qual === "conta") {
  const s = $("#senha"), v = $("#ver");
  v.addEventListener("click", () => { const ver = s.type === "password"; s.type = ver ? "text" : "password"; v.textContent = ver ? "Esconder" : "Mostrar"; v.setAttribute("aria-pressed", ver); });
  $("form").addEventListener("submit", (e) => {
    e.preventDefault(); const em = $("#email"), a = em.value.includes("@") ? "" : "Escreva o e-mail completo, como nome@exemplo.com.", b = s.value.length >= 15 ? "" : "A senha precisa de pelo menos 15 caracteres.";
    $("#e-email").textContent = a; $("#e-senha").textContent = b; em.setAttribute("aria-invalid", !!a); s.setAttribute("aria-invalid", !!b);
    if (a) em.focus(); else if (b) s.focus(); else location.href = "hoje.html";
  });
}
