/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
const T = { ter: "Terça, 12 de janeiro", qui: "Quinta, 14 de janeiro", sab: "Sábado, 16 de janeiro" };
const LONGO = [{ ...t("dir", "Princípios constitucionais da administração pública: legalidade, impessoalidade, moralidade, publicidade e eficiência; responsabilidade civil do Estado e direito de regresso", 50) }, ...SEMANA[0].tarefas.slice(1)];
const idsAte = (n) => SEMANA.slice(0, n).flatMap((d) => d.tarefas.map((x) => x.id));
const CENAS = {
  "": { dia: T.ter, i: 0, tarefas: SEMANA[0].tarefas, amanha: "Amanhã: 1h30, começando por uma revisão curta." },
  revisao: { dia: T.qui, i: 2, tarefas: SEMANA[2].tarefas, antes: idsAte(2), amanha: "Amanhã é folga." },
  atraso: { dia: T.sab, i: 4, semana: SEMANA_REFEITA, antes: idsAte(2), tarefas: SABADO_REFEITO, amanha: "Amanhã: 2h, começando por uma revisão curta.",
    nota: `<p>Quinta ficou aberta, e o plano já foi refeito. A prova continua em 25/04.</p>${ir("atraso", "Ver o que mudou", "texto-acao")}` },
  estimativa: { dia: T.ter, i: 0, tarefas: SEMANA[0].tarefas, estimada: true, amanha: "Amanhã: 1h30.", nota: `<p>A data da prova é uma estimativa sua. Quando sair a oficial, troque aqui e o plano se ajusta.</p>${ir("conferir/sem-data", "Já saiu a data oficial?", "texto-acao")}` },
  longo: { dia: T.ter, i: 0, tarefas: LONGO, amanha: "Amanhã: 1h30." },
  "erro-marcar": { dia: T.ter, i: 0, tarefas: SEMANA[0].tarefas, falha: true, amanha: "Amanhã: 1h30." },
};
const tipoDe = (x) => ({ novo: "Assunto novo", cont: "Continuação", geral: "Revisão geral" })[x.tipo] ?? `Revisão. Você estudou ${x.tipo}`;
const tamanho = (s) => (s.length > 90 ? "longo" : s.length > 45 ? "medio" : "");

