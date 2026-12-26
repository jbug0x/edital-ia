/* global MATS, SEMANA, CENAS, MUDOU, PAPEIS, PAPEIS_DE, DIRECOES, rgb */
"use strict";

/* ---------- Estado ---------- */
const TELAS = { inicio: "Início", hoje: "Hoje", conferir: "Conferir", plano: "Plano", sistema: "Sistema" };
const conferenciaNova = () => ({ data: null, valorData: "25/04/2027", estimada: false, corrigindo: false, erroData: "", peso: null, outro: false, erroPeso: "", aberto: null, mats: {}, resumo: false });
const S = {
  dir: "linha", tela: "hoje", pal: {}, tema: {}, celular: false, opcoes: null,
  cena: "normal", feitas: {}, frente: {}, mudou: false,
  conf: conferenciaNova(), dia: 0, desvio: true, alternativa: "c",
};
try {
  const g = JSON.parse(localStorage.getItem("direcoes") || "{}");
  for (const k of ["dir", "tela", "pal", "tema", "celular"]) if (k in g) S[k] = g[k];
} catch { /* sem armazenamento, começa do zero */ }
function lerEndereco() {
  const [dir, tela, pal, tema, cena] = location.hash.slice(1).split("/");
  if (!DIRECOES[dir]) return;
  S.dir = dir;
  if (TELAS[tela]) S.tela = tela;
  if (pal) S.pal[dir] = pal === "2" ? 1 : 0;
  if (tema) S.tema[dir] = tema === "escuro" ? "escuro" : "claro";
  if (CENAS[cena]) S.cena = cena;
}
if (!DIRECOES[S.dir]) S.dir = "linha";
if (!TELAS[S.tela]) S.tela = "hoje";
lerEndereco();
const D = () => DIRECOES[S.dir];
const pal = () => S.pal[S.dir] || 0;
const tema = () => S.tema[S.dir] || D().temaPadrao;

/* ---------- Peças ---------- */
const $ = (s, p = document) => p.querySelector(s);
const tempo = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`);
const so = (x) => `<span class="so-leitor">${x}</span>`;
const svg = (d, extra = "") => `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true" ${extra}>${d}</svg>`;
const CERTO = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
const SETA = svg('<path d="M4 12h15M13 6l6 6-6 6"/>');
const ABRE = svg('<path d="M6 9l6 6 6-6"/>', 'data-abre');
const bt = (a, rot, cls = "botao", extra = "") => `<button type="button" class="${cls}" data-a="${a}" ${extra}>${rot}</button>`;
const ir = (tela, rot, cls = "botao") => bt("tela", rot, cls, `data-v="${tela}"`);
const tipoDe = (x) => (x.tipo === "novo" ? "Assunto novo" : x.tipo === "cont" ? "Continuação" : `Revisão, você estudou ${x.tipo}`);
const revisao = (x) => !["novo", "cont"].includes(x.tipo);
const h1 = (x, cls = "") => `<h1 tabindex="-1" class="${cls}">${x}</h1>`;
const marcaApp = () => `<span class="marca-app"><span class="simbolo" aria-hidden="true"></span>edital-app</span>`;

/* ---------- Dia ---------- */
function dia() {
  const c = CENAS[S.cena], feitas = S.feitas[S.cena] || [], frente = S.frente[S.cena];
  const fila = c.tarefas.filter((x) => !feitas.includes(x.id));
  const i = fila.findIndex((x) => x.id === frente);
  if (i > 0) fila.unshift(...fila.splice(i, 1));
  return { ...c, total: c.tarefas.reduce((s, x) => s + x.min, 0), feitas: feitas.map((id) => c.tarefas.find((x) => x.id === id)), agora: fila[0], depois: fila.slice(1) };
}
const fazerAgora = (x) => bt("agora", `Fazer agora${so(`: ${x.assunto}`)}`, "texto-acao", `data-id="${x.id}"`);
const desfazer = (x) => bt("desfazer", `Desfazer${so(`: ${x.assunto}`)}`, "texto-acao", `data-id="${x.id}"`);
const notaAtraso = () => S.cena !== "atraso" ? "" : `<div class="nota"><p>Quinta ficou aberta, e o plano já foi refeito. <strong>A prova continua em 25/04.</strong></p>
  ${bt("mudou", `${S.mudou ? "Esconder" : "Ver"} o que mudou`, "texto-acao", `aria-expanded="${S.mudou}"`)}
  ${S.mudou ? `<ul class="mudancas">${MUDOU.map(([a, b, c]) => `<li><span>${a}</span><span>${so("era ")}${b} ${SETA}${so(" agora ")}<strong>${c}</strong></span></li>`).join("")}</ul>` : ""}</div>`;

const NAV = [["hoje", "Hoje"], ["plano", "Plano"], ["edital", "Edital"], ["conta", "Conta"]];
const nav = (atual) => `<nav class="nav" aria-label="Principal">${NAV.map(([k, r]) => bt("nav", `<span>${r}</span>`, "", `data-v="${k}" ${k === atual ? 'aria-current="page"' : ""}`)).join("")}</nav>`;

