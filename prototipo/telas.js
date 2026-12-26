/* eslint-disable @typescript-eslint/no-unused-vars -- scripts clássicos: um arquivo usa o que o outro declara */
"use strict";
/* ---------- Assinatura ---------- */
function telaAssinar() {
  const p = S.pag, pl = PLANOS[p.plano];
  const opc = (grupo, v, corpo) => `<label class="escolha opcao"><input type="radio" class="bolha-campo" name="${grupo}" value="${v}" data-muda="pag" ${p[grupo] === v ? "checked" : ""}><span>${corpo}</span></label>`;
  return `<div class="junto">${h1("Assine para abrir o plano inteiro")}<p>Todas as semanas até a prova, plano refeito sempre que precisar e até 2 editais novos por mês.</p></div>
  ${p.erro ? `<div class="aviso erro" role="alert" tabindex="-1" id="resumo-erros"><h2>Falta escolher</h2><p>${p.erro}</p></div>` : ""}
  <form data-form="assinar" novalidate class="pilha">
  <fieldset><legend class="rotulo">Período</legend>${Object.entries(PLANOS).map(([k, x]) => opc("plano", k, `<strong>${x.nome}</strong><br><span class="preco">${x.preco}</span> ${x.periodo}<br><span class="suave pequeno">${x.nota}</span>`)).join("")}</fieldset>
  <fieldset><legend class="rotulo">Como pagar</legend>${opc("meio", "pix", `<strong>Pix</strong><br><span class="suave pequeno">Sem cobrança automática. Antes de vencer, avisamos e você decide se paga o próximo período.</span>`)}${opc("meio", "cartao", `<strong>Cartão de crédito</strong><br><span class="suave pequeno">Renova sozinho até você cancelar.</span>`)}</fieldset>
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
  <section class="pilha"><h2>Assinatura</h2>${dl(c.linhas)}<div class="acoes">${c.acoes}</div>
  ${["cartao", "pix", "cancelada"].includes(estado) || S.assinante ? acao("recibos", "Recibos e condições da assinatura", "texto-acao") : ""}
  ${c.sete ? `<p class="pequeno">Você assinou em 12/01. Até 19/01, pode ${ir("desistir", "desistir e receber o valor de volta", "")}.</p>` : ""}</section>
  <section><h2>Seus dados</h2>${dl([["E-mail", "voce@exemplo.com"]])}<div class="acoes">${acao("baixar", "Baixar meus dados", "texto-acao")}${ir("excluir", "Excluir minha conta", "texto-acao")}${ir("inicio", "Sair", "texto-acao")}</div></section>`;
}

