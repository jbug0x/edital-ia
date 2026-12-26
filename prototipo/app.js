"use strict";
const raiz = document.getElementById("raiz");
const vivo = document.getElementById("aviso-vivo");
const dialogo = document.getElementById("pagina-cheia");
let rota = ["", ""];
const $ = (s) => document.querySelector(s);
const dizer = (txt) => { vivo.textContent = ""; setTimeout(() => (vivo.textContent = txt), 60); };
/* Guarda a rota na memória. O endereço é só um extra: dentro de um Artifact ele pode estar bloqueado. */
const irPara = (r) => { try { history.pushState(null, "", `#/${r}`); } catch { /* segue sem o endereço */ } navegar(r); };
const guardar = () => { try { localStorage.setItem("prototipo", JSON.stringify({ tema: S.tema, paleta: S.paleta })); } catch { /* segue sem guardar */ } };

function mapaDeTelas() {
  const grupos = {};
  for (const [id, x] of Object.entries(TELAS)) (grupos[x.grupo] ??= []).push(...Object.entries(x.estados).map(([e, n]) => [e ? `${id}/${e}` : id, n]));
  return `<div class="junto">${h1("Todas as telas")}<p>Protótipo do ${NOME}. Órgão, banca, datas e plano são fictícios. O plano de exemplo é fixo: mudar dados ou horas não refaz a conta.</p></div>
  <div class="acoes">${ir("inicio", "Percorrer o fluxo")}${ir("hoje", "Ir direto para hoje", "botao contorno")}</div>
  <div class="indice">${Object.entries(grupos).map(([g, l]) => `<section><h2>${g}</h2><ul>${l.map(([r, n]) => `<li>${ir(r, n, "")}</li>`).join("")}</ul></section>`).join("")}</div>`;
}
function casca(c, miolo, largo, id) {
  const itens = [["hoje", "Hoje"], ["plano", "Plano"], ["edital", "Edital"], ["conta", "Conta"]];
  const nav = c.nav ? `<nav class="nav-app" aria-label="Principal"><ul>${itens.map(([r, n]) => `<li><a href="#/${r}" ${c.nav === r ? 'aria-current="page"' : ""}>${c.nav === r ? MARCA : ""}<span>${n}</span></a></li>`).join("")}</ul></nav>` : "";
  return `<header class="topo"><a class="nome-app" href="#/${c.nav ? "hoje" : "inicio"}">${SIMBOLO}<span>${NOME}</span></a>${nav}${c.nota ? `<p class="topo-nota">${c.nota}</p>` : ""}${c.entrar ? ir("entrar", "Já tenho conta", "texto-acao") : ""}</header><main id="conteudo" tabindex="-1" class="${largo ? "largo" : ""} t-${id || "telas"}">${miolo}</main>`;
}
function desenhar(foco) {
  const [id, e] = rota, x = TELAS[id];
  const html = x ? casca(x.casca(e), x.html(e), x.largo, id) : casca({}, mapaDeTelas(), true);
  raiz.innerHTML = html.replace(/R\$ (?=\d)/g, "R$$\u00a0"); // preço não quebra de linha
  const nome = x ? x.estados[e] || Object.values(x.estados)[0] : "Todas as telas";
  document.title = `${nome} | Protótipo ${NOME}`;
  if (foco) { const el = $(foco); if (el) el.focus({ preventScroll: false }); }
}
const lerRota = () => (location.hash.startsWith("#/") ? location.hash.slice(2) : "");
let jaFoi = false;
function navegar(r) {
  const [id = "", e = ""] = (r || "inicio").split("/");
  rota = [TELAS[id] ? id : "", TELAS[id]?.estados[e] ? e : ""];
  S.erroCargo = S.erroHoras = S.erroExcluir = false;
  S.pag.erro = null;
  if (dialogo.open) dialogo.close();
  TELAS[id]?.entra?.(rota[1]);
  desenhar();
  scrollTo(0, 0);
  if (jaFoi) $("#titulo")?.focus({ preventScroll: true });
  jaFoi = true;
}

