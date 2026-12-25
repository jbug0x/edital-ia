/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tempo = (min) => {
  const h = Math.floor(min / 60), m = min % 60;
  return !h ? `${m} min` : `${h}h${m ? String(m).padStart(2, "0") : ""}`;
};
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CERTO = ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
const SETA = ic('<path d="M6 9l6 6 6-6"/>').replace("<svg", '<svg class="seta"');
const SIMBOLO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#1b4a38"/><path d="M8 8.5h16M8 23.5h10" stroke="#e6f0ea" stroke-width="2.5" stroke-linecap="round"/><rect x="6" y="12.5" width="20" height="7" rx="1.5" fill="#f3dc6b"/></svg>`;
const ir = (rota, txt, cls = "botao") => `<a class="${cls}" href="#/${rota}">${txt}</a>`;
const acao = (nome, txt, cls = "botao", extra = "") => `<button type="button" class="${cls}" data-acao="${nome}" ${extra}>${txt}</button>`;
const h1 = (txt) => `<h1 id="titulo" tabindex="-1">${txt}</h1>`;
const passo = (n, txt) => ({ nota: `Passo ${n} de 4<br>${txt}` });

/* Estado em memória: recarregar a página volta ao começo do exemplo. */
const S = {
  tema: "sistema",
  cargo: null,
  horas: [90, 120, 90, 120, 0, 240, 120],
  dominio: {}, // começa vazio, para não presumir
  conf: null,
  hoje: null,
  assinante: false,
  pag: { plano: null, meio: null },
};

/* ---------- Página do edital (no app, uma imagem JPEG; aqui, desenhada) ---------- */
function folha(chave) {
  if (chave === "data") return `<div class="folha"><p class="tit">5. DAS PROVAS</p><p>5.1. As provas objetivas terão duração de quatro horas e serão aplicadas nos locais informados no cartão de convocação.</p><p>5.2. <span class="m">A prova objetiva será aplicada em 25 de abril de 2027, no turno da tarde.</span></p><p>5.3. O candidato deverá chegar com antecedência, com documento de identidade original.</p><p>5.4. Não será permitido o uso de aparelhos eletrônicos.</p></div>`;
  return `<div class="folha"><p class="tit">ANEXO II. PROVA OBJETIVA</p><p>Cargo: Assistente Administrativo</p><table><tr><th>Disciplina</th><th>Questões</th><th>Peso</th></tr>${MATERIAS.map((m) => `<tr class="${m.id === chave ? "m" : ""}"><td>${m.nome}</td><td>${m.questoes}</td><td>${m.peso ?? ""}</td></tr>`).join("")}</table><p></p><p>A nota final será a soma dos pontos obtidos em cada disciplina.</p></div>`;
}
const paginaDe = (chave) => (chave === "data" ? 7 : 12);
function recorte(chave) {
  const i = MATERIAS.findIndex((m) => m.id === chave);
  const topo = chave === "data" ? -64 : -(48 + i * 26);
  return `<div class="papel recorte" role="img" aria-label="Página ${paginaDe(chave)} do edital, com o trecho marcado" style="--topo:${topo}px">${folha(chave)}</div>`;
}
const trechoDe = (chave) => {
  if (chave === "data") return "A prova objetiva será aplicada em 25 de abril de 2027, no turno da tarde.";
  const m = materia(chave);
  return `${m.nome} ${m.questoes}${m.peso ? ` ${m.peso}` : ""}`;
};

/* ---------- Hoje ---------- */
const CENAS = {
  "": { dia: "Terça, 12 de janeiro", falta: "Faltam 103 dias", tarefas: SEMANA[0].tarefas, amanha: "Amanhã: 1h30, começando por uma revisão curta." },
  revisao: { dia: "Quinta, 14 de janeiro", falta: "Faltam 101 dias", tarefas: SEMANA[2].tarefas, amanha: "Amanhã é folga." },
  atraso: { dia: "Sábado, 16 de janeiro", falta: "Faltam 99 dias", tarefas: SABADO_REFEITO, amanha: "Amanhã: 2h, começando por uma revisão curta.",
    nota: `<p>Quinta ficou aberta, e o plano já foi refeito. A prova continua em 25/04.</p>${ir("atraso", "Ver o que mudou", "texto-acao")}` },
  estimativa: { dia: "Terça, 12 de janeiro", falta: "Faltam cerca de 103 dias", tarefas: SEMANA[0].tarefas, amanha: "Amanhã: 1h30.",
    nota: `<p>A data da prova é <strong>estimativa sua</strong>: 25/04/2027.</p>${ir("conferir/sem-data", "Já saiu a data oficial?", "texto-acao")}` },
  "erro-marcar": { dia: "Terça, 12 de janeiro", falta: "Faltam 103 dias", tarefas: SEMANA[0].tarefas, falha: true, amanha: "Amanhã: 1h30." },
};
function subtitulo(x) {
  if (x.tipo === "novo") return "Assunto novo";
  if (x.tipo === "cont") return "Continuação";
  return `Você estudou ${x.tipo}`;
}
function linhaTarefa(x) {
  return `<li><div class="linha"><div><strong>${x.assunto}</strong><br><span class="suave pequeno">${materia(x.mat).nome}, ${tempo(x.min)}${x.tipo === "novo" ? "" : x.tipo === "cont" ? ". Continuação" : ". Revisão"}</span></div>${acao("primeiro", `Fazer agora<span class="so-leitor">: ${x.assunto}</span>`, "texto-acao", `data-id="${x.id}"`)}</div></li>`;
}
function telaHoje(estado) {
  const fixas = {
    folga: ["Sexta, 15 de janeiro", "Faltam 100 dias", "Hoje é folga", "Você marcou sexta sem estudo. Amanhã são 4h, começando por uma revisão curta.", ""],
    "gratis-acabou": ["Terça, 19 de janeiro", "Faltam 96 dias", "Sua primeira semana terminou", "Você estudou 13h e viu 9 assuntos. O resto do plano está pronto e abre com a assinatura. O que você fez continua salvo.", ir("assinar", "Ver planos e preços")],
    prova: ["Domingo, 25 de abril", "Dia da prova", "Hoje é a prova", "Nada de estudo hoje. Confira documento, local e horário no cartão de convocação.", ""],
    vazio: ["Hoje", "", "Você ainda não tem um plano", "Envie o edital do seu concurso e veja a primeira semana de estudo.", ir("enviar", "Enviar edital")],
  };
  if (fixas[estado]) {
    const [dia, falta, tit, txt, botao] = fixas[estado];
    return `<div class="hoje-topo">${h1(dia)}<p class="suave num">${falta}</p></div><section class="lousa" aria-labelledby="agora"><h2 id="agora">${tit}</h2><p>${txt}</p>${botao}</section>`;
  }
  const c = CENAS[estado] || CENAS[""];
  const { fila, feitas } = S.hoje;
  const total = fila.length + feitas.length;
  const agora = fila[0];
  const lousa = agora
    ? `<div><p class="sobre">${["novo", "cont"].includes(agora.tipo) ? "Estude agora" : "Revise agora"}</p><h2 id="agora" tabindex="-1">${agora.assunto}</h2><p class="meta"><strong>${materia(agora.mat).nome}</strong><span>${tempo(agora.min)}</span></p><p class="sobre pequeno">${subtitulo(agora)}</p></div>
       ${S.hoje.falhou ? `<p role="alert" style="margin-top:1rem"><strong>Não deu para salvar.</strong> Confira a internet e toque de novo.</p>` : ""}
       ${acao("feita", S.hoje.falhou ? "Tentar de novo" : "Marcar como feita", "botao cheio")}`
    : `<div><p class="sobre">Tudo feito</p><h2 id="agora" tabindex="-1">Por hoje é só</h2><p>${c.amanha}</p></div>`;
  return `<div class="hoje-topo">${h1(c.dia)}<p class="suave num">${c.falta}</p></div>
  <div class="hoje-grade">
    <div class="pilha"><section class="lousa ${S.hoje.mexeu ? "entrou" : ""}" aria-labelledby="agora">${lousa}</section>
    ${c.nota && agora ? `<div class="aviso ${estado === "atraso" ? "neutro" : ""}">${c.nota}</div>` : ""}</div>
    <div class="pilha">
      ${fila.length > 1 ? `<section><h2>Depois</h2><ul class="linhas" style="margin-top:.5rem">${fila.slice(1).map(linhaTarefa).join("")}</ul></section>` : ""}
      ${feitas.length ? `<section><h2>Feitas <span class="num">(${feitas.length} de ${total})</span></h2><ul class="linhas" style="margin-top:.5rem">${feitas.map((x) => `<li class="feita"><div class="linha"><span>${CERTO}<span>${x.assunto}, ${tempo(x.min)}</span></span>${acao("desfazer", `Desfazer<span class="so-leitor">: ${x.assunto}</span>`, "texto-acao", `data-id="${x.id}"`)}</div></li>`).join("")}</ul></section>` : ""}
      ${agora ? `<p class="suave pequeno">São ${tempo([...fila, ...feitas].reduce((s, x) => s + x.min, 0))} hoje. O que não der tempo volta para o plano sozinho.</p>` : ""}
      ${S.assinante || !["", "revisao"].includes(estado) ? "" : `<p class="pequeno suave">Você está na semana grátis, até 18/01. ${ir("assinar", "Ver planos", "")}</p>`}
    </div>
  </div>`;
}
const iniciarHoje = (estado) => { S.hoje = { fila: [...(CENAS[estado] || CENAS[""]).tarefas], feitas: estado === "terminou" ? SEMANA[0].tarefas : [], falhou: false }; if (estado === "terminou") S.hoje.fila = []; };

