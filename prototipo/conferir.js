/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
function iniciarConf(estado) {
  const semPesos = estado === "sem-pesos";
  S.conf = {
    estado, semPesos,
    data: estado === "sem-data" ? null : "25/04/2027",
    dataOk: false, estimada: false, corrigindo: estado === "sem-data",
    mats: (semPesos ? MATS14 : MATERIAS).map((m) => ({ id: m.id, nome: m.nome, q: m.questoes, p: m.peso, topicos: [...m.topicos], mudou: false, semPeso: semPesos })),
    aberto: null, outroPeso: false, erros: {}, resumo: false,
  };
}
const pendentes = () => [...(S.conf.dataOk ? [] : ["data"]), ...S.conf.mats.filter((m) => m.p === null && !m.semPeso).map((m) => m.id)];
const campo = (id, rot, valor, erro, extra = "") => `<div class="campo" ${erro ? "data-erro" : ""}><label for="${id}">${rot}</label><input id="${id}" name="${id}" value="${esc(valor ?? "")}" autocomplete="off" ${erro ? `aria-invalid="true" aria-describedby="${id}-erro"` : ""} ${extra}>${erro ? `<p class="erro-campo" id="${id}-erro">${erro}</p>` : ""}</div>`;
function origem(chave) {
  if (chave.startsWith("nova")) return `<p>Matéria incluída por você. Ela não tem página de origem.</p>`;
  const p = paginaDe(chave);
  if (S.conf.estado === "sem-imagens") return `<div class="junto"><p class="pequeno suave">No edital, página ${p}:</p><blockquote class="trecho"><mark>${trechoDe(chave)}</mark></blockquote><p class="pequeno suave">A imagem foi apagada depois de 7 dias. Abra a página ${p} no seu PDF.</p></div>`;
  return `<div>${recorte(chave)}${acao("ver-pagina", `Ver a página ${p} inteira`, "texto-acao", `data-chave="${chave}"`)}</div>`;
}
const resposta = (nome, letra, txt, extra = "") => `<button type="button" class="resposta" data-acao="${nome}" ${extra}>${bolha(letra)}<span>${txt}</span></button>`;
function formData({ valor = "", erro = "", estimada = false, nome = "data", legenda = "Data da prova", podeEstimar = true } = {}) {
  const [d = "", me = "", a = ""] = valor.split("/");
  return `<form data-form="${nome}" novalidate class="pilha"><fieldset class="campo" ${erro ? "data-erro" : ""}><legend>${legenda}</legend><p class="dica" id="dica-data">Por exemplo, 25 4 2027</p>
    <div class="data-campos">${[["dia", "Dia", d, 2], ["mes", "Mês", me, 2], ["ano", "Ano", a, 4]].map(([id, r, v, n]) => `<div><label for="f-${id}">${r}</label><input id="f-${id}" name="${id}" value="${v}" inputmode="numeric" maxlength="${n}" autocomplete="off" aria-describedby="dica-data${erro ? " erro-data" : ""}" ${erro ? 'aria-invalid="true"' : ""} ${id === "ano" ? "data-ano" : ""}></div>`).join("")}</div>${erro ? `<p class="erro-campo" id="erro-data">${erro}</p>` : ""}</fieldset>
    ${podeEstimar ? `<label class="escolha caixa"><input type="checkbox" name="estimada" ${estimada ? "checked" : ""}><span>É uma estimativa minha<br><span class="suave pequeno">Fica marcada assim no plano, até sair a data oficial.</span></span></label>` : ""}
    <button class="botao">Usar esta data</button></form>`;
}
function perguntaData() {
  const c = S.conf, semData = c.estado === "sem-data";
  return `<section class="pergunta" id="falta-data"><h3 tabindex="-1">${semData ? "Que data vamos usar para a prova?" : `A prova é em ${c.data}?`}</h3>
  ${semData ? `<p>Procuramos nas ${EDITAL.paginas} páginas e não achamos a data. Muitas vezes ela sai depois, em outro aviso.</p>` : origem("data")}
  <p>O plano termina nessa data. Por isso ela só vale depois do seu sim.</p>
  ${c.corrigindo ? formData({ valor: semData ? "" : c.data, erro: c.erros.data, estimada: semData, legenda: semData ? "Sua data" : "Data certa" }) : `<div class="respostas">${resposta("data-sim", "S", "Sim, é esta")}${resposta("data-nao", "N", "Não, corrigir")}</div>`}</section>`;
}
function perguntaPeso(m) {
  const c = S.conf;
  return `<section class="pergunta" id="falta-${m.id}"><h3 tabindex="-1">Qual é o peso de ${esc(m.nome)}?</h3><p>Achamos a matéria e as ${m.q} questões. O peso está em branco.</p>${origem(m.id)}
  ${c.outroPeso ? `<form data-form="peso" data-id="${m.id}" novalidate class="pilha">${campo("f-peso", "Peso", "", c.erros.peso, 'class="curto" inputmode="decimal"')}<button class="botao">Usar este peso</button></form>` : `<div class="respostas pesos" role="group" aria-label="Peso de ${esc(m.nome)}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="resposta" data-acao="peso" data-id="${m.id}" data-v="${n}" aria-label="Peso ${n}">${bolha(n)}</button>`).join("")}${acao("outro-peso", "Outro peso", "texto-acao")}</div>`}
  ${acao("sem-peso", "O edital não diz o peso", "botao contorno", `data-id="${m.id}"`)}<p class="pequeno suave">Sem peso, ${esc(m.nome)} conta igual às outras matérias, e o plano avisa.</p></section>`;
}
const pesoDito = (m) => (m.p !== null ? `peso ${String(m.p).replace(".", ",")}` : "peso não informado");
const questoesDitas = (m) => (m.q ? `${m.q} questões` : "questões não informadas");
function itemConf(m) {
  const c = S.conf, aberto = c.aberto === m.id, nova = m.id.startsWith("nova");
  const corpo = !aberto ? "" : `<div class="dado-corpo">${origem(m.id)}
    <form data-form="materia" data-id="${m.id}" novalidate class="pilha">${campo("f-nome", "Matéria", m.nome, c.erros.nome)}
    <div class="campos-lado">${campo("f-q", "Questões", m.q, c.erros.q, 'class="curto" inputmode="numeric"')}${campo("f-p", "Peso", m.p === null ? "" : String(m.p).replace(".", ","), c.erros.p, 'class="curto" inputmode="decimal"')}</div><p class="pequeno suave">Se o edital não disser, deixe em branco.</p>
    <details><summary><span>${nova ? "Assuntos" : `${m.topicos.length} assuntos lidos na página ${materia(m.id).pagTopicos}`}</span>${SETA}</summary><div class="campo"><label for="f-t">Assuntos, um por linha</label><textarea id="f-t" name="f-t" rows="${m.topicos.length + 1}">${esc(m.topicos.join("\n"))}</textarea></div></details>
    <div class="acoes"><button class="botao">Salvar</button>${acao("tirar", "Tirar esta matéria", "texto-acao", `data-id="${m.id}"`)}</div></form></div>`;
  return `<li id="item-${m.id}"><button type="button" class="dado-botao" data-acao="abrir-dado" data-chave="${m.id}" aria-expanded="${aberto}"><span><strong>${esc(m.nome) || "Nova matéria"}</strong><br><span class="suave pequeno">${nova && !m.nome ? "Preencha os dados" : m.q || m.p !== null ? `${questoesDitas(m)}, ${pesoDito(m)}` : `${m.topicos.length} assuntos`}${m.mudou ? ". Corrigido por você" : ""}</span></span>${SETA}</button>${corpo}</li>`;
}
function telaConferir() {
  const c = S.conf, faltam = pendentes(), certas = c.mats.filter((m) => !faltam.includes(m.id));
  const semPeso = certas.filter((m) => m.p === null && !m.id.startsWith("nova"));
  return `<div class="junto">${h1("Confira o que lemos")}<p>${EDITAL.cargo}, ${EDITAL.orgao}.</p></div>
  ${c.estado === "sem-imagens" ? `<div class="aviso neutro"><p>Passaram mais de 7 dias, e apagamos as imagens das páginas. Os dados e os números das páginas continuam aqui.</p></div>` : ""}
  ${c.resumo && faltam.length ? `<div class="aviso erro" role="alert" tabindex="-1" id="resumo-erros"><h2>Falta ${faltam.length === 1 ? "uma resposta" : `${faltam.length} respostas`}</h2><ul>${faltam.map((x) => `<li>${acao("ir-dado", x === "data" ? "Confirme a data da prova" : `Informe o peso de ${esc(c.mats.find((m) => m.id === x).nome)}`, "texto-acao", `data-chave="${x}"`)}</li>`).join("")}</ul></div>` : ""}
  <div class="conferir-grade"><div class="perguntas" tabindex="-1" id="perguntas"><h2>${faltam.length ? "Só você pode responder" : "Tudo respondido"}</h2>
  ${faltam.map((x) => (x === "data" ? perguntaData() : perguntaPeso(c.mats.find((m) => m.id === x)))).join("")}
  ${c.dataOk ? `<div class="respondida">${bolha("", "cheia mini")}<p>Prova em <strong>${c.data}</strong> ${c.estimada ? '<span class="selo">estimativa sua</span>' : '<span class="suave">confirmada por você</span>'}</p>${acao("data-voltar", "Mudar", "texto-acao")}</div>` : ""}</div>
  <section><h2>Já veio do edital</h2><p class="suave pequeno">${c.mats.length} matérias. Toque para ver a página e corrigir.</p>
  ${semPeso.length ? `<div class="aviso"><p>${semPeso.length === c.mats.length ? "O edital não informa questões nem pesos por matéria. No plano, todas as matérias contam igual." : `O edital não informa o peso de ${semPeso.map((m) => esc(m.nome)).join(", ")}. No plano, conta igual às outras.`}</p></div>` : ""}
  ${c.tirada ? `<div class="aviso neutro linha"><span>${esc(c.tirada[1].nome) || "A matéria"} saiu.</span>${acao("devolver", "Desfazer", "texto-acao")}</div>` : ""}
  <ul class="linhas">${certas.map(itemConf).join("")}</ul>${acao("nova-materia", "Falta uma matéria? Adicionar", "texto-acao")}</section></div>
  <div class="fim-conferir">${acao("confirmar-conf", faltam.length ? "Continuar" : "Está tudo certo", `botao cheio ${faltam.length ? "contorno" : ""}`)}</div>`;
}