function abrirPagina(chave) {
  const p = paginaDe(chave);
  let zoom = 1;
  dialogo.innerHTML = `<div class="dialogo-topo"><h2 id="pagina-titulo">Página ${p}</h2><div class="passo-hora"><button type="button" data-z="-1" aria-label="Diminuir">−</button><button type="button" data-z="1" aria-label="Aumentar">+</button><button type="button" class="botao contorno" style="width:auto;font-size:1rem" data-z="0">Fechar</button></div></div><div class="rolar" tabindex="0" role="region" aria-label="Imagem da página ${p}">${folha(chave, true)}</div>`;
  dialogo.onclick = (ev) => {
    const z = ev.target.closest("[data-z]")?.dataset.z;
    if (z === "0") dialogo.close();
    else if (z) { zoom = Math.min(3, Math.max(0.5, zoom + Number(z) * 0.25)); dialogo.querySelector(".rolar").style.setProperty("--zoom", zoom); }
  };
  dialogo.showModal();
}
function proximoDado(dito) {
  const c = S.conf, p = pendentes()[0];
  c.erros = {};
  c.outroPeso = false;
  if (!p) c.resumo = false;
  desenhar(p ? `#falta-${p} h3` : "#perguntas");
  dizer(dito);
}
const mexerHora = (i, d) => {
  S.horas[i] = Math.min(720, Math.max(0, S.horas[i] + d));
  $(`#saida-${i}`).textContent = S.horas[i] ? tempo(S.horas[i]) : "Folga";
  $("#total").textContent = tempo(S.horas.reduce((a, b) => a + b, 0)).replace(/^0 min$/, "0h");
};