/* ---------- Conferência ---------- */
function iniciarConf(estado) {
  S.conf = {
    estado,
    data: estado === "sem-data" ? null : "25/04/2027",
    estimada: false,
    mats: MATERIAS.map((m) => ({ id: m.id, nome: m.nome, q: m.questoes, p: m.peso, topicos: [...m.topicos], mudou: false, assumido: false })),
    aberto: estado === "sem-data" ? "data" : "inf",
    erros: {},
    resumo: false,
  };
}
const pendentes = () => [...(S.conf.data ? [] : ["data"]), ...S.conf.mats.filter((m) => m.p === null).map((m) => m.id)];
const campo = (id, rot, valor, erro, extra = "") => `<div class="campo" ${erro ? "data-erro" : ""}><label for="${id}">${rot}</label><input id="${id}" name="${id}" value="${esc(valor ?? "")}" autocomplete="off" ${erro ? `aria-invalid="true" aria-describedby="${id}-erro"` : ""} ${extra}>${erro ? `<p class="erro-campo" id="${id}-erro">${erro}</p>` : ""}</div>`;
function origem(chave) {
  const semData = chave === "data" && S.conf.estado === "sem-data";
  if (semData) return `<p>Procuramos nas ${EDITAL.paginas} páginas e não achamos a data. Muitas vezes ela sai depois, em outro aviso.</p>`;
  if (chave.startsWith("nova")) return `<p>Matéria incluída por você. Ela não tem página de origem.</p>`;
  const p = paginaDe(chave);
  const semImagem = S.conf.estado === "sem-imagens";
  return `<div class="junto"><p class="pequeno suave">No edital, página ${p}:</p><blockquote class="trecho"><mark>${trechoDe(chave)}</mark></blockquote></div>
  ${semImagem ? `<p class="pequeno suave">A imagem da página foi apagada após 7 dias. Abra a página ${p} no seu PDF.</p>` : `<div class="so-celular junto">${recorte(chave)}${acao("ver-pagina", `Ver a página ${p} inteira`, "texto-acao", `data-chave="${chave}"`)}</div>`}`;
}
function itemConf(chave) {
  const c = S.conf, aberto = c.aberto === chave, ehData = chave === "data";
  const m = c.mats.find((x) => x.id === chave);
  const nova = chave.startsWith("nova");
  const falta = ehData ? !c.data : m.p === null;
  const nome = ehData ? "Data da prova" : esc(m.nome) || "Nova matéria";
  const valor = ehData
    ? c.data ? `${c.data}${c.estimada ? ' <span class="selo">estimativa sua</span>' : ""}` : "não encontrada"
    : nova && falta ? "preencha os dados" : `${m.q} questões, ${m.p === null ? "peso não encontrado" : m.assumido ? "peso não informado" : `peso ${m.p}`}`;
  const corrigido = ehData ? c.dataMudou : m.mudou;
  let corpo = "";
  if (aberto && ehData) {
    const [d = "", me = "", a = ""] = (c.data || "").split("/");
    corpo = `${origem(chave)}<form data-form="data" novalidate class="pilha"><fieldset class="campo" ${c.erros.data ? "data-erro" : ""}><legend>${c.estado === "sem-data" ? "Que data vamos usar?" : "Data da prova"}</legend><p class="dica" id="dica-data">Por exemplo, 25 4 2027</p>
    <div class="data-campos">${[["dia", "Dia", d, 2], ["mes", "Mês", me, 2], ["ano", "Ano", a, 4]].map(([id, r, v, n]) => `<div><label for="f-${id}">${r}</label><input id="f-${id}" name="${id}" value="${v}" inputmode="numeric" maxlength="${n}" autocomplete="off" aria-describedby="dica-data${c.erros.data ? " erro-data" : ""}" ${c.erros.data ? 'aria-invalid="true"' : ""} ${id === "ano" ? "data-ano" : ""}></div>`).join("")}</div>${c.erros.data ? `<p class="erro-campo" id="erro-data">${c.erros.data}</p>` : ""}</fieldset>
    <label class="escolha"><input type="checkbox" name="estimada" ${c.estimada || c.estado === "sem-data" ? "checked" : ""}><span>É uma estimativa minha<br><span class="suave pequeno">Fica marcada assim no plano, até sair a data oficial.</span></span></label>
    <button class="botao">Salvar data</button></form>`;
  } else if (aberto) {
    corpo = `${falta && !nova ? `<p>Achamos a matéria, mas não o peso. Veja se o edital informa.</p>` : ""}${origem(chave)}
    <form data-form="materia" data-id="${chave}" novalidate class="pilha">${campo("f-nome", "Matéria", m.nome, c.erros.nome)}
    <div class="campos-lado">${campo("f-q", "Questões", m.q, c.erros.q, 'class="curto" inputmode="numeric"')}${campo("f-p", "Peso", m.assumido ? 1 : m.p, c.erros.p, 'class="curto" inputmode="decimal"')}</div>
    <details><summary><span>${nova ? "Assuntos" : `${m.topicos.length} assuntos lidos na página ${materia(chave).pagTopicos}`}</span>${SETA}</summary><div class="campo"><label for="f-t">Assuntos, um por linha</label><textarea id="f-t" name="f-t" rows="${m.topicos.length + 1}">${esc(m.topicos.join("\n"))}</textarea></div></details>
    <div class="acoes"><button class="botao">Salvar</button>${falta && !nova ? acao("sem-peso", "O edital não diz o peso", "botao contorno", `data-id="${chave}"`) : ""}${acao("tirar", "Tirar esta matéria", "texto-acao", `data-id="${chave}"`)}</div></form>`;
  }
  return `<li class="sem-respiro ${falta ? "falta" : ""}" id="item-${chave}"><button type="button" class="dado-botao" data-acao="abrir-dado" data-chave="${chave}" aria-expanded="${aberto}"><span><span>${nome}</span><br><span class="valor">${valor}</span>${corrigido ? ' <span class="suave pequeno">corrigido por você</span>' : ""}</span>${SETA}</button>${aberto ? `<div class="dado-corpo">${corpo}</div>` : ""}</li>`;
}
function telaConferir() {
  const c = S.conf, faltam = pendentes(), todas = ["data", ...c.mats.map((m) => m.id)], certas = todas.filter((x) => !faltam.includes(x));
  const vista = c.aberto && !(c.aberto === "data" && c.estado === "sem-data") ? c.aberto : null;
  const pts = c.mats.reduce((s, m) => s + m.q * (m.p ?? 0), 0);
  return `<div class="junto">${h1("Confira o que lemos")}<p>${EDITAL.cargo}. Seu plano usa estes dados. Toque em qualquer linha para ver de onde saiu e corrigir.</p></div>
  ${c.estado === "sem-imagens" ? `<div class="aviso neutro"><p>Passaram mais de 7 dias desde a leitura, e apagamos as imagens das páginas. Os dados e os números das páginas continuam aqui.</p></div>` : ""}
  ${c.resumo && faltam.length ? `<div class="aviso erro" role="alert" tabindex="-1" id="resumo-erros"><h2>Falta ${faltam.length === 1 ? "um dado" : `${faltam.length} dados`}</h2><ul>${faltam.map((x) => `<li>${acao("ir-dado", x === "data" ? "Informe a data da prova" : `Informe o peso de ${esc(c.mats.find((m) => m.id === x).nome) || "sua nova matéria"}`, "texto-acao", `data-chave="${x}"`)}</li>`).join("")}</ul></div>` : ""}
  <div class="conferir-grade"><div class="pilha">
  ${faltam.length ? `<section><h2>Precisa de você</h2><ul class="linhas" style="margin-top:.5rem">${faltam.map(itemConf).join("")}</ul></section>` : ""}
  <section><h2>${faltam.length ? "Achamos no edital" : "Tudo preenchido"}</h2><p class="suave pequeno">${c.mats.length} matérias, ${c.mats.reduce((s, m) => s + m.q, 0)} questões${faltam.some((x) => x !== "data") ? "" : `, ${pts} pontos`}</p><ul class="linhas" style="margin-top:.5rem">${certas.map(itemConf).join("")}</ul>${acao("nova-materia", "Falta uma matéria? Adicionar", "texto-acao")}</section>
  </div><div class="painel-pagina">${vista && c.estado !== "sem-imagens" && !vista.startsWith("nova") ? `<p class="pequeno suave" style="margin-bottom:.5rem">Página ${paginaDe(vista)} do edital</p>${recorte(vista)}${acao("ver-pagina", "Ampliar a página", "texto-acao", `data-chave="${vista}"`)}` : `<p class="suave pequeno">Abra uma linha para ver a página de onde o dado saiu.</p>`}</div></div>
  <div class="${c.aberto ? "" : "fixo"}">${acao("confirmar-conf", faltam.length ? "Continuar" : "Está tudo certo", `botao cheio ${c.aberto ? "contorno" : ""}`)}</div>`;
}