/* ---------- Conferência ---------- */
const TRECHO = { data: "5.2. <mark>A prova objetiva será aplicada em 25 de abril de 2027, no turno da tarde.</mark>" };
function pagina(k) {
  if (k === "data") return `<figure class="pagina"><figcaption>Página 7 do edital</figcaption><blockquote><p class="apagado">5.1. As provas terão duração de quatro horas.</p><p>${TRECHO.data}</p><p class="apagado">5.3. Chegue com documento de identidade original.</p></blockquote></figure>`;
  const ids = Object.keys(MATS), i = ids.indexOf(k);
  const perto = ids.slice(Math.max(0, i - 1), i + 2);
  return `<figure class="pagina"><figcaption>Página 12 do edital</figcaption><blockquote><table><thead><tr><th scope="col">Disciplina</th><th scope="col">Questões</th><th scope="col">Peso</th></tr></thead><tbody>${perto.map((x) => { const m = MATS[x], f = (v) => (x === k ? `<mark>${v}</mark>` : v); return `<tr class="${x === k ? "" : "apagado"}"><td>${f(m.nome)}</td><td>${f(m.q)}</td><td>${m.p === null ? `<mark class="vazio">${so("em branco")}</mark>` : f(m.p)}</td></tr>`; }).join("")}</tbody></table></blockquote></figure>`;
}
const val = (k) => ({ ...MATS[k], ...(S.conf.mats[k] || {}) });
const pesoInf = () => (S.conf.peso === "sem" ? "peso não informado" : `peso ${S.conf.peso}`);
const pendencias = () => [...(S.conf.data ? [] : ["data"]), ...(S.conf.peso === null ? ["inf"] : [])];
const prontas = () => [...(S.conf.data ? ["data"] : []), ...Object.keys(MATS).filter((k) => k !== "inf" || S.conf.peso !== null)];
const nomeDado = (k) => (k === "data" ? "Data da prova" : MATS[k].nome);
function valorDado(k) {
  if (k === "data") return `${S.conf.valorData}${S.conf.estimada ? ', <span class="selo">estimativa sua</span>' : ", confirmada por você"}`;
  if (k === "inf") return `10 questões, <span class="${S.conf.peso === "sem" ? "selo" : ""}">${pesoInf()}</span>`;
  return `${val(k).q} questões, peso ${val(k).p}${S.conf.mats[k] ? ", corrigido por você" : ""}`;
}
const pg = (k) => (k === "data" ? 7 : 12);
function formData() {
  const [d, m, a] = S.conf.valorData.split("/"), e = S.conf.erroData;
  return `<form data-f="data" novalidate class="form"><fieldset><legend>Data da prova</legend><div class="lado">${[["dia", "Dia", d, 2], ["mes", "Mês", m, 2], ["ano", "Ano", a, 4]].map(([id, r, v, n]) => `<div class="campo"><label for="f-${id}">${r}</label><input id="f-${id}" name="${id}" value="${v}" inputmode="numeric" maxlength="${n}" autocomplete="off" style="--n:${n}" ${e ? 'aria-invalid="true" aria-describedby="erro-data"' : ""}></div>`).join("")}</div>${e ? `<p class="erro-campo" id="erro-data">${e}</p>` : ""}</fieldset>
  <label class="escolha"><input type="checkbox" name="estimada" ${S.conf.estimada ? "checked" : ""}> <span>É uma estimativa minha</span></label><button class="botao">Salvar data</button></form>`;
}
function acoesData() {
  return S.conf.corrigindo ? formData() : `<div class="acoes">${bt("data-ok", "Sim, é esta")}${bt("data-corrigir", "Não, corrigir", "botao contorno")}</div>`;
}
function acoesPeso() {
  const e = S.conf.erroPeso;
  if (S.conf.outro) return `<form data-f="peso" novalidate class="form"><div class="campo"><label for="f-peso">Peso de Informática</label><input id="f-peso" name="peso" inputmode="decimal" autocomplete="off" style="--n:4" ${e ? 'aria-invalid="true" aria-describedby="erro-peso"' : ""}>${e ? `<p class="erro-campo" id="erro-peso">${e}</p>` : ""}</div><div class="acoes"><button class="botao">Salvar peso</button>${bt("peso-voltar", "Voltar", "texto-acao")}</div></form>`;
  return `<div class="pesos" role="group" aria-label="Peso de Informática">${[1, 2, 3, 4].map((n) => bt("peso", `${so("Peso ")}${n}`, "peso", `data-v="${n}"`)).join("")}${bt("peso-outro", "Outro", "peso largo")}</div>
  ${bt("peso", "O edital não diz o peso", "botao contorno", 'data-v="sem"')}<p class="pequeno">Sem peso, Informática conta igual às outras matérias. O aviso continua no plano.</p>`;
}
const corpoData = () => `${pagina("data")}<p>O plano inteiro depende desta data. Por isso, só vale depois do seu sim.</p>${acoesData()}`;
const corpoPeso = () => `<p>Achamos a matéria e as 10 questões. O peso está em branco no edital.</p>${pagina("inf")}${acoesPeso()}`;
function linhaDado(k, antes = "") {
  const ab = S.conf.aberto === k;
  const edita = k === "data" ? bt("data-refazer", "Mudar a data", "botao contorno") : k === "inf" ? bt("peso-refazer", "Mudar o peso", "botao contorno")
    : `<form data-f="mat" data-k="${k}" novalidate class="form"><div class="lado"><div class="campo"><label for="f-q">Questões</label><input id="f-q" name="q" value="${val(k).q}" inputmode="numeric" autocomplete="off" style="--n:3"></div><div class="campo"><label for="f-p">Peso</label><input id="f-p" name="p" value="${val(k).p}" inputmode="decimal" autocomplete="off" style="--n:3"></div><button class="botao contorno">Salvar</button></div></form>`;
  return `<li class="dado" data-k="${k}">${antes}<div class="dado-dentro"><button type="button" class="dado-abre" data-a="abrir" data-k="${k}" aria-expanded="${ab}"><span class="dado-nome">${nomeDado(k)}</span><span class="dado-valor">${valorDado(k)}</span><span class="dado-pg">página ${pg(k)} ${ABRE}</span></button>${ab ? `<div class="dado-corpo">${pagina(k)}${edita}</div>` : ""}</div></li>`;
}
function fimConferir() {
  const p = pendencias();
  return `<div class="fim">${S.conf.resumo && p.length ? `<div class="aviso" role="alert"><p><strong>Falta ${p.length === 1 ? "uma resposta" : "duas respostas"}.</strong> ${p.map((k) => bt("ir-falta", k === "data" ? "Confirmar a data" : "Informar o peso", "texto-acao", `data-k="${k}"`)).join(" ")}</p></div>` : ""}${bt("continuar", "Continuar")}</div>`;
}
const topoConf = () => `<p class="passo">Passo 2 de 4</p>${h1("Confira o que lemos")}<p class="lead">Assistente Administrativo. Prefeitura de Exemplópolis.</p>`;

/* ---------- Página inicial: peças ---------- */
const PRECO = `<p>Grátis: o edital organizado e a primeira semana do plano.</p><p>Plano inteiro: <strong>R$&nbsp;29,90 por mês</strong> ou <strong>R$&nbsp;119,40 a cada 6 meses</strong>.</p>`;
const topoInicio = () => `<header class="topo-inicio">${marcaApp()}${bt("nav", "Já tenho conta", "texto-acao", 'data-v="conta"')}</header>`;
const enviar = () => ir("conferir", "Enviar meu edital");

/* Linha da semana em estilo de mapa. Muda de lado conforme a orientação. */
function mapaDesvio(vertical) {
  const W = vertical ? 350 : 1160, H = vertical ? 560 : 256;
  const p = (a, c) => (vertical ? `${88 + c} ${24 + a * 512}` : `${30 + a * 1090} ${96 + c}`);
  const xy = (a, c) => p(a, c).split(" ").map(Number);
  const c = vertical ? 84 : 96, r = vertical ? 0.07 : 0.05;
  const pts = [["ter 12", 0, "adm"], ["qua 13", 0.15, "por"], ["qui 14", 0.3, "dir"], ["sáb 16", 0.5, "leg"], ["dom 17", 0.65, "mat"], ["prova 25/04", 1, null]];
  const caminho = S.desvio ? `M${p(0, 0)} L${p(0.17, 0)} L${p(0.17 + r, c)} L${p(0.44, c)} L${p(0.44 + r, 0)} L${p(1, 0)}` : `M${p(0, 0)} L${p(1, 0)}`;
  const txt = ([r1, a], i) => {
    const fora = S.desvio && i === 2, [x, y] = xy(a, 0), fim = i === 5;
    const pos = vertical ? `x="${x + (S.desvio && a > 0.16 && a < 0.55 ? -34 : 30)}" y="${y + 6}" ${S.desvio && a > 0.16 && a < 0.55 ? 'text-anchor="end"' : ""}` : `x="${x}" y="${y - (fim ? 44 : 34)}" text-anchor="${i === 0 ? "start" : fim ? "end" : "middle"}" ${i === 0 ? `dx="-16"` : fim ? `dx="24"` : ""}`;
    return `<text ${pos} class="${fim ? "forte" : ""} ${fora ? "fora" : ""}">${r1}</text>`;
  };
  const [dx, dy] = xy(0.31, c);
  return `<svg class="mapa ${vertical ? "em-pe" : "deitado"}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${S.desvio ? "Quinta ficou aberta. O caminho desvia, volta para a linha no sábado e chega na prova em 25/04." : "Linha com os dias da semana, da terça até a prova em 25/04."}">
  ${S.desvio ? `<path d="M${p(0.17, 0)} L${p(0.5, 0)}" class="abandonada"/>` : ""}<path d="${caminho}" class="caminho" pathLength="1"/>
  ${pts.map(([, a, m], i) => { const [x, y] = xy(a, 0); return i === 5 ? `<rect x="${x - 22}" y="${y - 22}" width="44" height="44" rx="6" class="chegada"/>` : `<circle cx="${x}" cy="${y}" r="${S.desvio && i === 2 ? 12 : 17}" class="ponto" style="--c:var(--${m})" ${S.desvio && i === 2 ? 'data-fora=""' : ""}/>`; }).join("")}
  ${pts.map(txt).join("")}
  ${S.desvio ? `<text class="forte" ${vertical ? `x="${dx + 18}" y="${dy + 4}"` : `x="${dx}" y="${dy + 42}" text-anchor="middle"`}>${vertical ? `<tspan>o plano</tspan><tspan x="${dx + 18}" dy="24">se refaz</tspan>` : "o plano se refaz"}</text>` : ""}</svg>`;
}