const ACOES = {
  pular: () => $("#conteudo").focus(),
  tema: () => {
    S.tema = { sistema: "claro", claro: "escuro", escuro: "sistema" }[S.tema];
    guardar();
    rotulos();
  },
  paleta: () => { S.paleta = S.paleta === "azul" ? "preta" : "azul"; guardar(); rotulos(); },
  dia: (b) => { S.dia = Number(b.dataset.i); const y = scrollY; desenhar(`.mapa button[data-i="${S.dia}"]`); scrollTo(0, y); dizer(b.dataset.dito); },
  "dia-plano": (b) => { S.diaPedido = Number(b.dataset.i); irPara(rota[1] === "atraso" ? "plano/refeita" : "plano"); },
  feita: (b) => {
    const h = S.hoje;
    if (h.marcando) return; // toque duplo não marca duas
    if (rota[1] === "erro-marcar" && !h.falhou) { h.falhou = true; desenhar(".marcar"); return; }
    h.marcando = true;
    b.querySelector(".bolha").classList.add("cheia");
    setTimeout(() => {
      Object.assign(h, { falhou: false, mexeu: true, marcando: false });
      if (S.hoje !== h || !$(".marcar")) return; // a pessoa já saiu da tela
      const x = h.fila.shift();
      h.feitas.push(x);
      if (h.guarda) S.prontas.push(x.id);
      desenhar("#agora");
      dizer(`${x.assunto} feita. ${h.fila[0] ? `Agora: ${h.fila[0].assunto}.` : "Por hoje é só."}`);
    }, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 260);
  },
  desfazer: (b) => {
    const h = S.hoje, i = h.feitas.findIndex((x) => x.id === b.dataset.id);
    h.mexeu = true;
    h.fila.unshift(...h.feitas.splice(i, 1));
    if (h.guarda) S.prontas = S.prontas.filter((x) => x !== b.dataset.id);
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
  "ir-dado": (b) => { const el = $(`#falta-${b.dataset.chave} h3`); el.focus(); el.scrollIntoView(); },
  "ver-pagina": (b) => abrirPagina(b.dataset.chave),
  "data-sim": () => { Object.assign(S.conf, { dataOk: true, estimada: false }); proximoDado("Data confirmada."); },
  "data-nao": () => { S.conf.corrigindo = true; desenhar("#f-dia"); },
  "data-voltar": () => { Object.assign(S.conf, { dataOk: false, corrigindo: S.conf.estado === "sem-data" }); desenhar("#falta-data h3"); },
  peso: (b) => { const m = S.conf.mats.find((x) => x.id === b.dataset.id); Object.assign(m, { p: Number(b.dataset.v), semPeso: false, mudou: true }); proximoDado(`Peso ${m.p} em ${m.nome}.`); },
  "outro-peso": () => { S.conf.outroPeso = true; desenhar("#f-peso"); },
  "sem-peso": (b) => { const m = S.conf.mats.find((x) => x.id === b.dataset.id); m.semPeso = true; proximoDado(`${m.nome} conta igual às outras matérias.`); },
  "ret-sim": () => { Object.assign(S.ret, { ok: true, falta: false }); desenhar("#ret-data"); dizer("Data confirmada."); },
  "ret-nao": () => { S.ret.corrigindo = true; desenhar("#f-dia"); },
  "ret-voltar": () => { Object.assign(S.ret, { ok: false, corrigindo: false }); desenhar("#ret-data"); },
  tirar: (b) => { const c = S.conf, i = c.mats.findIndex((x) => x.id === b.dataset.id); c.tirada = [i, c.mats.splice(i, 1)[0]]; c.aberto = null; desenhar("[data-acao=devolver]"); dizer(`${c.tirada[1].nome} saiu da lista.`); },
  devolver: () => { const [i, m] = S.conf.tirada; S.conf.mats.splice(i, 0, m); S.conf.tirada = null; desenhar(`#item-${m.id} button`); },
  "nova-materia": () => {
    const id = `nova${S.conf.mats.length}`;
    S.conf.mats.push({ id, nome: "", q: "", p: null, topicos: [], mudou: false, semPeso: true });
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
  "aplicar-ret": () => { if (!S.ret.ok) { S.ret.falta = true; desenhar("#resumo-erros"); return; } irPara("plano"); dizer("Plano atualizado. No protótipo, as datas do exemplo continuam iguais."); },
  cancelar: () => { S.assinante = false; irPara("conta/cancelada"); },
  desistir: () => { S.assinante = false; irPara("conta/estornada"); },
  baixar: () => dizer("No app, baixa um arquivo com seus dados."),
  recibos: () => dizer("No app, abre a lista de recibos e o texto das condições."),
};
function rotulos() {
  document.documentElement.dataset.tema = S.tema;
  document.documentElement.dataset.paleta = S.paleta;
  $("[data-acao=tema]").textContent = `Tema: ${S.tema === "sistema" ? "do aparelho" : S.tema}`;
  $("[data-acao=paleta]").textContent = `Cor: ${S.paleta}`;
}

/* Lê dia, mês e ano. Devolve { valor } ou { erro }, sem apagar o que foi digitado. */
function lerData(f) {
  const [d, m, a] = ["dia", "mes", "ano"].map((n) => Number(f.elements[n].value));
  const dt = new Date(a, m - 1, d), p = (n) => String(n).padStart(2, "0");
  if (!d || !m || !a) return { erro: "Preencha dia, mês e ano." };
  if (dt.getMonth() !== m - 1 || dt.getDate() !== d || a < 2000) return { erro: "Essa data não existe. Confira dia, mês e ano." };
  if (dt <= new Date(2027, 0, 12)) return { erro: "A prova precisa ser depois de hoje." };
  return { valor: `${p(d)}/${p(m)}/${a}` };
}
function erroData(f) {
  const antes = ["dia", "mes", "ano"].map((n) => f.elements[n].value), marcada = f.elements.estimada?.checked;
  desenhar();
  ["dia", "mes", "ano"].forEach((n, i) => ($(`#f-${n}`).value = antes[i]));
  const cx = $("[name=estimada]");
  if (cx) cx.checked = marcada;
  $("#f-dia").focus();
}
const numero = (v) => (/^\d+([.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : NaN);
const FORMS = {
  data: (f) => {
    const c = S.conf, r = lerData(f);
    if (r.erro) { c.erros.data = r.erro; erroData(f); return; }
    Object.assign(c, { data: r.valor, estimada: f.elements.estimada.checked, dataOk: true });
    proximoDado("Data salva.");
  },
  "data-ret": (f) => {
    const r = lerData(f);
    if (r.erro) { S.ret.erro = r.erro; erroData(f); return; }
    Object.assign(S.ret, { data: r.valor, ok: true, erro: "", falta: false });
    desenhar("#ret-data");
    dizer("Data salva.");
  },
  peso: (f) => {
    const v = f.elements["f-peso"].value, p = numero(v), m = S.conf.mats.find((x) => x.id === f.dataset.id);
    if (!(p > 0)) { S.conf.erros.peso = v.trim() ? "Use um número, como 2 ou 1,5." : "Informe o peso."; desenhar(); $("#f-peso").value = v; $("#f-peso").focus(); return; }
    Object.assign(m, { p, semPeso: false, mudou: true });
    proximoDado("Peso salvo.");
  },
  materia: (f) => {
    const c = S.conf, m = c.mats.find((x) => x.id === f.dataset.id), v = f.elements, nomes = ["f-nome", "f-q", "f-p", "f-t"], er = {};
    const [nome, tq, tp, tops] = nomes.map((n) => v[n].value.trim());
    if (!nome) er.nome = "Informe o nome da matéria.";
    if (tq && !(numero(tq) > 0 && Number.isInteger(numero(tq)))) er.q = "Use um número inteiro, como 10.";
    if (tp && !(numero(tp) > 0)) er.p = "Use um número, como 2 ou 1,5.";
    if (er.nome || er.q || er.p) {
      const antes = nomes.map((n) => v[n].value);
      c.erros = er;
      desenhar();
      nomes.forEach((n, i) => ($(`#${n}`).value = antes[i]));
      $(er.nome ? "#f-nome" : er.q ? "#f-q" : "#f-p").focus();
      return;
    }
    Object.assign(m, { nome, q: tq ? numero(tq) : null, p: tp ? numero(tp) : null, semPeso: !tp, mudou: true, topicos: tops.split("\n").map((x) => x.trim()).filter(Boolean) });
    c.aberto = null;
    c.erros = {};
    desenhar(`#item-${m.id} button`);
    dizer(`${nome} salva.`);
  },
  cargo: (f) => { const c = new FormData(f).get("cargo"); if (!c) { S.erroCargo = true; desenhar("#busca"); } else { S.cargo = c; irPara("lendo/cargo"); } },
  "cargo-nome": () => irPara("lendo/cargo"),
  dominio: () => irPara("plano-pronto"),
  assinar: () => { const p = S.pag; if (!p.plano || !p.meio) { p.erro = !p.plano ? "Escolha mensal ou semestral." : "Escolha Pix ou cartão."; desenhar("#resumo-erros"); } else irPara(`pagar/${p.meio}`); },
  atraso: (f) => { const n = f.querySelectorAll(":checked").length; dizer(n ? `${n} marcadas como feitas. O plano foi ajustado.` : "Nenhuma tarefa marcada."); if (n) irPara("hoje/atraso"); },
  excluir: (f) => { if (!f.elements.certo.checked) { S.erroExcluir = true; desenhar("[name=certo]"); } else irPara("inicio"); },
};
document.addEventListener("click", (ev) => {
  const link = ev.target.closest('a[href^="#/"]');
  if (link) { ev.preventDefault(); irPara(link.getAttribute("href").slice(2)); return; }
  const cel = ev.target.closest(".mapa td"); // no mouse, a coluna inteira responde
  if (cel) { document.querySelector(`.mapa button[data-i="${cel.dataset.i}"]`).click(); return; }
  const b = ev.target.closest("[data-acao]");
  if (!b) return;
  if (b.tagName === "A") ev.preventDefault();
  ACOES[b.dataset.acao]?.(b);
});
document.addEventListener("submit", (ev) => { ev.preventDefault(); FORMS[ev.target.dataset.form]?.(ev.target); });
document.addEventListener("change", (ev) => {
  const x = ev.target;
  if (x.dataset.muda === "arquivo") irPara("enviar/enviando");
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
window.addEventListener("popstate", () => navegar(lerRota()));
try { Object.assign(S, JSON.parse(localStorage.getItem("prototipo")) ?? {}); } catch { /* começa no padrão */ }
rotulos();
navegar(lerRota());