/* ---------- Peças do plano ---------- */
const diasDaSemana = () => `<ul class="linhas">${SEMANA.map((d) => `<li class="semana-dia"><div><strong>${d.dia}</strong> <span class="suave num">${d.data}</span></div>${d.tarefas.length ? `<ul>${d.tarefas.map((x) => `<li class="linha"><span>${["novo", "cont"].includes(x.tipo) ? "" : "Revisar: "}${x.assunto}${x.tipo === "cont" ? " (continuação)" : ""}</span><span class="suave num">${tempo(x.min)}</span></li>`).join("")}</ul>` : `<p class="suave">Folga</p>`}</li>`).join("")}</ul>`;
const tempoPorMateria = () => `<section><h2>Onde vai o seu tempo</h2><p class="suave pequeno">Mais horas para o que vale mais pontos e você conhece menos.</p><ul class="tempo-materias" style="margin-top:.5rem">${[...MATERIAS].sort((a, b) => b.horas - a.horas).map((m) => `<li><div class="linha"><span>${m.nome}</span><strong class="num">${tempo(m.horas * 60)}</strong></div><div class="suave pequeno">${m.questoes * (m.peso ?? 1)} pontos. ${m.dominio}</div><div class="barra" aria-hidden="true"><i style="width:${(m.horas / 57) * 100}%"></i></div></li>`).join("")}<li><div class="linha"><span>Revisão geral, 13/04 a 24/04</span><strong class="num">22h30</strong></div><div class="barra" aria-hidden="true"><i style="width:${(22.5 / 57) * 100}%"></i></div></li></ul></section>`;
const resumoSemana = (s) => (s.revisao ? "Revisão geral" : [...new Set(s.assuntos.map((a) => a[0]))].join(", "));
function telaPlano(estado) {
  const inteiro = estado === "inteiro" || (estado !== "gratis" && S.assinante);
  return `<div class="junto">${h1("Plano até a prova")}<p>De 12/01 a 24/04. Prova em <strong>25/04/2027</strong>. São 191h30, com 13h por semana.</p></div>
  <div class="duas"><section><h2>Semanas</h2><ul class="linhas" style="margin-top:.5rem"><li class="sem-respiro"><details open><summary><span><strong>Semana 1</strong> <span class="suave num">12/01 a 18/01</span><br><span class="pequeno">Esta semana, 13h</span></span>${SETA}</summary><div class="dentro">${diasDaSemana()}</div></details></li>
  ${inteiro ? SEMANAS.map((s) => `<li class="sem-respiro"><details><summary><span><strong>Semana ${s.n}</strong> <span class="suave num">${s.datas.join(" a ")}</span><br><span class="pequeno">${resumoSemana(s)}, ${tempo(s.min)}</span></span>${SETA}</summary><div class="dentro">${s.revisao ? "<p>Volta a todas as matérias, começando pelas que valem mais pontos. Nada de assunto novo.</p>" : `<p class="suave pequeno">Assuntos novos, além das revisões:</p><ul>${s.assuntos.map((a) => `<li>${a[1]} <span class="suave">(${a[0]})</span></li>`).join("")}</ul>`}</div></details></li>`).join("") : ""}</ul>
  ${inteiro ? "" : `<div class="pilha" style="margin-top:1.5rem"><h2>Semanas 2 a 15</h2><p>Já estão calculadas e abrem com a assinatura: 178h30 de estudo, com revisão geral de 13/04 a 24/04.</p>${ir("assinar", "Ver planos e preços")}</div>`}</section>
  <div class="pilha">${tempoPorMateria()}<p>${ir("horas/editar", "Mudar minhas horas", "texto-acao")}</p></div></div>`;
}