/* ---------- Direção 1: Linha ---------- */
const parada = (m, extra = "") => `<span class="marco" style="--c:var(--${m})" ${extra}><span aria-hidden="true">${MATS[m].s2}</span></span>`;
const TELA = {
  linha: {
    inicio: () => `${topoInicio()}<main><section class="abre"><div>${h1("<span>Perdeu um dia?</span> <span>O caminho muda.</span> <span>A prova, não.</span>")}</div><div class="chamada"><p class="lead">Envie o PDF do edital e escolha o cargo. O plano mostra uma parada por vez, até o dia da prova.</p><div class="acoes">${enviar()}${bt("desvio", S.desvio ? "Ver a semana sem falta" : "E se eu perder a quinta?", "botao contorno")}</div></div></section>
      <div class="faixa-mapa">${mapaDesvio(false)}${mapaDesvio(true)}<p class="pequeno">Exemplo com datas fictícias.</p></div>
      <section class="trajeto"><h2>Do PDF à primeira parada</h2><ol>
      <li><h3>Envie o edital</h3><p>Um PDF, mesmo com vários cargos. Você escolhe o seu.</p></li>
      <li><h3>Confira com a página ao lado</h3><p>Cada dado mostra de onde saiu. O que o edital não diz aparece como falta.</p>${pagina("por")}</li>
      <li><h3>Siga a próxima parada</h3><p>Abra o app e veja o que estudar agora e por quanto tempo.</p></li></ol></section>
      <section class="preco"><h2>Quanto custa</h2>${PRECO}${enviar()}</section></main>`,
    hoje: () => {
      const d = dia();
      const passada = (x) => `<li class="parada passada">${parada(x.mat, 'data-feita=""')}<div class="corpo"><p><strong>${x.assunto}</strong><br><span class="suave">Feita, ${tempo(x.min)}</span></p>${desfazer(x)}</div></li>`;
      const prox = (x) => `<li class="parada">${parada(x.mat, revisao(x) ? 'data-rev=""' : "")}<div class="corpo"><p><strong>${x.assunto}</strong><br><span class="suave">${MATS[x.mat].nome}, ${tempo(x.min)}${x.tipo === "novo" ? "" : `. ${revisao(x) ? "Revisão" : "Continuação"}`}</span></p>${fazerAgora(x)}</div></li>`;
      const a = d.agora;
      return `<header class="placa"><div>${h1(d.dia)}</div><p class="destino">${SETA}<span>Prova 25/04<br><span class="menor">faltam ${d.falta} dias</span></span></p>${nav("hoje")}</header><main>${notaAtraso()}
      <ol class="rota" style="--cols:${[...d.feitas.map(() => "minmax(6.5rem, .6fr)"), ...(a ? ["minmax(20rem, 2.8fr)"] : []), ...d.depois.map(() => "minmax(7rem, 1fr)"), a ? "minmax(7.5rem, 1fr)" : "minmax(20rem, 2.8fr)"].join(" ")}">${d.feitas.map(passada).join("")}
      ${a ? `<li class="parada atual" style="--c:var(--${a.mat})">${parada(a.mat)}<div class="painel"><p class="sobre">${revisao(a) ? "Revise agora" : "Estude agora"}</p><h2 id="agora" tabindex="-1">${a.assunto}</h2><p class="meta"><strong>${tempo(a.min)}</strong> <span>${MATS[a.mat].nome}</span></p><p class="menor">${tipoDe(a)}</p>${bt("feita", "Marcar como feita")}</div></li>` : ""}
      ${d.depois.map(prox).join("")}
      <li class="parada ponto-final"><span class="marco fim" aria-hidden="true"></span><div class="corpo">${a ? `<p><strong>Fim do dia, ${tempo(d.total)}</strong><br><span class="suave">${d.amanha}</span></p>` : `<div><h2 id="agora" tabindex="-1">Por hoje é só</h2><p>${d.amanha}</p></div>`}</div></li></ol>
      <p class="pequeno suave rodape">O que não der tempo volta para o plano sozinho.</p></main>`;
    },
    conferir: () => {
      const p = pendencias();
      const falta = { data: `<li class="parada aberta">${`<span class="marco vago" aria-hidden="true">?</span>`}<div class="caixa" id="falta-data"><h3 tabindex="-1">A prova é em ${S.conf.valorData}?</h3>${corpoData()}</div></li>`,
        inf: `<li class="parada aberta">${`<span class="marco vago" aria-hidden="true">?</span>`}<div class="caixa" id="falta-inf"><h3 tabindex="-1">Qual é o peso de Informática?</h3>${corpoPeso()}</div></li>` };
      return `<header class="placa"><div>${topoConf()}</div></header><main class="dupla">${p.length ? `<section class="precisa"><h2>${p.length === 2 ? "Dois trechos precisam" : "Um trecho precisa"} de você</h2><ol class="rota so-pe">${p.map((k) => falta[k]).join("")}</ol></section>` : `<section class="precisa"><h2 tabindex="-1" id="tudo">A linha está completa</h2><p>Você já pode continuar. Toque em um dado se quiser rever.</p></section>`}
      <section><h2>Lido no edital</h2><p class="suave pequeno">Toque para ver a página e corrigir.</p><ol class="rota so-pe">${prontas().map((k) => linhaDado(k, k === "data" ? '<span class="marco fim" aria-hidden="true"></span>' : parada(k)).replace('class="dado"', 'class="dado parada"')).join("")}</ol></section>${fimConferir()}</main>`;
    },
    plano: () => {
      const s = SEMANA[S.dia];
      return `<header class="placa"><div>${h1("Semana 1")}<p>12/01 a 18/01, 13h de estudo</p></div><p class="destino">${SETA}<span>Prova 25/04<br><span class="menor">15 semanas</span></span></p>${nav("plano")}</header><main class="semana"><section><table class="rede"><caption class="so-leitor">Minutos por matéria em cada dia</caption><thead><tr><td></td>${SEMANA.map((x, i) => `<th scope="col">${bt("dia", `${so(x.dia)}<span aria-hidden="true">${x.curto}</span><span class="num">${x.data.slice(0, 2)}</span>`, "", `data-v="${i}" aria-pressed="${i === S.dia}"`)}</th>`).join("")}</tr></thead><tbody>
      ${Object.entries(MATS).map(([k, m]) => { const v = SEMANA.map((d) => d.tarefas.filter((x) => x.mat === k)); const ds = v.map((x, i) => (x.length ? i : -1)).filter((i) => i >= 0); return `<tr style="--c:var(--${k})"><th scope="row">${parada(k)}<span class="nome">${m.nome}</span></th>${v.map((x, i) => `<td class="${i === S.dia ? "sel" : ""} ${i > ds[0] && i <= ds.at(-1) ? "antes" : ""} ${i >= ds[0] && i < ds.at(-1) ? "segue" : ""}">${x.length ? `<span class="est ${x.every(revisao) ? "rev" : ""}">${x.reduce((a, b) => a + b.min, 0)}${so(x.every(revisao) ? " minutos, revisão" : " minutos")}</span>` : ""}</td>`).join("")}</tr>`; }).join("")}</tbody></table>
      <p class="legenda pequeno"><span><span class="est" aria-hidden="true"></span> estudo, em minutos</span><span><span class="est rev" aria-hidden="true"></span> revisão curta</span></p></section>
      <section class="do-dia" aria-live="polite"><h2>${s.dia}, ${s.data}</h2>${s.tarefas.length ? `<p class="suave">${tempo(s.tarefas.reduce((a, b) => a + b.min, 0))}</p><ol class="rota so-pe">${s.tarefas.map((x) => `<li class="parada">${parada(x.mat, revisao(x) ? 'data-rev=""' : "")}<div class="corpo"><p><strong>${x.assunto}</strong><br><span class="suave">${MATS[x.mat].nome}, ${tempo(x.min)}. ${revisao(x) ? "Revisão" : tipoDe(x)}</span></p></div></li>`).join("")}</ol>` : `<p>Folga. A linha passa direto por hoje.</p>`}</section>
      ${resto()}</main>`;
    },
  },

  /* ---------- Direção 2: Gabarito ---------- */
  gabarito: {
    inicio: () => `${topoInicio()}<main><section class="cartao abre"><i class="reg" aria-hidden="true"></i><p class="numero">Questão 1</p>${h1("O que eu estudo hoje?")}
      <fieldset class="alternativas"><legend class="so-leitor">Escolha uma resposta</legend>${[["a", "Abro o edital de 118 páginas e procuro."], ["b", "O assunto que eu lembrar primeiro."], ["c", "Interpretação de texto, por 40 minutos. O plano já escolheu."]].map(([k, x]) => `<label><input type="radio" name="alt" value="${k}" ${S.alternativa === k ? "checked" : ""}><span class="bolha" aria-hidden="true">${k.toUpperCase()}</span><span>${x}</span></label>`).join("")}</fieldset>
      <p class="resposta" aria-live="polite">${{ a: "Dá para fazer assim. Aqui, o edital é lido uma vez, e cada dado mostra a página de onde saiu.", b: "Dá para fazer assim. O plano só garante que nenhuma matéria fique esquecida até a prova.", c: "Você abre o app, vê uma tarefa e começa. Se um dia ficar aberto, o plano se refaz e termina na mesma data." }[S.alternativa]}</p><div class="acoes">${enviar()}</div></section>
      <section class="amostra"><div><h2>O edital já vem preenchido</h2><p>Você envia o PDF e escolhe o cargo. Depois confere matérias, pesos e a data, com a página original ao lado.</p><p>O que o edital não diz fica em branco, para você responder.</p></div><div class="cartao mini"><i class="reg" aria-hidden="true"></i>${tabelaPesos(false)}<p class="pequeno">Exemplo com dados fictícios.</p></div></section>
      <section class="preco"><h2>Quanto custa</h2><div>${PRECO}${enviar()}</div></section></main>`,
    hoje: () => {
      const d = dia(), a = d.agora;
      const linha = (x, i, feita) => `<li class="questao ${feita ? "feita" : ""}"><span class="ordem" aria-hidden="true">${i}</span><div class="corpo"><p><strong>${x.assunto}</strong><br><span class="suave">${MATS[x.mat].nome}${x.tipo === "novo" ? "" : `, ${revisao(x) ? "revisão" : "continuação"}`}</span></p>${feita ? desfazer(x) : fazerAgora(x)}</div><span class="bolha ${feita ? "cheia" : ""}">${x.min}${so(feita ? " minutos, feita" : " minutos")}</span></li>`;
      const n = d.feitas.length;
      return `<header class="barra">${marcaApp()}${nav("hoje")}</header><main>${notaAtraso()}<div class="cartao dia"><i class="reg" aria-hidden="true"></i><header class="cabeca"><div>${h1(d.dia)}</div><dl><div><dt>Prova</dt><dd>25/04</dd></div><div><dt>Faltam</dt><dd>${d.falta} dias</dd></div><div><dt>Hoje</dt><dd>${tempo(d.total)}</dd></div></dl></header>
      <section class="atual">${a ? `<p class="numero">${revisao(a) ? "Revise agora" : "Estude agora"}</p><h2 id="agora" tabindex="-1">${a.assunto}</h2><p>${MATS[a.mat].nome}. ${tipoDe(a)}.</p><button type="button" class="preencher" data-a="feita"><span class="bolha grande"><span>${a.min}<small>min</small></span><svg viewBox="0 0 100 100" aria-hidden="true"><path pathLength="1" d="M16 40 L62 12 L14 62 L82 22 L20 80 L90 38 L36 90 L92 56 L60 94"/></svg></span><span class="rotulo">Marcar como feita</span></button>` : `<p class="numero">Cartão completo</p><h2 id="agora" tabindex="-1">Por hoje é só</h2><p>${d.amanha}</p>`}</section>
      <section class="lista">${d.depois.length ? `<h2>Depois</h2><ol>${d.depois.map((x, i) => linha(x, n + i + 2, false)).join("")}</ol>` : ""}${n ? `<h2>Preenchidas</h2><ol>${d.feitas.map((x, i) => linha(x, i + 1, true)).join("")}</ol>` : ""}<p class="pequeno suave">O número na bolha são os minutos. O que não der tempo volta para o plano sozinho.</p></section></div></main>`;
    },
    conferir: () => {
      const p = pendencias();
      return `<header class="barra">${marcaApp()}</header><main><div class="cartao conf"><i class="reg" aria-hidden="true"></i><header class="cabeca"><div>${topoConf()}</div></header>
      <div class="colunas"><section class="perguntas"><h2 tabindex="-1" id="tudo">${p.length ? "Só você pode responder" : "Tudo respondido"}</h2>${p.length ? "" : "<p>Você já pode continuar.</p>"}${p.includes("data") ? `<div class="pergunta" id="falta-data"><h3 tabindex="-1">A prova é em ${S.conf.valorData}?</h3>${pagina("data")}<p>O plano inteiro depende desta data. Por isso, só vale depois do seu sim.</p>${S.conf.corrigindo ? formData() : `<div class="respostas">${bt("data-ok", '<span class="bolha" aria-hidden="true">S</span>Sim, é esta', "opcao")}${bt("data-corrigir", '<span class="bolha" aria-hidden="true">N</span>Não, corrigir', "opcao")}</div>`}</div>` : ""}
      ${p.includes("inf") ? `<div class="pergunta" id="falta-inf"><h3 tabindex="-1">Qual é o peso de Informática?</h3><p>Achamos a matéria e as 10 questões. O peso está em branco no edital.</p>${pagina("inf")}${S.conf.outro ? acoesPeso() : `<div class="respostas pesos" role="group" aria-label="Peso de Informática">${[1, 2, 3, 4, 5].map((n) => bt("peso", `<span class="bolha">${so("Peso ")}${n}</span>`, "opcao so-bolha", `data-v="${n}"`)).join("")}${bt("peso-outro", "Outro peso", "texto-acao")}</div><div class="respostas">${bt("peso", '<span class="bolha" aria-hidden="true">?</span>O edital não diz o peso', "opcao", 'data-v="sem"')}</div><p class="pequeno">Sem peso, Informática conta igual às outras matérias. O aviso continua no plano.</p>`}</div>` : ""}</section>
      <section class="preenchidas"><h2>Já veio do edital</h2><p class="pequeno suave">Toque para ver a página e corrigir.</p><ol class="dados">${prontas().map((k) => linhaDado(k, `<span class="bolha cheia" aria-hidden="true">${k === "data" ? CERTO : k === "inf" ? (S.conf.peso === "sem" ? "?" : S.conf.peso) : val(k).p}</span>`)).join("")}</ol><p class="pequeno suave">A bolha mostra o peso.</p></section></div>${fimConferir()}</div></main>`;
    },
    plano: () => `<header class="barra">${marcaApp()}${nav("plano")}</header><main><div class="cartao sem"><i class="reg" aria-hidden="true"></i><header class="cabeca"><div>${h1("Semana 1")}<p>12/01 a 18/01</p></div><dl><div><dt>Prova</dt><dd>25/04</dd></div><div><dt>Faltam</dt><dd>15 semanas</dd></div><div><dt>Semana</dt><dd>13h</dd></div></dl></header>
      <ol class="dias">${SEMANA.map((d, i) => { const ab = S.dia === i; return `<li class="${ab ? "aberto" : ""}"><button type="button" class="abre-dia" data-a="dia" data-v="${i}" aria-expanded="${ab}"><span class="quando"><strong>${so(d.dia)}<span aria-hidden="true">${d.curto}</span></strong><span>${d.data}</span></span><span class="bolhas">${d.tarefas.length ? d.tarefas.map((x) => `<span class="par ${revisao(x) ? "rev" : ""}"><span class="bolha">${x.min}</span><span class="sigla">${MATS[x.mat].s3}</span></span>`).join("") : "Folga"}</span>${ABRE}</button>${ab ? `<ul class="detalhe">${d.tarefas.map((x) => `<li><span><strong>${x.assunto}</strong><br><span class="suave">${MATS[x.mat].nome}. ${revisao(x) ? "Revisão" : tipoDe(x)}</span></span><span>${tempo(x.min)}</span></li>`).join("") || "<li>Você marcou este dia sem estudo.</li>"}</ul>` : ""}</li>`; }).join("")}</ol>
      <p class="legenda pequeno"><span><span class="bolha" aria-hidden="true">45</span> estudo, em minutos</span><span class="rev"><span class="bolha" aria-hidden="true">15</span> revisão curta</span></p></div>${resto()}</main>`,
  },

  /* ---------- Direção 3: Cartaz ---------- */
  cartaz: {
    inicio: () => `${topoInicio()}<main><section class="abre">${h1('<span style="--l:8.9">118 páginas</span> <span style="--l:6.8">de edital.</span> <span style="--l:9.4">Hoje, 40 min.</span>', "titulo")}
      <div class="resumo"><div class="folhas" role="img" aria-label="118 páginas viram uma tarefa de 40 minutos">${"<i></i>".repeat(118)}</div><div><p class="lead">Envie o PDF e escolha o cargo. O plano diz a próxima coisa a estudar, até o dia da prova.</p>${enviar()}</div></div></section>
      <section class="tira t1"><h2 class="titulo">Você confere.</h2><div><p>Cada dado mostra a página de onde saiu. O que o edital não diz aparece como falta.</p>${pagina("por")}</div></section>
      <section class="tira t2"><h2 class="titulo">O dia tem fim.</h2><div><p>As tarefas somam o tempo que você disse que tem. Terminou, acabou.</p><div class="escala" role="img" aria-label="Exemplo fictício de dia: 50, 40 e 30 minutos, 2 horas no total"><span style="flex:50">50</span><span style="flex:40">40</span><span style="flex:30">30</span></div><p class="pequeno">Exemplo fictício de um dia de 2 horas.</p></div></section>
      <section class="tira t3"><h2 class="titulo">Faltou um dia? O&nbsp;plano se refaz.</h2><div><p>As tarefas abertas entram nos próximos dias. A data da prova continua no lugar.</p></div></section>
      <section class="tira t1 preco"><h2 class="titulo">Quanto custa</h2><div>${PRECO}${enviar()}</div></section></main>`,
    hoje: () => {
      const d = dia(), a = d.agora;
      const maior = a ? Math.max(...a.assunto.split(" ").map((x) => x.length), 9) : 8;
      return `<header class="topo"><h1 tabindex="-1">${d.dia}</h1><p>Prova 25/04, faltam ${d.falta} dias</p></header>${nav("hoje")}<main>
      <section class="cartazao" style="--l:${maior}">${a ? `<p class="sobre">${revisao(a) ? "Revise agora" : "Estude agora"}</p><h2 id="agora" tabindex="-1" class="titulo">${a.assunto}</h2><p class="meta"><strong class="titulo">${tempo(a.min)}</strong><span>${MATS[a.mat].nome}<br>${tipoDe(a)}</span></p>${bt("feita", "Marcar como feita", "botao cheio")}` : `<h2 id="agora" tabindex="-1" class="titulo">Por hoje é só</h2><p class="lead">${d.amanha}</p>`}</section>
      <section class="blocos">${notaAtraso()}${d.depois.length ? `<h2 class="so-leitor">Depois</h2><ol>${d.depois.map((x) => `<li style="--m:${x.min}"><div><strong>${x.assunto}</strong><span>${MATS[x.mat].nome}${x.tipo === "novo" ? "" : `, ${revisao(x) ? "revisão" : "continuação"}`}</span>${fazerAgora(x)}</div><span class="min titulo">${x.min}${so(" minutos")}</span></li>`).join("")}</ol>` : ""}
      ${d.feitas.length ? `<h2>Feitas</h2><ul class="feitas">${d.feitas.map((x) => `<li>${CERTO}<span>${x.assunto}, ${tempo(x.min)}</span>${desfazer(x)}</li>`).join("")}</ul>` : ""}<p class="pequeno rodape">São ${tempo(d.total)} hoje. A altura de cada bloco é o tempo dele. O que não couber volta para o plano sozinho.</p></section></main>`;
    },
    conferir: () => {
      const p = pendencias(), k = p[0];
      return `<header class="topo"><h1 tabindex="-1">Confira o que lemos</h1><p>Passo 2 de 4. Assistente Administrativo</p></header><main>
      <section class="cartazao pergunta" id="falta-${k || "nada"}" style="--l:12">${k === "data" ? `<p class="sobre">Pergunta 1 de 2</p><h2 tabindex="-1" class="titulo">A prova é em ${S.conf.valorData}?</h2>${corpoData()}` : k === "inf" ? `<p class="sobre">Pergunta 2 de 2</p><h2 tabindex="-1" class="titulo">Qual é o peso de Informática?</h2>${corpoPeso()}` : `<h2 tabindex="-1" id="tudo" class="titulo">Tudo certo</h2><p>Você já pode continuar. Toque em um dado se quiser rever.</p>`}</section>
      <section class="blocos lidos"><h2>Já lemos no edital</h2><p class="pequeno">Toque para ver a página e corrigir.${p.length === 2 ? " Informática está sem peso e vem na próxima pergunta." : ""}</p><ol>${prontas().map((x) => linhaDado(x)).join("")}</ol>${fimConferir()}</section></main>`;
    },
    plano: () => {
      const s = SEMANA[S.dia];
      return `<header class="topo"><h1 tabindex="-1">Semana 1, de 12/01 a 18/01</h1><p>Prova 25/04, faltam 15 semanas</p></header>${nav("plano")}<main class="semana"><h2 class="titulo soma">13 horas em 6 dias</h2>
      <ol class="colunas">${SEMANA.map((d, i) => `<li><button type="button" data-a="dia" data-v="${i}" aria-pressed="${i === S.dia}"><span class="quando"><strong class="titulo">${so(d.dia)}<span aria-hidden="true">${d.curto}</span></strong><span>${d.data.slice(0, 2)}</span></span><span class="pilha">${d.tarefas.map((x) => `<span class="blk ${revisao(x) ? "rev" : ""}" style="--m:${x.min}"><span class="sig">${MATS[x.mat].s3}</span><span class="nome">${x.assunto}</span></span>`).join("") || '<span class="folga">Folga</span>'}</span><span class="tot">${d.tarefas.length ? tempo(d.tarefas.reduce((a, b) => a + b.min, 0)) : ""}</span></button></li>`).join("")}</ol>
      <p class="pequeno">O tamanho do bloco é o tempo. Bloco fino é revisão de 15 min. Toque em um dia.</p>
      <section class="do-dia" aria-live="polite"><h2 class="titulo">${s.dia}, ${s.data}</h2>${s.tarefas.length ? `<ul>${s.tarefas.map((x) => `<li><span><strong>${x.assunto}</strong><br>${MATS[x.mat].nome}. ${revisao(x) ? "Revisão" : tipoDe(x)}</span><span class="min titulo">${x.min}${so(" minutos")}</span></li>`).join("")}</ul>` : "<p>Folga. Você marcou este dia sem estudo.</p>"}</section>${resto()}</main>`;
    },
  },
};
const resto = () => `<section class="resto"><h2>Semanas 2 a 15</h2><p>Já estão calculadas: 178h30 de estudo, com revisão geral de 13/04 a 24/04. Abrem com a assinatura.</p>${bt("nav", "Ver planos e preços", "botao contorno", 'data-v="conta"')}</section>`;
function tabelaPesos() {
  return `<table class="tab-pesos"><thead><tr><th scope="col">Matéria</th><th scope="col">Peso</th></tr></thead><tbody>${["por", "dir", "adm", "inf"].map((k) => `<tr><th scope="row">${MATS[k].nome}</th><td>${so(MATS[k].p === null ? "não encontrado" : `peso ${MATS[k].p}`)}<span aria-hidden="true">${[1, 2, 3].map((n) => `<span class="bolha ${MATS[k].p === n ? "cheia" : ""}">${n}</span>`).join("")}</span></td></tr>`).join("")}</tbody></table>`;
}

