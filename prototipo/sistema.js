"use strict";
/* Folha de componentes. Mostra cada peça em todos os estados, na paleta e no tema escolhidos. */
const COR = [["background", "Página"], ["card", "Campo, bolha vazia"], ["foreground", "Texto e marca"], ["muted-foreground", "Texto secundário"], ["primary", "Caneta: ação e feito"], ["tinta", "Contorno e trilha"], ["tinta-suave", "Tempo de estudo"], ["tinta-texto", "Rótulo e sigla"], ["accent", "Tarefa de agora, dia escolhido"], ["marca", "Trecho do edital"], ["aviso", "Falta e estimativa"], ["destructive", "Erro e exclusão"]];
const ex = (rot, html) => `<div>${html}<small>${rot}</small></div>`;
TELAS.sistema = {
  grupo: "Sistema de design", largo: true, estados: { "": "Cores, letra e componentes" }, casca: () => ({}),
  html: () => `<div class="sis">${h1("Cores, letra e componentes")}
  <section><h2>Cores</h2><ul class="cores">${COR.map(([k, u]) => `<li><i style="background:var(--${k})"></i><strong>${k}</strong><br><span class="suave">${u}</span></li>`).join("")}</ul></section>
  <section class="pesos-tipo"><h2>Letra: Gabarito</h2><p style="font-size:3rem;font-weight:800;line-height:1.05;letter-spacing:-.028em">Interpretação de texto</p><p style="font-size:1.75rem;font-weight:800">Título da tela, 28 px</p><p style="font-size:1.375rem;font-weight:700">Título de seção, 22 px</p><p>Corpo, 17 px. O que não der tempo volta para o plano sozinho.</p><p class="pequeno suave">Apoio, 15 px. Língua Portuguesa, 40 min.</p></section>
  <section><h2>Cada sinal tem um trabalho</h2><div class="fila">
    ${ex("Bolha: resposta sua", `<span class="respostas pesos">${bolha("S")}${bolha("2")}${bolha("2", "cheia")}</span>`)}
    ${ex("Cápsula: tempo", `<span class="respostas pesos">${capsulaMin(45)}${capsulaMin(15, "rev")}${capsulaMin(40, "feita")}</span>`)}
    ${ex("Marca: você está aqui", MARCA)}
    ${ex("Trecho do edital", `<span class="trecho"><mark>25 de abril de 2027</mark></span>`)}</div></section>
  <section><h2>Botões</h2><div class="fila">
    ${ex("principal", '<button type="button" class="botao">Continuar</button>')}${ex("mouse em cima", '<button type="button" class="botao sobre">Continuar</button>')}${ex("foco", '<button type="button" class="botao foco">Continuar</button>')}${ex("salvando", '<button type="button" class="botao" aria-busy="true">Salvando…</button>')}${ex("desativado", '<button type="button" class="botao" aria-disabled="true">Continuar</button>')}
    ${ex("contorno", '<button type="button" class="botao contorno">Mudar horas</button>')}${ex("perigo", '<button type="button" class="botao perigo">Cancelar assinatura</button>')}${ex("em texto", '<button type="button" class="texto-acao">Desfazer</button>')}</div>
    <h3>Marcar como feita</h3><div class="lado"><button type="button" class="botao marcar">${bolha()}<span>Marcar como feita</span></button><button type="button" class="botao marcar">${bolha("", "cheia")}<span>Marcar como feita</span></button></div></section>
  <section><h2>Campos e escolhas</h2><div class="lado">
    <div class="pilha">${campo("s-nome", "Matéria", "Informática")}${campo("s-peso", "Peso", "dois", "Use um número, como 2 ou 1,5.", 'class="curto"')}</div>
    <div>${["Bolha vazia", "Bolha cheia"].map((x, i) => `<label class="escolha"><input type="radio" class="bolha-campo" name="s-r" ${i ? "checked" : ""}><span>${x}</span></label>`).join("")}<label class="escolha"><input type="radio" class="bolha-campo" disabled><span class="suave">Desativada</span></label></div>
    <div class="linha"><span>Segunda</span><div class="passo-hora"><button type="button" aria-label="Tirar 30 minutos">−</button><output>1h30</output><button type="button" aria-label="Pôr 30 minutos">+</button></div></div></div></section>
  <section><h2>Avisos</h2><div class="lado"><div class="aviso neutro"><p>Quinta ficou aberta, e o plano já foi refeito.</p></div><div class="aviso"><p>O edital não informa o peso de Informática. No plano, ela conta igual às outras.</p></div><div class="aviso erro"><h2>Este PDF tem senha</h2><p>Baixe o edital de novo no site da banca.</p></div></div></section>
  <section><h2>Linha de tarefa</h2><div class="lado"><ul class="tarefas">${linhaTarefa(SEMANA[0].tarefas[1])}${linhaTarefa(SEMANA[1].tarefas[0])}</ul><ul class="tarefas feitas"><li>${bolha("", "cheia mini")}<div><p>Interpretação de texto, 40 min</p></div><button type="button" class="texto-acao">Desfazer</button></li></ul></div></section>
  <section><h2>Mapa da semana</h2><div class="lado"><div>${mapa({ hoje: 2, sel: 2, prontas: idsAte(2) })}</div><div><p role="status">Abrindo sua semana</p>${carregandoMapa()}</div></div></section></div>`,
};