/* ---------- Registro de telas ---------- */
const app = (atual, nota = "") => ({ nav: atual, nota });
const TELAS = {
  inicio: {
    grupo: "Entrada", largo: true, estados: { "": "Página inicial" }, casca: () => ({ entrar: true }), entra: () => { S.dia = 0; },
    html: () => `<section class="abre"><div class="abre-texto">${h1("O edital vira um plano, dia por dia, até a prova")}<p class="lead">Envie o PDF, escolha o cargo e diga quanto tempo tem. Depois é só abrir e ver o que estudar.</p><div class="acoes">${ir("entrar", "Enviar meu edital")}</div><p class="suave pequeno">Grátis: o edital organizado e a primeira semana.</p></div>
    <div class="abre-lado"><div class="abre-mapa">${mapa({ hoje: 0, sel: S.dia })}<p class="suave pequeno">Exemplo com dados fictícios. Toque em um dia.</p></div>${painelDoDia({ semana: SEMANA, sel: S.dia, hoje: -1, prontas: [] })}</div></section>
    <section class="conta-como"><div><h2>Você confere antes</h2><p>Cada matéria, peso e data mostra a página do edital de onde saiu. O que o edital não diz aparece como falta, para você responder.</p></div><div class="mostra">${recorte("data")}<p class="mostra-resposta" aria-hidden="true">${bolha("", "cheia mini")}<span>Prova em 25/04/2027, confirmada por você</span></p></div></section>
    <section class="conta-como"><div><h2>Faltou um dia? O plano se refaz</h2><p>As tarefas abertas entram nos próximos dias, dentro do tempo que você tem. A data da prova não muda.</p></div><ul class="mostra tarefas"><li><div><strong>Concordância verbal</strong><p class="suave pequeno">era quinta, agora sábado</p></div>${capsulaMin(45)}</li><li><div><strong>Porcentagem</strong><p class="suave pequeno">era sábado, agora domingo</p></div>${capsulaMin(30)}</li></ul></section>
    <section class="conta-como"><div><h2>Quanto custa</h2><p>O edital organizado e a primeira semana são grátis. Você só assina se quiser o plano inteiro.</p></div><div class="mostra pilha"><dl class="linhas"><div><dt>Por mês</dt><dd><strong>R$ 29,90</strong></dd></div><div><dt>A cada 6 meses</dt><dd><strong>R$ 119,40</strong><br><span class="suave pequeno">Equivale a R$ 19,90 por mês</span></dd></div></dl><p class="pequeno">Pix ou cartão. Você cancela sozinho, em Conta.</p>${ir("entrar", "Enviar meu edital")}</div></section>`,
  },
  entrar: { grupo: "Entrada", estados: { "": "Entrar (só o passo)" }, casca: () => ({}), html: () => `${h1("Entre para guardar seu plano")}<p>A leitura do edital pode demorar. Com a conta, você sai e volta sem perder nada.</p><div class="aviso neutro"><p>O jeito de entrar ainda não foi decidido. Esta tela só marca o lugar dele no fluxo.</p></div>${ir("enviar", "Entrar (exemplo)")}` },
  enviar: {
    grupo: "Enviar o edital",
    estados: { "": "Enviar PDF", enviando: "Enviando o PDF", ...Object.fromEntries(Object.entries(ERROS_PDF).map(([k, e]) => [k, `Erro: ${e.rotulo.toLowerCase().replace("pdf", "PDF")}`])), limite: "Edital grátis já usado", "limite-mes": "2 editais do mês já usados" },
    casca: () => passo(1, "enviar"),
    html: (e) => {
      if (e === "limite") return `${h1("Você já usou seu edital grátis")}<p>A conta grátis organiza 1 edital. Com a assinatura, são até 2 novos por mês.</p><div class="acoes">${ir("assinar", "Ver planos e preços")}${ir("edital", "Voltar ao meu edital", "texto-acao")}</div>`;
      if (e === "limite-mes") return `${h1("Você já enviou 2 editais neste mês")}<p>Dá para enviar outro a partir de 12/02. Os planos que você já tem continuam funcionando.</p>${ir("hoje", "Voltar para hoje")}`;
      if (e === "enviando") return `${h1("Enviando o edital")}<div class="junto"><p><strong class="num">12 de 38 MB</strong></p><div class="barra" role="progressbar" aria-label="Envio do arquivo" aria-valuemin="0" aria-valuemax="38" aria-valuenow="12"><i style="width:32%"></i></div></div><p>Deixe esta página aberta até o envio terminar. Depois, pode fechar.</p><div class="acoes">${ir("lendo", "Pular a espera (só no protótipo)", "botao contorno")}${ir("enviar", "Cancelar o envio", "texto-acao")}</div>`;
      const er = ERROS_PDF[e];
      return `<div class="junto">${h1("Envie o edital")}<p>O PDF do edital de abertura, como a banca publicou. Pode ser escaneado.</p></div>
      ${er ? `<div class="aviso erro" role="alert"><h2>${er.titulo}</h2><p>${er.texto}</p></div>` : ""}
      <div class="soltar" id="soltar"><input type="file" id="arquivo" accept="application/pdf,.pdf" data-muda="arquivo" aria-describedby="limites"><p><label for="arquivo" class="botao">${er ? "Escolher outro PDF" : "Escolher o PDF"}</label></p><p class="suave pequeno" id="limites">Até 50 MB e 300 páginas</p></div>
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
      if (e === "fila") return `${h1("Seu edital está na fila")}<p>Lemos um edital por vez. O seu começa sozinho, sem precisar enviar de novo.</p><p><strong>Pode fechar esta página.</strong> É só voltar depois.</p>${ir("lendo", "Pular a espera (só no protótipo)", "botao contorno")}`;
      const cargo = e === "cargo", scan = e === "escaneado", lidas = scan ? 9 : 42;
      const linha = (est, txt) => `<li class="${est}">${est === "atual" ? MARCA : ""}<span>${txt}</span><span class="suave pequeno">${{ ok: "pronto", atual: "agora" }[est] ?? "depois"}</span></li>`;
      return `${h1(cargo ? "Buscando as matérias do seu cargo" : "Lendo seu edital")}
      ${cargo ? "" : `<div class="junto"><p><strong class="num">Página ${lidas} de ${EDITAL.paginas}</strong></p><div class="barra" role="progressbar" aria-label="Páginas lidas" aria-valuemin="0" aria-valuemax="${EDITAL.paginas}" aria-valuenow="${lidas}"><i style="width:${(lidas / EDITAL.paginas) * 100}%"></i></div></div>`}
      ${scan ? `<p>As páginas são imagens, então a leitura é mais lenta e pode errar mais. Vale conferir com calma depois.</p>` : ""}
      <ol class="passos">${linha("ok", "Abrir o arquivo")}${linha(cargo ? "ok" : "atual", "Ler as páginas")}${cargo ? linha("ok", "Achar os cargos") + linha("atual", "Achar matérias, pesos e assuntos") : linha("", "Achar os cargos e a data da prova")}</ol>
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
      <fieldset><legend class="so-leitor">Cargos</legend><div class="escolhas" id="lista-cargos">${CARGOS.map((c) => `<div data-nome="${c.nome}"><label class="escolha"><input type="radio" class="bolha-campo" name="cargo" value="${c.nome}" ${S.cargo === c.nome ? "checked" : ""}><span><strong>${c.nome}</strong><br><span class="suave pequeno">${c.nivel}, ${c.vagas} vagas</span></span></label></div>`).join("")}</div><p id="sem-cargo" hidden>Nenhum cargo com esse nome.</p></fieldset>
      <p>${ir("cargo/nao-achei", "Não achei meu cargo", "texto-acao")}</p><div class="fixo"><button class="botao cheio">Usar este cargo</button></div></form>`,
  },
  conferir: { grupo: "Escolher e conferir", largo: true, estados: { "": "Conferir, falta data e um peso", "sem-data": "Prova sem data, com estimativa", "sem-pesos": "Edital sem pesos, 14 matérias", "sem-imagens": "Voltou depois de 7 dias" }, casca: () => passo(2, "conferir"), entra: iniciarConf, html: telaConferir },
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
    html: () => `<div class="junto">${h1("Quanto você já sabe de cada matéria?")}<p>Vai mais tempo para o que você conhece menos. Não há resposta certa, e dá para mudar depois. O que ficar em branco conta como “nunca estudei”.</p></div>
    <form data-form="dominio" class="pilha"><div class="dominios">${MATERIAS.map((m) => `<fieldset><legend>${m.nome}</legend><div class="niveis">${NIVEIS.map((n) => `<label><input type="radio" class="bolha-campo" name="${m.id}" value="${n}" data-muda="dominio" ${S.dominio[m.id] === n ? "checked" : ""}><span>${n}</span></label>`).join("")}</div></fieldset>`).join("")}</div><button class="botao cheio">Montar meu plano</button></form>`,
  },
  "plano-pronto": { grupo: "Plano grátis", estados: { "": "Plano pronto e primeira semana" }, casca: () => passo(4, "plano"), largo: true, entra: () => { S.dia = 0; }, html: telaPlanoPronto },
  "nao-cabe": {
    grupo: "Plano grátis", estados: { "": "Plano não cabe até a prova", atraso: "Deixou de caber depois do atraso" }, casca: (e) => (e ? app("plano") : passo(4, "plano")),
    html: (e) => `<div class="junto">${h1(e ? "O que falta não cabe mais até 25/04" : "Não cabe tudo até 25/04")}<p>Com 13h por semana, faltam <strong>39h</strong>. Dá para resolver de dois jeitos.</p></div>
    <section class="junto"><h2>Estudar 3h a mais por semana</h2><p>Assim cabem os 40 assuntos.</p><p class="respiro">${ir("horas/editar", "Mudar minhas horas", "botao contorno")}</p></section>
    <section class="pilha"><div class="junto"><h2>Ficar com o mais importante</h2><p>Você estuda 29 dos 40 assuntos. Todas as matérias continuam no plano. Estes 11 ficam para o fim, se sobrar tempo:</p></div>
    <ul class="linhas">${[["mat", 4, "12h", 2], ["inf", 4, "14h", 2], ["leg", 3, "13h", 2]].map(([id, n, h, de]) => `<li><details><summary><span><strong>${materia(id).nome}</strong><br><span class="suave pequeno">${n} de ${materia(id).topicos.length} assuntos, ${h}. São ${materia(id).questoes} questões, ${materia(id).peso ? `peso ${materia(id).peso}` : "peso não informado"}.</span></span>${SETA}</summary><ul class="dentro">${materia(id).topicos.slice(de).map((x) => `<li>${x}</li>`).join("")}</ul></details></li>`).join("")}</ul>
    ${ir(e ? "hoje" : "plano-pronto", "Seguir com o mais importante")}</section>`,
  },
  hoje: {
    grupo: "Dia a dia", largo: true,
    estados: { "": "Hoje", revisao: "Dia com revisão", terminou: "Terminou o dia", atraso: "Hoje, depois de um atraso", estimativa: "Hoje, com data estimada", longo: "Hoje, com assunto longo", "erro-marcar": "Falha ao salvar", folga: "Folga", "gratis-acabou": "Semana grátis terminou", prova: "Dia da prova", vazio: "Sem plano ainda", carregando: "Hoje, carregando", erro: "Hoje não abriu" },
    casca: () => app("hoje"), entra: iniciarHoje, html: telaHoje,
  },
  atraso: {
    grupo: "Dia a dia", estados: { "": "O que mudou com o atraso" }, casca: () => app("hoje"),
    html: () => `<div class="junto">${h1("O plano foi refeito")}<p>As 2h de quinta entraram nos próximos dias. A prova e a revisão geral não mudaram, e o que você já fez está salvo.</p></div>
    <section><h2>Fez alguma e não marcou?</h2><form data-form="atraso"><fieldset><legend class="suave pequeno">Tarefas de quinta, 14/01</legend><div class="escolhas">${SEMANA[2].tarefas.map((x) => `<label class="escolha"><input type="checkbox" class="bolha-campo" value="${x.id}"><span>${x.assunto}<br><span class="suave pequeno">${materia(x.mat).nome}, ${tempo(x.min)}</span></span></label>`).join("")}</div></fieldset><button class="botao contorno respiro">Marcar as que fiz</button></form></section>
    <section><h2>O que mudou de dia</h2><ul class="linhas">${[["Direitos e deveres, revisão", "qui 14", "hoje"], ["Concordância verbal", "qui 14", "hoje"], ["Organização administrativa", "qui 14", "hoje"], ["Porcentagem", "hoje", "dom 17"], ["Planilhas", "dom 17", "seg 18"], ["Organização administrativa, continuação", "hoje", "ter 19"], ["Poderes da administração, continuação", "seg 18", "ter 19"]].map(([a, b, c]) => `<li class="mudanca"><span>${a}</span><span class="pequeno">${so("era ")}<s>${b}</s> <span aria-hidden="true">→</span>${so(", agora ")} <strong>${c}</strong></span></li>`).join("")}</ul></section>
    <div class="acoes">${ir("hoje/atraso", "Ir para hoje")}${ir("plano/refeita", "Ver a semana refeita", "texto-acao")}${ir("horas/editar", "Mudar minhas horas", "texto-acao")}</div>`,
  },
  plano: {
    grupo: "Dia a dia", largo: true,
    estados: { "": "Plano, semana no mapa", inteiro: "Plano inteiro, assinante", refeita: "Semana refeita depois do atraso", revisao: "Semana de revisão geral", muitas: "Semana com 14 matérias", carregando: "Semana, carregando", erro: "Semana não abriu" },
    casca: () => app("plano"), entra: (e) => { S.dia = S.diaPedido ?? { refeita: 4 }[e] ?? 0; S.diaPedido = null; }, html: telaPlano,
  },
  edital: {
    grupo: "Edital", estados: { "": "Edital organizado", estimada: "Edital com data estimada" }, casca: () => app("edital"),
    html: (e) => `<div class="junto">${h1(EDITAL.orgao)}<p>${EDITAL.cargo}</p></div>
    ${dl([["Data da prova", e ? '25/04/2027 <span class="selo">estimativa sua</span>' : '25/04/2027, confirmada por você <span class="suave">(página&nbsp;7)</span>'], ["Banca", `${EDITAL.banca} <span class="suave">(página&nbsp;1)</span>`], ["Escolaridade e vagas", 'Nível médio, 40 vagas <span class="suave">(página&nbsp;3)</span>'], ["Mínimo de pontos por matéria", "não encontrado no edital"]])}
    <section><h2>Matérias e assuntos</h2><p class="suave pequeno">6 matérias, 60 questões, 40 assuntos</p><ul class="linhas">${MATERIAS.map((m) => `<li><details><summary><span><strong>${m.nome}</strong><br><span class="suave pequeno">${m.questoes} questões, ${m.peso ? `peso ${m.peso}` : "peso não informado"}. ${m.topicos.length} assuntos</span></span>${SETA}</summary><div class="dentro"><ul>${m.topicos.map((x) => `<li>${x}</li>`).join("")}</ul><p class="suave pequeno">Questões na página 12, assuntos na página ${m.pagTopicos}${m.peso ? "" : ". Sem peso, conta igual às outras matérias"}</p></div></details></li>`).join("")}</ul></section>
    <section class="junto"><h2>Saiu uma retificação?</h2><p>Envie o PDF. Mostramos o que mudou antes de mexer no seu plano.</p><p class="respiro">${ir("retificacao", "Enviar retificação", "botao contorno")}</p></section>
    <p>${ir("conferir", "Corrigir algum dado", "texto-acao")}</p>`,
  },
  retificacao: {
    grupo: "Edital", estados: { "": "Enviar retificação", mudancas: "O que a retificação mudou", nada: "Retificação sem efeito no plano" }, casca: () => app("edital"), entra: () => { S.ret = { data: "09/05/2027", ok: false, corrigindo: false, erro: "", falta: false }; },
    html: (e) => {
      const r = S.ret;
      if (e === "nada") return `${h1("Nada muda no seu plano")}<p>A retificação trata de outro cargo. Data, matérias e pesos do seu continuam iguais.</p>${ir("hoje", "Voltar para hoje")}`;
      if (e === "mudancas") return `<div class="junto">${h1("O que a retificação mudou")}<p>Confira antes de atualizar o plano.</p></div>
      ${r.falta ? `<div class="aviso erro" role="alert" tabindex="-1" id="resumo-erros"><h2>Falta uma resposta</h2><p>Confirme a nova data da prova.</p></div>` : ""}
      <section class="pergunta"><h2 id="ret-data" tabindex="-1">${r.ok ? `Prova em ${r.data}` : `A prova passou para ${r.data}?`}</h2><blockquote class="trecho"><mark>Onde se lê “25 de abril de 2027”, leia-se “9 de maio de 2027”.</mark></blockquote><p class="suave pequeno">Página 1 da retificação. Antes era 25/04/2027.</p>
      ${r.ok ? `<div class="respondida">${bolha("", "cheia mini")}<p>Confirmada por você</p>${acao("ret-voltar", "Mudar", "texto-acao")}</div>` : r.corrigindo ? formData({ nome: "data-ret", valor: r.data, erro: r.erro, legenda: "Data certa", podeEstimar: false }) : `<div class="respostas">${resposta("ret-sim", "S", "Sim, é esta")}${resposta("ret-nao", "N", "Não, corrigir")}</div>`}</section>
      <section><h2>Assuntos</h2>${dl([["Entrou em Informática", 'Segurança da informação <span class="suave">(página&nbsp;2)</span>'], ["Saiu de Matemática", 'Juros simples <span class="suave">(página&nbsp;2)</span>']])}</section>
      <p>Tudo o que você já marcou como feito continua feito. Só o que falta muda de lugar.</p>
      <div class="acoes">${acao("aplicar-ret", "Atualizar meu plano", r.ok ? "botao" : "botao contorno")}${ir("edital", "Agora não", "texto-acao")}</div>`;
      return `<div class="junto">${h1("Envie a retificação")}<p>O PDF que a banca publicou com as mudanças.</p></div><div class="soltar"><input type="file" id="arquivo" accept="application/pdf,.pdf" data-muda="arquivo-ret"><p><label for="arquivo" class="botao">Escolher o PDF</label></p><p class="suave pequeno">Até 50 MB e 300 páginas</p></div><p class="suave pequeno">Neste protótipo, nenhum arquivo é lido. ${ir("retificacao/mudancas", "Seguir com a retificação de exemplo", "")}</p>`;
    },
  },
  assinar: { grupo: "Assinatura", estados: { "": "Escolher plano e pagamento" }, casca: () => ({}), html: telaAssinar },
  pagar: {
    grupo: "Assinatura", estados: { pix: "Pagar com Pix", "pix-vencido": "Código Pix venceu", cartao: "Pagar com cartão", recusado: "Cartão recusado", pronto: "Pagamento confirmado" }, casca: () => ({}),
    entra: (e) => { if (e === "pronto") S.assinante = true; },
    html: (e) => {
      const pl = PLANOS[S.pag.plano || "mensal"];
      if (e === "pronto") return `${h1("Seu plano inteiro está aberto")}<p>Recebemos ${pl.preco}. O recibo e as condições da assinatura ficam em Conta.</p><div class="acoes">${ir("hoje", "Ver o que estudar hoje")}${ir("plano", "Ver todas as semanas", "texto-acao")}</div>`;
      if (e === "cartao" || e === "recusado") return `${h1("Pagar com cartão")}${e === "recusado" ? `<div class="aviso erro" role="alert"><h2>O cartão não foi aceito</h2><p>Nada foi cobrado. Confira os dados, tente outro cartão ou use Pix.</p></div>` : ""}<p><strong>${pl.preco}</strong> ${pl.periodo}. Próxima cobrança em ${pl.proxima}.</p><p>Você digita o cartão na página segura do Asaas, que processa o pagamento. O número não passa pelo ${NOME}.</p><div class="acoes">${ir("pagar/pronto", e === "recusado" ? "Tentar de novo" : "Ir para o Asaas")}${ir("pagar/pix", "Usar Pix", "texto-acao")}</div>`;
      if (e === "pix-vencido") return `${h1("Este código Pix venceu")}<p>Nada foi cobrado. Gere outro para continuar.</p>${ir("pagar/pix", "Gerar outro Pix")}`;
      return `<div class="junto">${h1("Pague com Pix")}<p><strong>${pl.preco}</strong>, plano ${pl.nome.toLowerCase()}.</p></div><ol class="pilha"><li><strong>1. Copie o código</strong><p class="respiro">${acao("copiar-pix", "Copiar código Pix", "botao cheio")}</p></li><li><strong>2. Cole no app do seu banco</strong><p>Escolha Pix copia e cola.</p></li><li><strong>3. Volte aqui</strong><p>O plano abre sozinho quando o pagamento cair. Pode fechar a página.</p></li></ol><details><summary><span>Está no computador? Use o QR code</span>${SETA}</summary><div class="qr">QR code de exemplo, sem valor</div></details><p>${ir("pagar/pronto", "Simular pagamento recebido (só no protótipo)", "texto-acao")}</p>`;
    },
  },
  conta: { grupo: "Conta", estados: Object.fromEntries(Object.entries(CONTAS).map(([k, c]) => [k, c.rot])), casca: () => app("conta"), html: telaConta },
  cancelar: {
    grupo: "Conta", estados: { "": "Cancelar, cartão", pix: "Cancelar, Pix" }, casca: () => app("conta"),
    html: (e) => `${h1("Cancelar a assinatura?")}<ul class="linhas"><li>Você usa o plano inteiro até <strong>12/02/2027</strong>.</li><li>${e === "pix" ? "Não geramos outro Pix." : "O cartão não é cobrado de novo."}</li><li>Depois, a conta volta para o grátis, com seu progresso salvo.</li></ul><div class="acoes">${acao("cancelar", "Cancelar assinatura", "botao perigo")}${ir("conta/" + (e === "pix" ? "pix" : "cartao"), "Manter assinatura", "botao contorno")}</div>`,
  },
  desistir: { grupo: "Conta", estados: { "": "Desistir em 7 dias" }, casca: () => app("conta"), html: () => `${h1("Desistir e receber de volta")}<p>Devolvemos <strong>R$ 29,90</strong> pelo mesmo meio de pagamento. O plano inteiro fecha agora, e seu progresso continua salvo.</p><div class="acoes">${acao("desistir", "Desistir e devolver o valor", "botao perigo")}${ir("conta/cartao", "Manter assinatura", "botao contorno")}</div>` },
  excluir: { grupo: "Conta", estados: { "": "Excluir a conta" }, casca: () => app("conta"), html: () => `${h1("Excluir sua conta?")}<p>Apagamos seus editais, planos e progresso. <strong>Não dá para desfazer.</strong> A assinatura é cancelada junto.</p><p>Alguns registros de pagamento podem precisar ser guardados por lei. O prazo ainda será definido.</p><form data-form="excluir" class="pilha"><label class="escolha caixa"><input type="checkbox" name="certo"><span>Quero apagar tudo</span></label>${S.erroExcluir ? `<p class="erro-campo" role="alert">Marque a caixa para confirmar.</p>` : ""}<div class="acoes"><button class="botao perigo">Excluir minha conta</button>${ir("conta/gratis", "Voltar", "botao contorno")}</div></form>` },
};