/* ---------- Sistema visual ---------- */
const hex = (v) => `#${rgb(v).map((x) => { const c = Math.min(1, Math.max(0, x)); return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)).toString(16).padStart(2, "0"); }).join("")}`;
const EXEMPLO = {
  linha: (e) => `<div class="parada">${parada("por", e === "feita" ? 'data-feita=""' : e === "revisão" ? 'data-rev=""' : "")}<div class="corpo"><p><strong>Interpretação de texto</strong><br><span class="suave">${e === "feita" ? "Feita, 40 min" : e === "revisão" ? "Língua Portuguesa, 15 min. Revisão" : "Língua Portuguesa, 40 min"}</span></p><span class="texto-acao falsa">${e === "feita" ? "Desfazer" : "Fazer agora"}</span></div></div>`,
  gabarito: (e) => `<div class="questao ${e === "feita" ? "feita" : ""}"><span class="ordem">2</span><div class="corpo"><p><strong>Interpretação de texto</strong><br><span class="suave">Língua Portuguesa${e === "revisão" ? ", revisão" : ""}</span></p><span class="texto-acao falsa">${e === "feita" ? "Desfazer" : "Fazer agora"}</span></div><span class="bolha ${e === "feita" ? "cheia" : ""}">${e === "revisão" ? 15 : 40}</span></div>`,
  cartaz: (e) => (e === "feita" ? `<ul class="feitas"><li>${CERTO}<span>Interpretação de texto, 40 min</span><span class="texto-acao falsa">Desfazer</span></li></ul>` : `<ol><li style="--m:${e === "revisão" ? 15 : 40}"><div><strong>Interpretação de texto</strong><span>Língua Portuguesa${e === "revisão" ? ", revisão" : ""}</span><span class="texto-acao falsa">Fazer agora</span></div><span class="min titulo">${e === "revisão" ? 15 : 40}</span></li></ol>`),
};
function sistema() {
  const d = D(), p = d.paletas[pal()], papeis = [...PAPEIS, ...PAPEIS_DE[S.dir]];
  const tit = S.dir === "cartaz" ? "titulo" : "";
  return `<main class="sistema"><header>${h1(`Direção ${d.n}: ${d.nome}`, tit)}<p class="lead">${d.ideia}</p></header>
  <dl class="porques"><div><dt>Cena de uso</dt><dd>${d.cena}</dd></div><div><dt>Cor</dt><dd>${d.estrategia}</dd></div><div><dt>Clichê evitado</dt><dd>${d.cliche}</dd></div><div><dt>Risco</dt><dd>${d.risco}</dd></div></dl>
  <section><h2>Paleta ${p.nome}</h2><p>${p.nota} Cada cor mostra o claro à esquerda e o escuro à direita.</p><ul class="cores">${papeis.map(([k, n, u]) => `<li><span class="par-cor" aria-hidden="true"><i style="background:oklch(${p.claro[k]})"></i><i style="background:oklch(${p.escuro[k]})"></i></span><strong>${n}</strong><span class="uso">${u}</span>${["claro", "escuro"].map((m) => `<code>${m}: ${hex(p[m][k])}<br>oklch(${p[m][k].split(" ").map((x) => String(+(+x).toFixed(3)).replace(/^0(?=\.)/, "")).join(" ")})</code>`).join("")}</li>`).join("")}</ul></section>
  <section><h2>Tipografia</h2><p>${d.tipografia}</p><div class="escala-tipo">${({ linha: [["Título de placa", "1.75rem", 700, "Terça, 12 de janeiro"], ["Assunto de agora", "2.375rem", 700, "Concordância verbal"], ["Seção", "1.375rem", 600, "Lido no edital"]], gabarito: [["Título", "1.75rem", 800, "Terça, 12 de janeiro"], ["Assunto de agora", "2.5rem", 800, "Concordância verbal"], ["Seção", "1.25rem", 700, "Já veio do edital"]], cartaz: [["Assunto de agora", "4.5rem", 800, "Concordância verbal", 1], ["Número de bloco", "2.25rem", 800, "50 min", 1], ["Seção", "1.25rem", 700, "Já lemos no edital"]] }[S.dir]).concat([["Corpo", "1.0625rem", 400, "O que não der tempo volta para o plano sozinho."], ["Detalhe", ".9375rem", 400, "Língua Portuguesa, 40 min. Página 12"]]).map(([n, z, w, x, c]) => `<div><p class="uso">${n}: ${z.replace(/^\./, "0.").replace(".", ",")}, peso ${w}</p><p class="${c ? "titulo" : ""}" style="font-size:min(${z}, 19cqi);font-weight:${w};line-height:${parseFloat(z) > 1.5 ? 1.05 : 1.4}">${x}</p></div>`).join("")}</div><p class="uso">Fonte ${d.fonte}, licença SIL OFL 1.1, servida por nós.</p></section>
  <section><h2>Botão</h2><div class="amostras">${[["normal", ""], ["sobre", "sobre"], ["tocando", "tocando"], ["foco", "em-foco"]].map(([r, c]) => `<div><span class="botao ${c}">Marcar como feita</span><p class="uso">${r}</p></div>`).join("")}<div><span class="botao ocupado">Salvando…</span><p class="uso">salvando, ignora novo toque</p></div><div><span class="botao contorno">Não, corrigir</span><p class="uso">segundo botão</p></div><div><span class="texto-acao falsa">Desfazer</span><p class="uso">ação em texto</p></div><div><span class="botao perigo">Excluir conta</span><p class="uso">perigo</p></div></div></section>
  <section><h2>Campo</h2><div class="amostras">${[["normal", "", "2"], ["foco", "em-foco", "2"], ["erro", "", "dois"]].map(([r, c, v], i) => `<div class="campo"><label for="s-${i}">Peso</label><input id="s-${i}" class="${c}" value="${v}" style="--n:5" ${r === "erro" ? 'aria-invalid="true" aria-describedby="s-e"' : ""}>${r === "erro" ? '<p class="erro-campo" id="s-e">Escreva só o número, como 2 ou 1,5.</p>' : ""}<p class="uso">${r}</p></div>`).join("")}</div></section>
  <section><h2>Aviso</h2><div class="pilha-avisos"><div class="nota"><p>Quinta ficou aberta, e o plano já foi refeito. <strong>A prova continua em 25/04.</strong></p></div><p class="uso">mudança no plano, tom neutro</p><div class="aviso"><p><strong>Informática está sem peso.</strong> Ela conta igual às outras matérias.</p></div><p class="uso">dado que falta</p><div class="aviso falha"><p><strong>Não deu para salvar.</strong> Confira a internet e toque de novo.</p></div><p class="uso">falha</p></div></section>
  <section><h2>Linha de tarefa</h2><div class="tarefas-ex blocos rota so-pe">${["a fazer", "revisão", "feita"].map((e) => `<div>${EXEMPLO[S.dir](e)}<p class="uso">${e}</p></div>`).join("")}</div></section>
  <section><h2>Navegação</h2><div class="nav-ex">${nav("hoje").replace('aria-label="Principal"', 'aria-label="Exemplo de navegação"')}</div><p class="uso">Embaixo no celular, no topo no computador. O item atual tem forma, não só cor.</p></section>
  <section><h2>Forma e movimento</h2><dl class="porques">${d.forma.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl></section></main>`;
}