/* ---------- Assinatura ---------- */
function telaAssinar() {
  const p = S.pag, pl = PLANOS[p.plano];
  const opc = (grupo, v, corpo) => `<label class="escolha opcao"><input type="radio" name="${grupo}" value="${v}" data-muda="pag" ${p[grupo] === v ? "checked" : ""}><span>${corpo}</span></label>`;
  return `<div class="junto">${h1("Assine para abrir o plano inteiro")}<p>Todas as semanas até a prova, plano refeito sempre que precisar e até 2 editais novos por mês.</p></div>
  ${p.erro ? `<div class="aviso erro" role="alert" tabindex="-1" id="resumo-erros"><h2>Falta escolher</h2><p>${p.erro}</p></div>` : ""}
  <form data-form="assinar" novalidate class="pilha">
  <fieldset><legend class="rotulo" style="margin-bottom:.5rem">Período</legend>${Object.entries(PLANOS).map(([k, x]) => opc("plano", k, `<strong>${x.nome}</strong><br><span class="preco">${x.preco}</span> ${x.periodo}<br><span class="suave pequeno">${x.nota}</span>`)).join("")}</fieldset>
  <fieldset><legend class="rotulo" style="margin-bottom:.5rem">Como pagar</legend>${opc("meio", "pix", `<strong>Pix</strong><br><span class="suave pequeno">Sem cobrança automática. Antes de vencer, avisamos e você decide se paga o próximo período.</span>`)}${opc("meio", "cartao", `<strong>Cartão de crédito</strong><br><span class="suave pequeno">Renova sozinho até você cancelar.</span>`)}</fieldset>
  <section aria-live="polite">${pl && p.meio ? `<h2>Resumo</h2><p>Hoje você paga <strong>${pl.preco}</strong>. ${p.meio === "pix" ? `O acesso vai até ${pl.proxima}. Para continuar, você paga outro Pix.` : `Depois, ${pl.preco} ${pl.periodo}. Próxima cobrança em ${pl.proxima}.`}</p><p>Cancele quando quiser, em Conta. Nos primeiros 7 dias, você pode desistir e receber tudo de volta.</p>` : ""}</section>
  <button class="botao cheio">${p.meio === "cartao" ? "Ir para o cartão" : p.meio === "pix" ? "Gerar Pix" : "Continuar"}</button></form>
  <p>${ir("hoje", "Agora não, ficar no grátis", "texto-acao")}</p>`;
}
const dl = (pares) => `<dl class="linhas">${pares.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
const CONTAS = {
  gratis: { rot: "Plano grátis", linhas: [["Plano", "Grátis"], ["O que está aberto", "Edital organizado e primeira semana"], ["Editais", "1 de 1 usado"]], acoes: ir("assinar", "Ver planos e preços") },
  cartao: { rot: "Assinante, cartão", linhas: [["Plano", "Mensal, R$ 29,90"], ["Próxima cobrança", "12/02/2027, no cartão"], ["Editais novos neste mês", "1 de 2"]], acoes: ir("cancelar", "Cancelar assinatura", "botao contorno"), sete: true },
  pix: { rot: "Assinante, Pix a vencer", aviso: ["neutro", "Seu Pix de fevereiro está pronto", "Pague R$ 29,90 até 12/02 para continuar sem pausa."], linhas: [["Plano", "Mensal, R$ 29,90"], ["Acesso até", "12/02/2027"], ["Editais novos neste mês", "1 de 2"]], acoes: ir("pagar/pix", "Pagar com Pix") + ir("cancelar/pix", "Cancelar assinatura", "botao contorno") },
  atrasada: { rot: "Pix vencido", aviso: ["", "O Pix de 12/02 não foi pago", "Pague para manter o plano inteiro aberto. Seu progresso está salvo de qualquer jeito."], linhas: [["Plano", "Mensal, R$ 29,90"], ["Venceu em", "12/02/2027"]], acoes: ir("pagar/pix", "Gerar novo Pix") + ir("cancelar/pix", "Cancelar assinatura", "botao contorno") },
  recusada: { rot: "Renovação recusada no cartão", aviso: ["", "O cartão recusou a renovação", "Tente outro cartão ou pague este período com Pix."], linhas: [["Plano", "Mensal, R$ 29,90"], ["Tentativa em", "12/02/2027"]], acoes: ir("pagar/cartao", "Usar outro cartão") + ir("pagar/pix", "Pagar com Pix", "botao contorno") },
  cancelada: { rot: "Cancelada, ainda com acesso", aviso: ["neutro", "Assinatura cancelada", "Você usa o plano inteiro até 12/02/2027. Não haverá outra cobrança."], linhas: [["Plano", "Mensal, cancelado"], ["Acesso até", "12/02/2027"]], acoes: ir("assinar", "Voltar a assinar", "botao contorno") },
  encerrada: { rot: "Assinatura terminou", aviso: ["neutro", "Sua assinatura terminou em 12/02", "Você voltou para o grátis. As 31 tarefas que você fez estão salvas, e tudo reabre de onde parou se assinar de novo."], linhas: [["Plano", "Grátis"], ["O que está aberto", "Edital organizado e primeira semana"]], acoes: ir("assinar", "Assinar de novo") },
  estornada: { rot: "Valor devolvido", aviso: ["neutro", "Devolução pedida em 14/01", "Vamos devolver R$ 29,90 pelo mesmo meio de pagamento. Sua conta está no plano grátis."], linhas: [["Plano", "Grátis"], ["Valor", "R$ 29,90"]], acoes: ir("assinar", "Ver planos e preços", "botao contorno") },
};
function telaConta(estado) {
  const c = CONTAS[estado] || CONTAS[S.assinante ? "cartao" : "gratis"];
  return `${h1("Conta")}
  ${c.aviso ? `<div class="aviso ${c.aviso[0]}"><h2>${c.aviso[1]}</h2><p>${c.aviso[2]}</p></div>` : ""}
  <section class="pilha"><h2>Assinatura</h2><div style="margin-top:.5rem">${dl(c.linhas)}</div><div class="acoes">${c.acoes}</div>
  ${["cartao", "pix", "cancelada"].includes(estado) || S.assinante ? acao("recibos", "Recibos e condições da assinatura", "texto-acao") : ""}
  ${c.sete ? `<p class="pequeno">Você assinou em 12/01. Até 19/01, pode ${ir("desistir", "desistir e receber o valor de volta", "")}.</p>` : ""}</section>
  <section><h2>Seus dados</h2><div style="margin-top:.5rem">${dl([["E-mail", "voce@exemplo.com"]])}</div><div class="acoes">${acao("baixar", "Baixar meus dados", "texto-acao")}${ir("excluir", "Excluir minha conta", "texto-acao")}${ir("inicio", "Sair", "texto-acao")}</div></section>`;
}

/* ---------- Registro de telas ---------- */
const app = (atual, nota = "") => ({ nav: atual, nota });
const TELAS = {
  inicio: { grupo: "Entrada", estados: { "": "Página inicial" }, casca: () => ({}), html: () => `${h1("Do edital ao plano de estudo, até o dia da prova")}<p>Envie o PDF do edital, escolha o cargo e diga quanto tempo tem. O plano se refaz quando você atrasa e termina antes da prova.</p><div class="acoes">${ir("entrar", "Enviar meu edital")}${ir("entrar", "Já tenho conta", "texto-acao")}</div><p class="suave">Grátis: o edital organizado e a primeira semana. Plano inteiro: R$ 29,90 por mês ou R$ 119,40 a cada 6 meses.</p>` },
  entrar: { grupo: "Entrada", estados: { "": "Entrar (só o passo)" }, casca: () => ({}), html: () => `${h1("Entre para guardar seu plano")}<p>A leitura do edital pode demorar. Com a conta, você sai e volta sem perder nada.</p><div class="aviso neutro"><p>O jeito de entrar ainda não foi decidido. Esta tela só marca o lugar dele no fluxo.</p></div>${ir("enviar", "Entrar (exemplo)")}` },
  enviar: {
    grupo: "Enviar o edital",
    estados: { "": "Enviar PDF", ...Object.fromEntries(Object.entries(ERROS_PDF).map(([k, e]) => [k, `Erro: ${e.rotulo.toLowerCase().replace("pdf", "PDF")}`])), limite: "Edital grátis já usado", "limite-mes": "2 editais do mês já usados" },
    casca: () => passo(1, "enviar"),
    html: (e) => {
      if (e === "limite") return `${h1("Você já usou seu edital grátis")}<p>A conta grátis organiza 1 edital. Com a assinatura, são até 2 novos por mês.</p><div class="acoes">${ir("assinar", "Ver planos e preços")}${ir("edital", "Voltar ao meu edital", "texto-acao")}</div>`;
      if (e === "limite-mes") return `${h1("Você já enviou 2 editais neste mês")}<p>Dá para enviar outro a partir de 12/02. Os planos que você já tem continuam funcionando.</p>${ir("hoje", "Voltar para hoje")}`;
      const er = ERROS_PDF[e];
      return `<div class="junto">${h1("Envie o edital")}<p>O PDF do edital de abertura, como a banca publicou. Pode ser escaneado.</p></div>
      ${er ? `<div class="aviso erro" role="alert"><h2>${er.titulo}</h2><p>${er.texto}</p></div>` : ""}
      <div class="soltar" id="soltar"><input type="file" id="arquivo" accept="application/pdf,.pdf" data-muda="arquivo" aria-describedby="limites"><p><label for="arquivo"><strong>${er ? "Escolher outro PDF" : "Escolher o PDF"}</strong></label></p><p class="suave pequeno" id="limites">Até 50 MB e 300 páginas</p></div>
      <p class="suave pequeno">Neste protótipo, nenhum arquivo é lido. ${ir("lendo", "Seguir com o edital de exemplo", "")}</p>
      <p class="pequeno suave">Apagamos o PDF depois da leitura. Ficam só as imagens das páginas citadas, até você confirmar os dados ou por 7 dias.</p>`;
    },
  },
  lendo: {
    grupo: "Enviar o edital",
    estados: { "": "Lendo o edital", escaneado: "Lendo edital escaneado", fila: "Esperando a vez", cargo: "Lendo as matérias do cargo", pronto: "Voltou e está pronto" },
    casca: () => passo(1, "leitura"),
    html: (e) => {
      if (e === "pronto") return `${h1("Seu edital está lido")}<p>${EDITAL.orgao}. Achamos ${CARGOS.length} cargos em ${EDITAL.paginas} páginas.</p>${ir("cargo", "Escolher meu cargo")}`;
      if (e === "fila") return `${h1("Seu edital está na fila")}<p>Lemos um edital por vez. O seu começa sozinho, sem precisar enviar de novo.</p><p><strong>Pode fechar esta página.</strong> É só voltar depois.</p>`;
      const cargo = e === "cargo", scan = e === "escaneado", lidas = scan ? 9 : 42;
      const linha = (est, txt) => `<li class="${est}"><b>${est === "ok" ? CERTO : '<i class="ponto"></i>'}</b><span>${txt}${est === "ok" ? '<span class="so-leitor"> (pronto)</span>' : est === "atual" ? '<span class="so-leitor"> (agora)</span>' : ""}</span></li>`;
      return `${h1(cargo ? "Buscando as matérias do seu cargo" : "Lendo seu edital")}
      ${cargo ? "" : `<div class="junto"><p><strong class="num">Página ${lidas} de ${EDITAL.paginas}</strong></p><div class="barra" role="progressbar" aria-label="Páginas lidas" aria-valuemin="0" aria-valuemax="${EDITAL.paginas}" aria-valuenow="${lidas}"><i style="width:${(lidas / EDITAL.paginas) * 100}%"></i></div></div>`}
      ${scan ? `<p>As páginas são imagens, então a leitura é mais lenta e pode errar mais. Vale conferir com calma depois.</p>` : ""}
      <ol class="passos">${linha("ok", "Arquivo aberto")}${linha(cargo ? "ok" : "atual", "Ler as páginas")}${cargo ? linha("ok", "Achar os cargos") + linha("atual", "Achar matérias, pesos e assuntos") : linha("", "Achar os cargos e a data da prova")}</ol>
      <p><strong>Pode fechar esta página.</strong> A leitura continua, e o resultado fica na sua conta.</p>
      <div class="acoes">${ir(cargo ? "conferir" : "cargo", "Pular a espera (só no protótipo)", "botao contorno")}${cargo ? "" : ir("enviar", "Cancelar a leitura", "texto-acao")}</div>`;
    },
  },
  cargo: {
    grupo: "Escolher e conferir",
    estados: { "": "Escolher o cargo", "nao-achei": "Cargo não está na lista" },
    casca: () => passo(1, "cargo"),
    html: (e) => e === "nao-achei" ? `${h1("Seu cargo não está na lista?")}<p>Escreva o nome como está no edital, e procuramos de novo.</p><form data-form="cargo-nome" class="pilha" novalidate>${campo("f-cargo", "Nome do cargo", "")}<button class="botao">Procurar</button></form><p>${ir("cargo", "Voltar à lista", "texto-acao")}</p>`
      : `<div class="junto">${h1("Para qual cargo você vai estudar?")}<p>${EDITAL.orgao}. Achamos ${CARGOS.length} cargos.</p></div>
      <form data-form="cargo" class="pilha" novalidate><div class="campo"><label for="busca">Buscar cargo</label><input id="busca" type="search" autocomplete="off" data-digita="busca"></div>
      ${S.erroCargo ? `<p class="erro-campo" role="alert">Escolha um cargo para continuar.</p>` : ""}
      <fieldset><legend class="so-leitor">Cargos</legend><div class="linhas" id="lista-cargos">${CARGOS.map((c) => `<div data-nome="${c.nome}" style="padding:0"><label class="escolha"><input type="radio" name="cargo" value="${c.nome}" ${S.cargo === c.nome ? "checked" : ""}><span><strong>${c.nome}</strong><br><span class="suave pequeno">${c.nivel}, ${c.vagas} vagas</span></span></label></div>`).join("")}</div><p id="sem-cargo" hidden>Nenhum cargo com esse nome.</p></fieldset>
      <p>${ir("cargo/nao-achei", "Não achei meu cargo", "texto-acao")}</p><div class="fixo"><button class="botao cheio">Usar este cargo</button></div></form>`,
  },
  conferir: { grupo: "Escolher e conferir", largo: true, estados: { "": "Conferir, com peso não encontrado", "sem-data": "Prova sem data, com estimativa", "sem-imagens": "Voltou depois de 7 dias" }, casca: () => passo(2, "conferir"), entra: iniciarConf, html: telaConferir },
  horas: {
    grupo: "Seu tempo", estados: { "": "Horas livres", editar: "Mudar as horas depois" },
    casca: (e) => (e ? app("plano") : passo(3, "seu tempo")),
    html: (e) => {
      const tot = S.horas.reduce((a, b) => a + b, 0);
      return `<div class="junto">${h1("Quanto tempo você tem em cada dia?")}<p>Conte só o que dá para cumprir numa semana comum. Dia com zero vira folga.</p></div>
      <ul class="linhas horas">${DIAS.map((d, i) => `<li class="linha"><span id="dia-${i}">${d}</span><div class="passo-hora" role="group" aria-labelledby="dia-${i}">${acao("menos", "−", "", `data-i="${i}" id="menos-${i}" aria-label="Tirar 30 minutos de ${d}"`)}<output id="saida-${i}">${S.horas[i] ? tempo(S.horas[i]) : "Folga"}</output>${acao("mais", "+", "", `data-i="${i}" id="mais-${i}" aria-label="Pôr 30 minutos em ${d}"`)}</div></li>`).join("")}</ul>
      ${acao("copiar-seg", "Repetir segunda até sexta", "texto-acao")}
      ${S.erroHoras && !tot ? `<p class="erro-campo" role="alert">Ponha tempo em pelo menos um dia.</p>` : ""}
      <div class="fixo linha"><p><strong id="total">${tot ? tempo(tot) : "0h"}</strong><br><span class="suave pequeno">por semana</span></p>${e ? acao("salvar-horas", "Refazer o plano") : acao("horas-ok", "Continuar")}</div>`;
    },
  },
  dominio: {
    grupo: "Seu tempo", estados: { "": "Quanto já sabe" }, casca: () => passo(3, "o que já sabe"),
    html: () => `<div class="junto">${h1("Quanto você já sabe de cada matéria?")}<p>Vai mais tempo para o que você conhece menos. Se pular alguma, contamos como “nunca estudei”.</p></div>
    <form data-form="dominio" class="pilha">${MATERIAS.map((m) => `<fieldset><legend class="rotulo">${m.nome}</legend><div class="niveis">${NIVEIS.map((n) => `<label><input type="radio" name="${m.id}" value="${n}" data-muda="dominio" ${S.dominio[m.id] === n ? "checked" : ""}><span>${n}</span></label>`).join("")}</div></fieldset>`).join("")}<button class="botao cheio">Montar meu plano</button></form>`,
  },
  "plano-pronto": {
    grupo: "Plano grátis", estados: { "": "Edital organizado e primeira semana" }, casca: () => passo(4, "plano"), largo: true,
    html: () => `<div class="junto">${h1("Cabe tudo até 25/04")}<p>São 40 assuntos em 191h30, com revisão geral nos últimos 12 dias.</p></div><div class="acoes">${ir("hoje", "Começar por hoje")}${ir("edital", "Ver o edital organizado", "texto-acao")}</div>
    <div class="duas"><section><h2>Sua primeira semana, grátis</h2><div style="margin-top:.5rem">${diasDaSemana()}</div><div class="pilha" style="margin-top:1.5rem"><h2>Semanas 2 a 15</h2><p>Já estão calculadas e abrem com a assinatura: R$ 29,90 por mês ou R$ 119,40 a cada 6 meses.</p>${ir("assinar", "Ver planos e preços", "botao contorno")}</div></section>${tempoPorMateria()}</div>`,
  },
  "nao-cabe": {
    grupo: "Plano grátis", estados: { "": "Plano não cabe até a prova", atraso: "Deixou de caber depois do atraso" }, casca: (e) => (e ? app("plano") : passo(4, "plano")),
    html: (e) => `<div class="junto">${h1(e ? "O que falta não cabe mais até 25/04" : "Não cabe tudo até 25/04")}<p>Com 13h por semana, faltam <strong>39h</strong>. Dá para resolver de dois jeitos.</p></div>
    <section class="junto"><h2>Estudar 3h a mais por semana</h2><p>Assim cabem os 40 assuntos.</p><p style="margin-top:.75rem!important">${ir("horas/editar", "Mudar minhas horas", "botao contorno")}</p></section>
    <section class="pilha"><div class="junto"><h2>Ficar com o mais importante</h2><p>Você estuda 29 dos 40 assuntos. Todas as matérias continuam no plano. Estes 11 ficam para o fim, se sobrar tempo:</p></div>
    <ul class="linhas">${[["mat", 4, "12h", 2], ["inf", 4, "14h", 2], ["leg", 3, "13h", 2]].map(([id, n, h, de]) => `<li class="sem-respiro"><details><summary><span><strong>${materia(id).nome}</strong><br><span class="suave pequeno">${n} de ${materia(id).topicos.length} assuntos, ${h}. A matéria vale 10 de 110 pontos.</span></span>${SETA}</summary><ul class="dentro">${materia(id).topicos.slice(de).map((x) => `<li>${x}</li>`).join("")}</ul></details></li>`).join("")}</ul>
    ${ir(e ? "hoje" : "plano-pronto", "Seguir com o mais importante")}</section>`,
  },
  hoje: {
    grupo: "Dia a dia", largo: true,
    estados: { "": "Hoje", revisao: "Dia com revisão", terminou: "Terminou o dia", atraso: "Hoje, depois de um atraso", estimativa: "Hoje, com data estimada", "erro-marcar": "Falha ao salvar", folga: "Folga", "gratis-acabou": "Semana grátis terminou", prova: "Dia da prova", vazio: "Sem plano ainda" },
    casca: () => app("hoje"), entra: iniciarHoje, html: telaHoje,
  },
  atraso: {
    grupo: "Dia a dia", estados: { "": "O que mudou com o atraso" }, casca: () => app("hoje"),
    html: () => `<div class="junto">${h1("O plano foi refeito")}<p>As 2h de quinta entraram nos próximos dias. A prova e a revisão geral não mudaram, e o que você já fez está salvo.</p></div>
    <section><h2>Fez alguma e não marcou?</h2><form data-form="atraso"><fieldset><legend class="suave pequeno">Tarefas de quinta, 14/01</legend><div class="linhas" style="margin-top:.5rem">${SEMANA[2].tarefas.map((x) => `<div style="padding:0"><label class="escolha"><input type="checkbox" value="${x.id}"><span>${x.assunto}<br><span class="suave pequeno">${materia(x.mat).nome}, ${tempo(x.min)}</span></span></label></div>`).join("")}</div></fieldset><button class="botao contorno" style="margin-top:1rem">Marcar as que fiz</button></form></section>
    <section><h2>O que mudou de dia</h2><ul class="linhas" style="margin-top:.5rem">${[["Direitos e deveres, revisão", "qui 14", "hoje"], ["Concordância verbal", "qui 14", "hoje"], ["Organização administrativa", "qui 14", "hoje"], ["Porcentagem", "hoje", "dom 17"], ["Planilhas", "dom 17", "seg 18"], ["Organização administrativa, continuação", "hoje", "ter 19"]].map(([a, b, c]) => `<li class="mudanca"><span>${a}</span><span class="pequeno"><span class="so-leitor">era </span><s>${b}</s> <span aria-hidden="true">→</span><span class="so-leitor">, agora </span> <strong>${c}</strong></span></li>`).join("")}</ul></section>
    <div class="acoes">${ir("hoje/atraso", "Ir para hoje")}${ir("horas/editar", "Mudar minhas horas", "texto-acao")}</div>`,
  },
  plano: { grupo: "Dia a dia", largo: true, estados: { gratis: "Plano no grátis", inteiro: "Plano inteiro, assinante" }, casca: () => app("plano"), html: telaPlano },
  edital: {
    grupo: "Edital", estados: { "": "Edital organizado", estimada: "Edital com data estimada" }, casca: () => app("edital"),
    html: (e) => `<div class="junto">${h1(EDITAL.orgao)}<p>${EDITAL.cargo}</p></div>
    ${dl([["Data da prova", e ? '25/04/2027 <span class="selo">estimativa sua</span>' : '25/04/2027 <span class="suave">(página&nbsp;7)</span>'], ["Banca", `${EDITAL.banca} <span class="suave">(página&nbsp;1)</span>`], ["Escolaridade e vagas", 'Nível médio, 40 vagas <span class="suave">(página&nbsp;3)</span>'], ["Mínimo de pontos por matéria", "não encontrado no edital"]])}
    <section><h2>Matérias e assuntos</h2><p class="suave pequeno">60 questões, 110 pontos</p><ul class="linhas" style="margin-top:.5rem">${MATERIAS.map((m) => `<li class="sem-respiro"><details><summary><span><strong>${m.nome}</strong><br><span class="suave pequeno">${m.questoes} questões, ${m.peso ? `peso ${m.peso}` : "peso 1, informado por você"}. ${m.topicos.length} assuntos</span></span>${SETA}</summary><div class="dentro"><ul>${m.topicos.map((x) => `<li>${x}</li>`).join("")}</ul><p class="suave pequeno">Questões na página 12, assuntos na página ${m.pagTopicos}</p></div></details></li>`).join("")}</ul></section>
    <section class="junto"><h2>Saiu uma retificação?</h2><p>Envie o PDF. Mostramos o que mudou antes de mexer no seu plano.</p>${ir("retificacao", "Enviar retificação", "botao contorno")}</section>
    <p>${ir("conferir", "Corrigir algum dado", "texto-acao")}</p>`,
  },
  retificacao: {
    grupo: "Edital", estados: { "": "Enviar retificação", mudancas: "O que a retificação mudou", nada: "Retificação sem efeito no plano" }, casca: () => app("edital"),
    html: (e) => e === "nada" ? `${h1("Nada muda no seu plano")}<p>A retificação trata de outro cargo. Data, matérias e pesos do seu continuam iguais.</p>${ir("hoje", "Voltar para hoje")}`
      : e === "mudancas" ? `<div class="junto">${h1("O que a retificação mudou")}<p>Confira antes de atualizar o plano.</p></div>
      ${dl([["Data da prova", '<s class="suave"><span class="so-leitor">era </span>25/04/2027</s> <strong><span class="so-leitor">agora </span>09/05/2027</strong> <span class="suave">(página&nbsp;1)</span>'], ["Informática", '<strong>Entrou:</strong> Segurança da informação <span class="suave">(página&nbsp;2)</span>'], ["Matemática", '<strong>Saiu:</strong> Juros simples <span class="suave">(página&nbsp;2)</span>']])}
      <blockquote class="trecho"><mark>Onde se lê “25 de abril de 2027”, leia-se “9 de maio de 2027”.</mark></blockquote>
      <p>Tudo o que você já marcou como feito continua feito. Só o que falta muda de lugar, agora até 08/05.</p>
      <div class="acoes">${acao("aplicar-ret", "Atualizar meu plano")}${ir("edital", "Agora não", "texto-acao")}</div>`
      : `<div class="junto">${h1("Envie a retificação")}<p>O PDF que a banca publicou com as mudanças.</p></div><div class="soltar"><input type="file" id="arquivo" accept="application/pdf,.pdf" data-muda="arquivo-ret"><p><label for="arquivo"><strong>Escolher o PDF</strong></label></p><p class="suave pequeno">Até 50 MB e 300 páginas</p></div><p class="suave pequeno">Neste protótipo, nenhum arquivo é lido. ${ir("retificacao/mudancas", "Seguir com a retificação de exemplo", "")}</p>`,
  },
  assinar: { grupo: "Assinatura", estados: { "": "Escolher plano e pagamento" }, casca: () => ({ voltar: true }), html: telaAssinar },
  pagar: {
    grupo: "Assinatura", estados: { pix: "Pagar com Pix", "pix-vencido": "Código Pix venceu", cartao: "Pagar com cartão", recusado: "Cartão recusado", pronto: "Pagamento confirmado" }, casca: () => ({}),
    entra: (e) => { if (e === "pronto") S.assinante = true; },
    html: (e) => {
      const pl = PLANOS[S.pag.plano || "mensal"];
      if (e === "pronto") return `${h1("Seu plano inteiro está aberto")}<p>Recebemos ${pl.preco}. O recibo e as condições da assinatura ficam em Conta.</p><div class="acoes">${ir("hoje", "Ver o que estudar hoje")}${ir("plano/inteiro", "Ver todas as semanas", "texto-acao")}</div>`;
      if (e === "cartao" || e === "recusado") return `${h1("Pagar com cartão")}${e === "recusado" ? `<div class="aviso erro" role="alert"><h2>O cartão não foi aceito</h2><p>Nada foi cobrado. Confira os dados, tente outro cartão ou use Pix.</p></div>` : ""}<p><strong>${pl.preco}</strong> ${pl.periodo}. Próxima cobrança em ${pl.proxima}.</p><p>Você digita o cartão na página segura do Asaas, que processa o pagamento. O número não passa pelo ${NOME}.</p><div class="acoes">${ir("pagar/pronto", e === "recusado" ? "Tentar de novo" : "Ir para o Asaas")}${ir("pagar/pix", "Usar Pix", "texto-acao")}</div>`;
      if (e === "pix-vencido") return `${h1("Este código Pix venceu")}<p>Nada foi cobrado. Gere outro para continuar.</p>${ir("pagar/pix", "Gerar outro Pix")}`;
      return `<div class="junto">${h1("Pague com Pix")}<p><strong>${pl.preco}</strong>, plano ${pl.nome.toLowerCase()}.</p></div><ol class="pilha"><li><strong>1. Copie o código</strong><p style="margin-top:.75rem">${acao("copiar-pix", "Copiar código Pix", "botao cheio")}</p></li><li><strong>2. Cole no app do seu banco</strong><p>Escolha Pix copia e cola.</p></li><li><strong>3. Volte aqui</strong><p>O plano abre sozinho quando o pagamento cair. Pode fechar a página.</p></li></ol><details><summary><span>Está no computador? Use o QR code</span>${SETA}</summary><div class="qr">QR code de exemplo, sem valor</div></details><p>${ir("pagar/pronto", "Simular pagamento recebido (só no protótipo)", "texto-acao")}</p>`;
    },
  },
  conta: { grupo: "Conta", estados: Object.fromEntries(Object.entries(CONTAS).map(([k, c]) => [k, c.rot])), casca: () => app("conta"), html: telaConta },
  cancelar: {
    grupo: "Conta", estados: { "": "Cancelar, cartão", pix: "Cancelar, Pix" }, casca: () => app("conta"),
    html: (e) => `${h1("Cancelar a assinatura?")}<ul class="linhas"><li>Você usa o plano inteiro até <strong>12/02/2027</strong>.</li><li>${e === "pix" ? "Não geramos outro Pix." : "O cartão não é cobrado de novo."}</li><li>Depois, a conta volta para o grátis, com seu progresso salvo.</li></ul><div class="acoes">${acao("cancelar", "Cancelar assinatura", "botao perigo")}${ir("conta/" + (e === "pix" ? "pix" : "cartao"), "Manter assinatura", "botao contorno")}</div>`,
  },
  desistir: { grupo: "Conta", estados: { "": "Desistir em 7 dias" }, casca: () => app("conta"), html: () => `${h1("Desistir e receber de volta")}<p>Devolvemos <strong>R$ 29,90</strong> pelo mesmo meio de pagamento. O plano inteiro fecha agora, e seu progresso continua salvo.</p><div class="acoes">${acao("desistir", "Desistir e devolver o valor", "botao perigo")}${ir("conta/cartao", "Manter assinatura", "botao contorno")}</div>` },
  excluir: { grupo: "Conta", estados: { "": "Excluir a conta" }, casca: () => app("conta"), html: () => `${h1("Excluir sua conta?")}<p>Apagamos seus editais, planos e progresso. <strong>Não dá para desfazer.</strong> A assinatura é cancelada junto.</p><p>Alguns registros de pagamento podem precisar ser guardados por lei. O prazo ainda será definido.</p><form data-form="excluir" class="pilha"><label class="escolha"><input type="checkbox" name="certo"><span>Quero apagar tudo</span></label>${S.erroExcluir ? `<p class="erro-campo" role="alert">Marque a caixa para confirmar.</p>` : ""}<div class="acoes"><button class="botao perigo">Excluir minha conta</button>${ir("conta/gratis", "Voltar", "botao contorno")}</div></form>` },
  explorar: {
    grupo: "Direções descartadas", estados: { "hoje-b": "Hoje B: folha do dia", "conferir-b": "Conferir B: um dado por vez" },
    casca: (e) => (e === "hoje-b" ? app("hoje") : passo(2, "conferir")),
    html: (e) => e === "hoje-b"
      ? `<div class="hoje-topo">${h1("Terça, 12 de janeiro")}<p class="suave">Faltam 103 dias</p></div><p>3 tarefas, 2h</p><div class="linhas">${SEMANA[0].tarefas.map((x) => `<div style="padding:0"><label class="escolha"><input type="checkbox"><span><strong>${x.assunto}</strong><br><span class="suave pequeno">${materia(x.mat).nome}, ${tempo(x.min)}</span></span></label></div>`).join("")}</div><p class="aviso neutro">Descartada: as três tarefas têm o mesmo peso visual, e a pessoa ainda precisa decidir por onde começar.</p>`
      : `<div class="junto"><p class="suave">3 de 7</p>${h1("Matemática: 10 questões, peso 1. Está certo?")}</div>${recorte("mat")}<div class="acoes">${acao("nada", "Sim, próximo")}${acao("nada", "Corrigir", "botao contorno")}</div><p class="aviso neutro">Descartada: obriga a passar por tudo, mesmo quando só um dado falta, e esconde o conjunto. Com muitas matérias, vira toque no automático.</p>`,
  },
};
