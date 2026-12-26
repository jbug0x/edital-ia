/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
const AVISO_PESO = () => `<div class="aviso"><p>O edital não informa o peso de Informática. No plano, ela conta igual às outras matérias.</p>${ir("conferir", "Informar o peso", "texto-acao")}</div>`;
const tempoPorMateria = () => `<section><h2>Onde vai o seu tempo</h2><p class="suave pequeno">Mais horas para o que vale mais pontos e você conhece menos.</p><ul class="tempo-materias">${[...MATERIAS].sort((a, b) => b.horas - a.horas).map((m) => `<li><div class="linha"><strong>${m.nome}</strong><span class="num">${tempo(m.horas * 60)}</span></div><p class="suave pequeno">${m.questoes} questões, ${m.peso ? `peso ${m.peso}` : "peso não informado"}. ${m.dominio}</p><div class="barra fina" aria-hidden="true"><i style="width:${(m.horas / 57) * 100}%"></i></div></li>`).join("")}<li><div class="linha"><strong>Revisão geral, 13/04 a 24/04</strong><span class="num">22h30</span></div><div class="barra fina" aria-hidden="true"><i style="width:${(22.5 / 57) * 100}%"></i></div></li></ul></section>`;
const resumoSemana = (s) => (s.revisao ? "Revisão geral" : [...new Set(s.assuntos.map((a) => a[0]))].join(", "));
const semanasFechadas = (cls = "") => `<section class="junto"><h2>Semanas 2 a 15</h2><p>Já estão calculadas: 178h30 de estudo, com revisão geral de 13/04 a 24/04. Abrem com a assinatura, por R$ 29,90 ao mês ou R$ 119,40 a cada 6 meses.</p><p class="respiro">${ir("assinar", "Ver planos e preços", `botao ${cls}`)}</p></section>`;
const CASOS = {
  "": { titulo: "Semana 1 de 15", datas: "12/01 a 18/01, 13h", hoje: 0 },
  revisao: { titulo: "Semana 14 de 15", datas: "13/04 a 19/04, 13h. Revisão geral", hoje: 0, semana: SEMANA_REVISAO },
  muitas: { titulo: "Semana 1 de 15", datas: "12/01 a 18/01, 19h", hoje: 0, semana: SEMANA_14, mats: MATS14 },
  refeita: { titulo: "Semana 1 de 15", datas: "12/01 a 18/01. Refeita hoje", hoje: 4, semana: SEMANA_REFEITA, prontas: () => idsAte(2) },
};
const casoDoPlano = (estado) => ({ semana: SEMANA, mats: MATERIAS, prontas: () => S.prontas, ...(CASOS[estado] ?? CASOS[""]) });
const semanaCompleta = (c, sel) => `<div class="semana-grade">${mapa({ semana: c.semana, mats: c.mats, hoje: c.hoje, sel, prontas: c.prontas() })}${painelDoDia({ semana: c.semana, sel, hoje: c.hoje, prontas: c.prontas() })}</div>`;
function telaPlano(estado) {
  const topo = (c) => `<header class="hoje-topo">${h1(c.titulo)}<p class="suave">${c.datas}. Prova em <strong>25/04/2027</strong></p></header>`;
  if (estado === "carregando") return `${topo(CASOS[""])}<p role="status">Abrindo sua semana</p>${carregandoMapa()}`;
  if (estado === "erro") return `${h1("Semana 1 de 15")}<div class="aviso erro" role="alert"><h2>Não deu para abrir sua semana</h2><p>Seu plano está salvo. Confira a internet e tente de novo.</p>${ir("plano", "Tentar de novo", "botao contorno")}</div>`;
  const c = casoDoPlano(estado), inteiro = estado === "inteiro" || (estado === "" && S.assinante);
  if (["revisao", "muitas", "refeita"].includes(estado)) return `${topo(c)}${estado === "muitas" ? `<div class="aviso"><p>O edital não informa pesos. No plano, todas as matérias contam igual.</p></div>` : ""}${semanaCompleta(c, S.dia)}`;
  return `${topo(c)}${semanaCompleta(c, S.dia)}
  <div class="duas"><div class="pilha">${inteiro ? `<section><h2>Próximas semanas</h2><ul class="linhas">${SEMANAS.map((s) => `<li><details><summary><span><strong>Semana ${s.n}</strong> <span class="suave num">${s.datas.join(" a ")}</span><br><span class="pequeno suave">${resumoSemana(s)}, ${tempo(s.min)}</span></span>${SETA}</summary><div class="dentro">${s.revisao ? "<p>Volta a todas as matérias, sem assunto novo.</p>" : `<p class="suave pequeno">Assuntos novos, além das revisões:</p><ul>${s.assuntos.map((a) => `<li>${a[1]} <span class="suave">(${a[0]})</span></li>`).join("")}</ul>`}${s.n === 14 ? ir("plano/revisao", "Ver o mapa desta semana", "texto-acao") : ""}</div></details></li>`).join("")}</ul></section>` : semanasFechadas("contorno")}${AVISO_PESO()}</div>
  <div class="pilha">${tempoPorMateria()}<p>${ir("horas/editar", "Mudar minhas horas", "texto-acao")}</p></div></div>`;
}
const telaPlanoPronto = () => `<div class="junto">${h1("Cabe tudo até 25/04")}<p>São 40 assuntos em 191h30, com revisão geral nos últimos 12 dias. A primeira semana é grátis.</p></div><div class="acoes">${ir("hoje", "Começar por hoje")}${ir("edital", "Ver o edital organizado", "texto-acao")}</div>
  ${semanaCompleta(casoDoPlano(""), S.dia)}<div class="duas"><div class="pilha">${semanasFechadas("contorno")}${AVISO_PESO()}</div>${tempoPorMateria()}</div>`;