/* ---------- Ferramenta ---------- */
function ferramenta() {
  const p = D().paletas, aberta = S.opcoes ?? innerWidth >= 900;
  $("#ferramenta").innerHTML = `<p class="f-aviso"><strong>Ferramenta de comparação.</strong> Esta barra não é do app.</p>
  <div class="f-linha" role="group" aria-label="Direção">${Object.entries(DIRECOES).map(([k, d]) => bt("dir", `${d.n} ${d.nome}`, "f-b", `data-v="${k}" aria-pressed="${k === S.dir}"`)).join("")}${bt("opcoes", "Cores e tema", "f-b f-mais", `aria-expanded="${aberta}"`)}</div>
  <div class="f-linha" role="group" aria-label="Tela">${Object.entries(TELAS).map(([k, r]) => bt("tela", r, "f-b", `data-v="${k}" aria-pressed="${k === S.tela}"`)).join("")}</div>
  ${aberta ? `<div class="f-linha f-op"><span role="group" aria-label="Paleta">${p.map((x, i) => bt("pal", `<i style="background:linear-gradient(90deg,oklch(${x[tema()][{ linha: "adm", gabarito: "tinta", cartaz: "bg" }[S.dir]]}) 50%,oklch(${x[tema()][{ linha: "por", gabarito: "caneta", cartaz: "acao" }[S.dir]]}) 50%)"></i>${x.nome}`, "f-b", `data-v="${i}" aria-pressed="${i === pal()}"`)).join("")}</span><span role="group" aria-label="Tema">${["claro", "escuro"].map((x) => bt("tema", x === "claro" ? "Claro" : "Escuro", "f-b", `data-v="${x}" aria-pressed="${x === tema()}"`)).join("")}</span>${S.tela === "hoje" ? `<span role="group" aria-label="Situação do dia">${Object.entries(CENAS).map(([k, c]) => bt("cena", c.rotulo[0].toUpperCase() + c.rotulo.slice(1), "f-b", `data-v="${k}" aria-pressed="${k === S.cena}"`)).join("")}</span>` : ""}${bt("largura", "Ver como celular", "f-b f-largura", `aria-pressed="${S.celular}"`)}${bt("zerar", "Recomeçar", "f-b")}</div>` : ""}`;
}