function linhaTarefa(x) {
  return `<li><div><strong>${esc(x.assunto)}</strong><p class="suave pequeno">${materia(x.mat).nome}${x.tipo === "novo" ? "" : `. ${ehRevisao(x) ? "Revisão" : "Continuação"}`}</p>${acao("primeiro", `Fazer agora${so(`: ${x.assunto}`)}`, "texto-acao", `data-id="${x.id}"`)}</div>${capsulaMin(x.min, ehRevisao(x) ? "rev" : "")}</li>`;
}
const topoHoje = (dia, prova) => `<header class="hoje-topo">${h1(dia)}${prova ? `<p class="suave">${prova}</p>` : ""}</header>`;
function telaHoje(estado) {
  const fixas = {
    folga: ["Sexta, 15 de janeiro", "Prova em 25/04", "Hoje é folga", "Você marcou sexta sem estudo. Amanhã são 4h, começando por uma revisão curta.", ir("plano", "Ver a semana", "botao contorno")],
    "gratis-acabou": ["Terça, 19 de janeiro", "Prova em 25/04", "Sua primeira semana terminou", "Você estudou 13h e viu 9 assuntos. O resto do plano está pronto e abre com a assinatura. O que você fez continua salvo.", ir("assinar", "Ver planos e preços")],
    prova: ["Domingo, 25 de abril", "", "Hoje é a prova", "Nada de estudo hoje. Confira documento, local e horário no cartão de convocação.", ""],
    vazio: ["Hoje", "", "Você ainda não tem um plano", "Envie o edital do seu concurso e veja a primeira semana de estudo.", ir("enviar", "Enviar edital")],
    erro: ["Hoje", "", "Não deu para abrir seu dia", "Seu plano e seu progresso estão salvos. Confira a internet e tente de novo.", ir("hoje", "Tentar de novo")],
  };
  if (estado === "carregando") return `${topoHoje("Hoje", "")}<div class="agora" aria-busy="true"><p role="status">Abrindo seu dia</p><div class="espera-agora" aria-hidden="true"><i></i><i></i><b></b></div></div>`;
  if (fixas[estado]) {
    const [dia, prova, tit, txt, botao] = fixas[estado];
    return `${topoHoje(dia, prova)}<section class="agora fixa" aria-labelledby="agora" ${estado === "erro" ? 'role="alert"' : ""}><h2 id="agora">${tit}</h2><p>${txt}</p>${botao}</section>`;
  }
  const c = CENAS[estado] || CENAS[""];
  const { fila, feitas } = S.hoje, a = fila[0], total = fila.length + feitas.length;
  const prontas = [...(c.antes ?? []), ...feitas.map((x) => x.id)];
  const agora = a
    ? `<div class="tarefa"><p class="rotulo-agora">${ehRevisao(a) ? "Revise agora" : "Estude agora"}</p><h2 id="agora" tabindex="-1" class="${tamanho(a.assunto)}">${esc(a.assunto)}</h2><p class="meta">${capsulaMin(a.min, ehRevisao(a) ? "rev" : "")}<span><strong>${materia(a.mat).nome}</strong><br>${tipoDe(a)}</span></p></div>
      ${S.hoje.falhou ? `<p role="alert" class="falhou"><strong>Não deu para salvar.</strong> Confira a internet e toque de novo.</p>` : ""}
      <button type="button" class="botao marcar" data-acao="feita">${bolha()}<span>${S.hoje.falhou ? "Tentar de novo" : "Marcar como feita"}</span></button>`
    : `<div class="tarefa"><p class="rotulo-agora">Tudo feito</p><h2 id="agora" tabindex="-1">Por hoje é só</h2><p>${c.amanha}</p></div>`;
  return `${topoHoje(c.dia, c.estimada ? 'Prova em 25/04 <span class="selo">estimativa sua</span>' : "Prova em 25/04")}
  ${c.nota && a ? `<div class="aviso ${estado === "atraso" ? "neutro" : ""}">${c.nota}</div>` : ""}
  <div class="hoje-grade">
    <section class="agora ${S.hoje.mexeu ? "entrou" : ""}" aria-labelledby="agora">${agora}</section>
    <div class="pilha resto-dia">
      ${fila.length > 1 ? `<section><h2>Depois</h2><ul class="tarefas">${fila.slice(1).map(linhaTarefa).join("")}</ul></section>` : ""}
      ${feitas.length ? `<section><h2>Feitas, ${feitas.length} de ${total}</h2><ul class="tarefas feitas">${feitas.map((x) => `<li>${bolha("", "cheia mini")}<div><p>${esc(x.assunto)}, ${tempo(x.min)}</p></div>${acao("desfazer", `Desfazer${so(`: ${x.assunto}`)}`, "texto-acao", `data-id="${x.id}"`)}</li>`).join("")}</ul></section>` : ""}
      ${a ? `<p class="suave pequeno">São ${tempo([...fila, ...feitas].reduce((s, x) => s + x.min, 0))} hoje. O que não der tempo volta para o plano sozinho.</p>` : ""}
      ${S.assinante || !["", "revisao"].includes(estado) ? "" : `<p class="pequeno suave">Você está na semana grátis, até 18/01. ${ir("assinar", "Ver planos", "")}</p>`}
    </div>
    <section class="semana-ao-lado" aria-labelledby="sua-semana"><h2 id="sua-semana">Sua semana</h2>${mapa({ semana: c.semana, hoje: c.i, sel: c.i, prontas, leva: "plano" })}</section>
  </div>`;
}
function iniciarHoje(estado) {
  const c = CENAS[estado] || CENAS[""];
  if (estado === "terminou") S.prontas = SEMANA[0].tarefas.map((x) => x.id);
  const guarda = ["", "terminou"].includes(estado); // só o dia comum guarda o progresso entre telas
  const feita = (x) => guarda && S.prontas.includes(x.id);
  S.hoje = { guarda, fila: c.tarefas.filter((x) => !feita(x)), feitas: c.tarefas.filter(feita), falhou: false };
}
