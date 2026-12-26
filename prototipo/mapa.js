/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
/* Mapa da semana: matéria por dia. A cápsula é o tempo, a trilha liga os dias da mesma matéria. */
function mapa({ semana = SEMANA, mats = MATERIAS, hoje = 0, sel = 0, prontas = [], leva = "" } = {}) {
  const na = mats.filter((m) => semana.some((d) => d.tarefas.some((x) => x.mat === m.id)));
  const fora = mats.filter((m) => !na.includes(m));
  const cab = semana.map((d, i) => {
    const tot = d.tarefas.reduce((a, x) => a + x.min, 0);
    const dito = `${d.dia}, ${d.data}${i === hoje ? ", hoje" : ""}, ${tot ? tempo(tot) : d.vago ? "sem tarefa" : "folga"}`;
    return `<th role="columnheader" scope="col"><button type="button" data-acao="${leva ? "dia-plano" : "dia"}" data-i="${i}" ${leva ? "" : `aria-pressed="${i === sel}"`} data-dito="${dito}">${i === hoje ? MARCA : ""}<span>${d.dia.slice(0, 3).toLowerCase()}</span> <strong>${d.data.slice(0, 2)}</strong> <span class="tot">${tot ? tempo(tot).replace(" min", "m") : d.vago ? "livre" : "folga"}</span>${so(`, ${d.dia.toLowerCase()}${i === hoje ? ", hoje" : ""}`)}</button></th>`;
  }).join("");
  const corpo = na.map((m) => {
    const dias = semana.map((d) => d.tarefas.filter((x) => x.mat === m.id));
    const cheios = dias.map((d, i) => (d.length ? i : -1)).filter((i) => i >= 0), ini = cheios[0], fim = cheios.at(-1);
    const cels = dias.map((l, i) => {
      const liga = `${i > ini && i <= fim ? "antes " : ""}${i >= ini && i < fim ? "segue" : ""}`;
      if (!l.length) return `<td role="cell" data-i="${i}" class="${liga}"></td>`;
      const rev = l.every(ehRevisao), ok = l.every((x) => prontas.includes(x.id));
      return `<td role="cell" data-i="${i}" class="${liga}">${capsula(l.reduce((a, x) => a + x.min, 0), `${rev ? "rev" : ""} ${ok ? "feita" : ""}`, `${rev ? ", revisão" : ""}${ok ? ", feita" : ""}`)}</td>`;
    }).join("");
    return `<tr role="row"><th role="rowheader" scope="row"><b aria-hidden="true">${m.sigla}</b><span>${esc(m.nome)}</span></th>${cels}</tr>`;
  }).join("");
  const legenda = [`<span>${capsula(45, "", "").replace(" minutos", "")} minutos de estudo</span>`, `<span>${capsula(15, "rev").replace(" minutos", "")} de revisão</span>`, prontas.length ? `<span>${capsula(40, "feita").replace(" minutos", "")} já feitos</span>` : "", hoje >= 0 ? `<span>${MARCA} hoje</span>` : ""].join("");
  return `<div class="mapa-caixa"><table class="mapa" role="table" style="--sel:${leva ? hoje : sel}" ${sel < 0 ? "data-sem-dia" : ""}><caption class="so-leitor">Minutos de estudo por matéria e por dia</caption><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col" class="canto">Matéria</th>${cab}</tr></thead><tbody role="rowgroup">${corpo}</tbody></table>
  <p class="legenda">${legenda}</p>${fora.length ? `<p class="suave pequeno">Sem tarefa nesta semana: ${fora.map((m) => m.nome).join(", ")}.</p>` : ""}</div>`;
}
const listaDoDia = (d, prontas = []) => d.tarefas.length
  ? `<ul class="tarefas">${d.tarefas.map((x) => { const ok = prontas.includes(x.id); return `<li><div><strong>${esc(x.assunto)}</strong><p class="suave pequeno">${esc(materia(x.mat).nome)}. ${tipoDe(x)}${ok ? ". Feita" : ""}</p></div>${capsulaMin(x.min, `${ehRevisao(x) ? "rev" : ""} ${ok ? "feita" : ""}`)}</li>`; }).join("")}</ul>`
  : `<p>${d.vago ? "As tarefas deste dia já foram para os próximos." : "Folga. Você marcou este dia sem estudo."}</p>`;
function painelDoDia({ semana, sel, hoje, prontas }) {
  const d = semana[sel], tot = d.tarefas.reduce((a, x) => a + x.min, 0);
  return `<section class="do-dia" aria-labelledby="dia-titulo"><h2 id="dia-titulo">${sel === hoje ? "Hoje, " : ""}${sel === hoje ? d.dia.toLowerCase() : d.dia}, ${d.data}</h2>${tot ? `<p class="suave">${d.tarefas.length} ${d.tarefas.length === 1 ? "tarefa" : "tarefas"}, ${tempo(tot)}${d.tarefas.every(ehRevisao) ? ". Dia só de revisão" : ""}</p>` : ""}${listaDoDia(d, prontas)}${sel === hoje && tot ? ir("hoje", "Estudar agora", "botao contorno") : ""}</section>`;
}
const carregandoMapa = () => `<div class="espera" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => `<div><i style="width:${[38, 30, 44, 26, 35][i]}%"></i><p>${Array.from({ length: 7 }, (_, j) => `<b class="${(i * 3 + j * 2) % 5 < 2 ? "" : "nada"}"></b>`).join("")}</p></div>`).join("")}</div>`;