/* ---------- Desenhar ---------- */
const app = $("#app");
let veio = "";
function desenhar(foco) {
  const d = D(), v = d.paletas[pal()][tema()];
  for (const [k, x] of Object.entries(v)) app.style.setProperty(`--${k}`, `oklch(${x})`);
  app.style.colorScheme = tema() === "escuro" ? "dark" : "light";
  app.className = `app d-${S.dir} t-${S.tela} ${tema()}`;
  $("#palco").className = S.celular ? "celular" : "";
  app.innerHTML = S.tela === "sistema" ? sistema() : TELA[S.dir][S.tela]();
  ferramenta();
  document.title = `${d.nome}, ${TELAS[S.tela]}. 3 direções, edital-app`;
  try { localStorage.setItem("direcoes", JSON.stringify({ dir: S.dir, tela: S.tela, pal: S.pal, tema: S.tema, celular: S.celular })); } catch { /* segue sem guardar */ }
  try { history.replaceState(null, "", `#${S.dir}/${S.tela}/${pal() + 1}/${tema()}${S.tela === "hoje" && S.cena !== "normal" ? `/${S.cena}` : ""}`); } catch { /* idem */ }
  const chave = `${S.dir}/${S.tela}`;
  if (veio && veio !== chave) scrollTo(0, 0);
  veio = chave;
  if (foco) (typeof foco === "string" ? $(foco) : foco())?.focus({ preventScroll: foco === "h1" });
}
const avisar = (x) => { $("#avisos").textContent = ""; setTimeout(() => { $("#avisos").textContent = x; }, 30); };
const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Ações ---------- */
const focoPendente = () => { const k = pendencias()[0]; return k ? $(`#falta-${k} :is(h2, h3)`) : $("#tudo"); };
const naBarra = (a, v) => () => $(`#ferramenta [data-a="${a}"]${v === undefined ? "" : `[data-v="${v}"]`}`);
let preenchendo = false;
const A = {
  dir: (b) => { S.dir = b.dataset.v; desenhar(naBarra("dir", S.dir)); },
  tela: (b) => { S.tela = b.dataset.v; desenhar(b.closest("#ferramenta") ? naBarra("tela", S.tela) : "h1"); },
  opcoes: (b) => { S.opcoes = b.getAttribute("aria-expanded") !== "true"; ferramenta(); naBarra("opcoes")().focus(); },
  pal: (b) => { S.pal[S.dir] = +b.dataset.v; desenhar(naBarra("pal", b.dataset.v)); },
  tema: (b) => { S.tema[S.dir] = b.dataset.v; desenhar(naBarra("tema", b.dataset.v)); },
  cena: (b) => { S.cena = b.dataset.v; desenhar(naBarra("cena", S.cena)); },
  largura: () => { S.celular = !S.celular; desenhar(naBarra("largura")); },
  zerar: () => { Object.assign(S, { feitas: {}, frente: {}, conf: conferenciaNova(), dia: 0, desvio: true, mudou: false, alternativa: "c" }); desenhar(naBarra("zerar")); avisar("Exemplo zerado."); },
  nav: (b) => { if (TELAS[b.dataset.v]) { S.tela = b.dataset.v; desenhar("h1"); } else mostrarFora(); },
  feita: (b) => {
    if (preenchendo) return;
    const x = dia().agora, fim = () => { preenchendo = false; (S.feitas[S.cena] ??= []).push(x.id); desenhar("#agora"); app.classList.add("avancou"); avisar(`${x.assunto}: feita.`); };
    if (S.dir === "gabarito" && !calmo()) { preenchendo = true; b.classList.add("preenchendo"); setTimeout(fim, 280); } else fim();
  },
  desfazer: (b) => { S.feitas[S.cena] = S.feitas[S.cena].filter((i) => i !== b.dataset.id); desenhar("#agora"); avisar("Tarefa voltou para hoje."); },
  agora: (b) => { S.frente[S.cena] = b.dataset.id; desenhar("#agora"); app.classList.add("avancou"); $("#agora").scrollIntoView({ block: "center" }); },
  mudou: () => { S.mudou = !S.mudou; desenhar('[data-a="mudou"]'); },
  dia: (b) => { const v = +b.dataset.v; S.dia = S.dir === "gabarito" && S.dia === v ? -1 : v; desenhar(`[data-a="dia"][data-v="${v}"]`); if (S.dia < 0) S.dia = 0; },
  desvio: () => { S.desvio = !S.desvio; desenhar('[data-a="desvio"]'); app.classList.add("tracando"); avisar(S.desvio ? "O plano desviou da quinta e chega na prova no mesmo dia." : "Caminho normal."); },
  abrir: (b) => { S.conf.aberto = S.conf.aberto === b.dataset.k ? null : b.dataset.k; desenhar(`.dado-abre[data-k="${b.dataset.k}"]`); },
  "data-ok": () => { S.conf.data = "ok"; S.conf.corrigindo = false; desenhar(focoPendente); avisar("Data confirmada."); },
  "data-corrigir": () => { S.conf.corrigindo = true; desenhar("#f-dia"); },
  "data-refazer": () => { S.conf.data = null; S.conf.corrigindo = true; S.conf.aberto = null; desenhar("#f-dia"); },
  peso: (b) => { S.conf.peso = b.dataset.v === "sem" ? "sem" : b.dataset.v; desenhar(focoPendente); avisar(b.dataset.v === "sem" ? "Informática conta igual às outras." : `Peso ${b.dataset.v} salvo.`); },
  "peso-outro": () => { S.conf.outro = true; desenhar("#f-peso"); },
  "peso-voltar": () => { S.conf.outro = false; S.conf.erroPeso = ""; desenhar('[data-a="peso-outro"]'); },
  "peso-refazer": () => { Object.assign(S.conf, { peso: null, outro: false, aberto: null }); desenhar("#falta-inf :is(h2, h3)"); },
  "ir-falta": (b) => { S.conf.resumo = false; desenhar(() => $(`#falta-${b.dataset.k} :is(h2, h3)`) || focoPendente()); },
  continuar: () => { if (pendencias().length) { S.conf.resumo = true; desenhar('.fim [data-a="ir-falta"]'); } else { S.tela = "hoje"; desenhar("h1"); mostrarFora("Entre Conferir e Hoje, o app pede suas horas livres. Essas telas ficaram fora da comparação."); } },
};
function mostrarFora(x = "Esta tela ficou fora da comparação.") {
  $(".f-recado")?.remove();
  $("#ferramenta").insertAdjacentHTML("beforeend", `<p class="f-recado">${x}</p>`);
  avisar(x);
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b) A[b.dataset.a](b); });
document.addEventListener("change", (e) => { if (e.target.name === "alt") { S.alternativa = e.target.value; desenhar(`[name="alt"][value="${S.alternativa}"]`); } });
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = new FormData(e.target), c = S.conf, tipo = e.target.dataset.f;
  const numero = (x) => { const n = Number(String(x).trim().replace(",", ".")); return String(x).trim() && n > 0 && n < 100 ? n : null; };
  if (tipo === "data") {
    const [d, m, a] = ["dia", "mes", "ano"].map((k) => Number(f.get(k))), x = new Date(a, m - 1, d);
    const existe = Number.isInteger(d) && a > 2000 && x.getDate() === d && x.getMonth() === m - 1;
    if (!existe || x < new Date(2027, 0, 13)) { c.erroData = existe ? "Use uma data depois de hoje." : "Essa data não existe. Confira dia, mês e ano com 4 números."; desenhar("#f-dia"); return; }
    Object.assign(c, { erroData: "", data: "ok", corrigindo: false, estimada: f.has("estimada"), valorData: [String(d).padStart(2, "0"), String(m).padStart(2, "0"), a].join("/") });
    desenhar(focoPendente); avisar("Data salva.");
  } else if (tipo === "peso") {
    const n = numero(f.get("peso"));
    if (!n) { c.erroPeso = "Escreva só o número, como 2 ou 1,5."; desenhar("#f-peso"); return; }
    Object.assign(c, { peso: String(n).replace(".", ","), erroPeso: "", outro: false }); desenhar(focoPendente); avisar("Peso salvo.");
  } else if (tipo === "mat") {
    const q = numero(f.get("q")), p = numero(f.get("p")), k = e.target.dataset.k;
    if (!q || !p) { avisar("Escreva um número maior que zero."); $(".erro-campo", e.target)?.remove(); e.target.insertAdjacentHTML("beforeend", '<p class="erro-campo" id="erro-mat">Escreva um número maior que zero.</p>'); $(!q ? "#f-q" : "#f-p").setAttribute("aria-describedby", "erro-mat"); $(!q ? "#f-q" : "#f-p").setAttribute("aria-invalid", "true"); $(!q ? "#f-q" : "#f-p").focus(); return; }
    c.mats[k] = { q, p: String(p).replace(".", ",") }; c.aberto = null; desenhar(`.dado-abre[data-k="${k}"]`); avisar("Correção salva.");
  }
});
addEventListener("hashchange", () => { lerEndereco(); desenhar(); });
desenhar();
