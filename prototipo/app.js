"use strict";
const raiz = document.getElementById("raiz");
const vivo = document.getElementById("aviso-vivo");
const dialogo = document.getElementById("pagina-cheia");
let rota = ["", ""];
const $ = (s) => document.querySelector(s);
const dizer = (txt) => { vivo.textContent = ""; setTimeout(() => (vivo.textContent = txt), 60); };
const irPara = (r) => { if (location.hash === `#/${r}`) navegar(); else location.hash = `#/${r}`; };

function mapa() {
  const grupos = {};
  for (const [id, x] of Object.entries(TELAS)) (grupos[x.grupo] ??= []).push(...Object.entries(x.estados).map(([e, n]) => [e ? `${id}/${e}` : id, n]));
  return `<div class="junto">${h1("Todas as telas")}<p>Protótipo do ${NOME}. Órgão, banca, datas e plano são fictícios. O plano de exemplo é fixo: mudar dados ou horas não refaz a conta.</p></div>
  <div class="acoes">${ir("inicio", "Percorrer o fluxo")}${ir("hoje", "Ir direto para hoje", "botao contorno")}</div>
  <div class="mapa">${Object.entries(grupos).map(([g, l]) => `<section><h2>${g}</h2><ul>${l.map(([r, n]) => `<li>${ir(r, n, "")}</li>`).join("")}</ul></section>`).join("")}</div>`;
}
function casca(c, miolo, largo) {
  const itens = [["hoje", "Hoje"], ["plano", "Plano"], ["edital", "Edital"], ["conta", "Conta"]];
  const nav = c.nav ? `<nav class="nav-app" aria-label="Principal"><ul>${itens.map(([r, n]) => `<li><a href="#/${r}" ${c.nav === r ? 'aria-current="page"' : ""}><span>${n}</span></a></li>`).join("")}</ul></nav>` : "";
  return `<header class="topo"><a class="marca" href="#/${c.nav ? "hoje" : "inicio"}">${SIMBOLO}<span>${NOME}</span></a>${nav}${c.nota ? `<p class="topo-nota">${c.nota}</p>` : ""}</header><main id="conteudo" tabindex="-1" class="${largo ? "largo" : ""}">${miolo}</main>`;
}
function desenhar(foco) {
  const [id, e] = rota, x = TELAS[id];
  raiz.innerHTML = x ? casca(x.casca(e), x.html(e), x.largo) : casca({}, mapa(), true);
  const nome = x ? x.estados[e] || Object.values(x.estados)[0] : "Todas as telas";
  document.title = `${nome} | Protótipo ${NOME}`;
  if (foco) { const el = $(foco); if (el) el.focus({ preventScroll: false }); }
}
function navegar() {
  const [id = "", e = ""] = location.hash.replace(/^#\/?/, "").split("/");
  rota = [TELAS[id] ? id : "", TELAS[id]?.estados[e] ? e : ""];
  S.erroCargo = S.erroHoras = S.erroExcluir = false;
  S.pag.erro = null;
  if (dialogo.open) dialogo.close();
  TELAS[id]?.entra?.(rota[1]);
  desenhar();
  scrollTo(0, 0);
  if (navegar.jaFoi) $("#titulo")?.focus({ preventScroll: true });
  navegar.jaFoi = true;
}

function abrirPagina(chave) {
  const p = paginaDe(chave);
  let zoom = 1;
  dialogo.innerHTML = `<div class="dialogo-topo"><h2 id="pagina-titulo">Página ${p}</h2><div class="passo-hora"><button type="button" data-z="-1" aria-label="Diminuir">−</button><button type="button" data-z="1" aria-label="Aumentar">+</button><button type="button" class="botao contorno" style="width:auto;font-size:1rem" data-z="0">Fechar</button></div></div><div class="rolar" tabindex="0" role="region" aria-label="Imagem da página ${p}">${folha(chave)}</div>`;
  dialogo.onclick = (ev) => {
    const z = ev.target.closest("[data-z]")?.dataset.z;
    if (z === "0") dialogo.close();
    else if (z) { zoom = Math.min(3, Math.max(0.5, zoom + Number(z) * 0.25)); dialogo.querySelector(".rolar").style.setProperty("--zoom", zoom); }
  };
  dialogo.showModal();
}
function proximoDado(dito) {
  const c = S.conf;
  c.erros = {};
  c.aberto = pendentes()[0] ?? null;
  if (!c.aberto) c.resumo = false;
  desenhar(c.aberto ? `#item-${c.aberto} button` : "#titulo");
  dizer(dito);
}
const mexerHora = (i, d) => {
  S.horas[i] = Math.min(720, Math.max(0, S.horas[i] + d));
  $(`#saida-${i}`).textContent = S.horas[i] ? tempo(S.horas[i]) : "Folga";
  $("#total").textContent = tempo(S.horas.reduce((a, b) => a + b, 0)).replace(/^0 min$/, "0h");
};

const ACOES = {
  pular: () => $("#conteudo").focus(),
  tema: (b) => {
    const prox = { sistema: "claro", claro: "escuro", escuro: "sistema" };
    S.tema = prox[S.tema];
    document.documentElement.dataset.tema = S.tema;
    b.textContent = `Tema: ${S.tema}`;
  },
  feita: () => {
    const h = S.hoje;
    if (rota[1] === "erro-marcar" && !h.falhou) { h.falhou = true; desenhar(".lousa button"); return; }
    h.falhou = false; h.mexeu = true;
    const x = h.fila.shift();
    h.feitas.push(x);
    desenhar("#agora");
    dizer(`${x.assunto} feita. ${h.fila[0] ? `Agora: ${h.fila[0].assunto}.` : "Por hoje é só."}`);
  },
  desfazer: (b) => {
    const h = S.hoje, i = h.feitas.findIndex((x) => x.id === b.dataset.id);
    h.mexeu = true;
    h.fila.unshift(...h.feitas.splice(i, 1));
    desenhar("#agora");
    dizer("Tarefa aberta de novo.");
  },
  primeiro: (b) => {
    const h = S.hoje, i = h.fila.findIndex((x) => x.id === b.dataset.id);
    h.mexeu = true;
    h.fila.unshift(...h.fila.splice(i, 1));
    desenhar("#agora");
    scrollTo({ top: 0 });
  },
  "abrir-dado": (b) => {
    const k = b.dataset.chave;
    S.conf.erros = {};
    S.conf.aberto = S.conf.aberto === k ? null : k;
    desenhar(`#item-${k} button`);
  },
  "ir-dado": (b) => { S.conf.aberto = b.dataset.chave; S.conf.erros = {}; desenhar(b.dataset.chave === "data" ? "#f-dia" : "#f-p"); },
  "ver-pagina": (b) => abrirPagina(b.dataset.chave),
  "sem-peso": (b) => { const m = S.conf.mats.find((x) => x.id === b.dataset.id); m.p = 1; m.assumido = true; m.mudou = false; proximoDado(`${m.nome}: peso não informado, contamos como 1.`); },
  tirar: (b) => { const c = S.conf; const i = c.mats.findIndex((x) => x.id === b.dataset.id); c.tirada = [i, c.mats.splice(i, 1)[0]]; proximoDado(`${c.tirada[1].nome} saiu da lista.`); mostrarDesfazer(); },
  devolver: () => { const [i, m] = S.conf.tirada; S.conf.mats.splice(i, 0, m); desenhar(`#item-${m.id} button`); },
  "nova-materia": () => {
    const id = `nova${S.conf.mats.length}`;
    S.conf.mats.push({ id, nome: "", q: "", p: null, topicos: [], mudou: false, assumido: false });
    S.conf.aberto = id;
    S.conf.erros = {};
    desenhar("#f-nome");
  },
  "confirmar-conf": () => {
    if (pendentes().length) { S.conf.resumo = true; desenhar("#resumo-erros"); return; }
    irPara("horas");
  },
  mais: (b) => mexerHora(b.dataset.i, 30),
  menos: (b) => mexerHora(b.dataset.i, -30),
  "copiar-seg": () => { for (let i = 1; i < 5; i++) { S.horas[i] = S.horas[0]; mexerHora(i, 0); } dizer("Terça a sexta iguais a segunda."); },
  "horas-ok": () => { if (!S.horas.some(Boolean)) { S.erroHoras = true; desenhar("#mais-0"); } else irPara("dominio"); },
  "salvar-horas": () => { if (!S.horas.some(Boolean)) { S.erroHoras = true; desenhar("#mais-0"); } else irPara("plano"); },
  "copiar-pix": (b) => { b.textContent = "Código copiado"; dizer("Código Pix copiado. Neste protótipo, ele não existe."); },
  "aplicar-ret": () => { irPara("plano"); dizer("Plano atualizado. No protótipo, as datas do exemplo continuam iguais."); },
  cancelar: () => { S.assinante = false; irPara("conta/cancelada"); },
  desistir: () => { S.assinante = false; irPara("conta/estornada"); },
  baixar: () => dizer("No app, baixa um arquivo com seus dados."),
  recibos: () => dizer("No app, abre a lista de recibos e o texto das condições."),
  nada: () => {},
};
function mostrarDesfazer() {
  const p = document.createElement("div");
  p.className = "aviso neutro linha";
  p.innerHTML = `<span>${esc(S.conf.tirada[1].nome)} saiu.</span>${acao("devolver", "Desfazer", "texto-acao")}`;
  $(".conferir-grade").before(p);
}

const numero = (v) => (/^\d+([.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN);
const FORMS = {
  data: (f) => {
    const [d, m, a] = ["dia", "mes", "ano"].map((n) => Number(f.elements[n].value));
    const dt = new Date(a, m - 1, d);
    const c = S.conf;
    if (!d || !m || !a) c.erros.data = "Preencha dia, mês e ano.";
    else if (dt.getMonth() !== m - 1 || dt.getDate() !== d || a < 2000) c.erros.data = "Essa data não existe. Confira dia, mês e ano.";
    else if (dt <= new Date(2027, 0, 12)) c.erros.data = "A prova precisa ser depois de hoje.";
    else {
      const p = (n) => String(n).padStart(2, "0");
      const nova = `${p(d)}/${p(m)}/${a}`;
      c.dataMudou = nova !== c.data; c.data = nova; c.estimada = f.elements.estimada.checked;
      return proximoDado("Data salva.");
    }
    const antes = ["dia", "mes", "ano"].map((n) => f.elements[n].value);
    desenhar();
    ["dia", "mes", "ano"].forEach((n, i) => ($(`#f-${n}`).value = antes[i]));
    $("#f-dia").focus();
  },
  materia: (f) => {
    const m = S.conf.mats.find((x) => x.id === f.dataset.id), v = f.elements;
    const q = numero(v["f-q"].value), p = numero(v["f-p"].value);
    const er = {};
    if (!v["f-nome"].value.trim()) er.nome = "Informe o nome da matéria.";
    if (!(q > 0) || !Number.isInteger(q)) er.q = "Use um número inteiro, como 10.";
    if (!(p > 0)) er.p = v["f-p"].value.trim() ? "Use um número, como 2 ou 1,5." : "Informe o peso.";
    if (er.nome || er.q || er.p) {
      S.conf.erros = er;
      const antes = [v["f-nome"].value, v["f-q"].value, v["f-p"].value, v["f-t"].value];
      desenhar();
      ["f-nome", "f-q", "f-p", "f-t"].forEach((n, i) => ($(`#${n}`).value = antes[i]));
      $(er.nome ? "#f-nome" : er.q ? "#f-q" : "#f-p").focus();
      return;
    }
    Object.assign(m, { nome: v["f-nome"].value.trim(), q, p, assumido: false, mudou: true, topicos: v["f-t"].value.split("\n").map((x) => x.trim()).filter(Boolean) });
    proximoDado(`${m.nome} salva.`);
  },
  cargo: (f) => { const c = new FormData(f).get("cargo"); if (!c) { S.erroCargo = true; desenhar("#busca"); } else { S.cargo = c; irPara("lendo/cargo"); } },
  "cargo-nome": () => irPara("lendo/cargo"),
  dominio: () => irPara("plano-pronto"),
  assinar: () => { const p = S.pag; if (!p.plano || !p.meio) { p.erro = !p.plano ? "Escolha mensal ou semestral." : "Escolha Pix ou cartão."; desenhar("#resumo-erros"); } else irPara(`pagar/${p.meio}`); },
  atraso: (f) => { const n = f.querySelectorAll(":checked").length; dizer(n ? `${n} marcadas como feitas. O plano foi ajustado.` : "Nenhuma tarefa marcada."); if (n) irPara("hoje/atraso"); },
  excluir: (f) => { if (!f.elements.certo.checked) { S.erroExcluir = true; desenhar("[name=certo]"); } else irPara("inicio"); },
};
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-acao]");
  if (!b) return;
  if (b.tagName === "A") ev.preventDefault();
  ACOES[b.dataset.acao]?.(b);
});
document.addEventListener("submit", (ev) => { ev.preventDefault(); FORMS[ev.target.dataset.form]?.(ev.target); });
document.addEventListener("change", (ev) => {
  const x = ev.target;
  if (x.dataset.muda === "arquivo") irPara("lendo");
  if (x.dataset.muda === "arquivo-ret") irPara("retificacao/mudancas");
  if (x.dataset.muda === "dominio") S.dominio[x.name] = x.value;
  if (x.dataset.muda === "pag") { S.pag[x.name] = x.value; S.pag.erro = null; desenhar(`[name=${x.name}][value=${x.value}]`); }
});
document.addEventListener("input", (ev) => {
  if (ev.target.dataset.digita !== "busca") return;
  const limpo = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  let n = 0;
  document.querySelectorAll("#lista-cargos > div").forEach((d) => { const ok = limpo(d.dataset.nome).includes(limpo(ev.target.value.trim())); d.hidden = !ok; n += ok; });
  $("#sem-cargo").hidden = n > 0;
  dizer(`${n} ${n === 1 ? "cargo" : "cargos"}`);
});
window.addEventListener("hashchange", navegar);
navegar();
