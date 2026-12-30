import { describe, expect, it } from "vitest";

import { somarDias } from "../../lib/tempo";
import { acompanhamentoDe, paraLinha, type Edital } from "../../servidor/editais/acompanhar";
import { dadosDeTeste } from "../../servidor/editais/exemplo-de-teste";
import { gerar, marcar, type Acompanhamento } from "./acompanhar";
import { montarPlano } from "./tela";
import { juntarTextos, separarTextos, type RespostaDoPlano } from "./transporte";

const TERCA = "2027-01-12";
const em = (dia: string) => new Date(`${dia}T15:00:00Z`);
const minutos = (n: number) => ({ dom: n, seg: n, ter: n, qua: n, qui: n, sex: n, sab: n });
const resposta = (a: Acompanhamento): RespostaDoPlano => ({
  versao: 3, hoje: a.hoje, inicio: a.inicio, plano: montarPlano(a), feitas: a.registros.map((r) => r.tarefa.id),
});
const edital = (parte: Partial<Edital> = {}): Edital => ({ dados: dadosDeTeste(), inicio: TERCA, dadosAntes: null, mudouEm: null, ...parte });
/** Como chega ao navegador. */
const irEVoltar = (r: RespostaDoPlano) => juntarTextos(JSON.parse(JSON.stringify(separarTextos(r))));

describe("a resposta do plano", () => {
  const deHoje = (a: Acompanhamento) => (gerar(a)?.dias[0]?.tarefas ?? []).map((t) => t.id);
  const inicial = acompanhamentoDe(edital(), [], em(TERCA));
  const feitas = marcar(inicial, deHoje(inicial).slice(0, 1)).registros.map(paraLinha);
  // Mudou as horas, trocou as matérias de lugar, tirou um assunto já estudado e pôs outro.
  const outro = dadosDeTeste({ minutosPorDia: minutos(60) });
  outro.materias.reverse();
  outro.materias.forEach((m) => m.assuntos.splice(0, 1, { id: `${m.id}-novo`, nome: { estado: "corrigido", valor: "Assunto novo", pagina: null }, nivel: null }));
  const semHoras = dadosDeTeste({ minutosPorDia: minutos(30) }, { materias: 5, assuntos: 60 });

  it.each<[string, Acompanhamento]>([
    ["no primeiro dia", inicial],
    ["com tarefa feita e dias abertos", acompanhamentoDe(edital(), feitas, em(somarDias(TERCA, 4)))],
    ["com o edital mudado hoje", acompanhamentoDe(edital({ dados: outro, dadosAntes: dadosDeTeste(), mudouEm: TERCA }), feitas, em(TERCA))],
    ["quando não cabe", acompanhamentoDe(edital({ dados: semHoras, dadosAntes: dadosDeTeste(), mudouEm: TERCA }), [], em(TERCA))],
    ["depois da prova", acompanhamentoDe(edital(), feitas, em("2027-07-01"))],
    ["sem plano", acompanhamentoDe(edital({ inicio: null }), [], em(TERCA))],
  ])("%s, chega igual ao que saiu", (_caso, a) => {
    expect(irEVoltar(resposta(a))).toEqual(resposta(a));
  });
  it("os casos acima passam por todas as partes da resposta", () => {
    const mudou = montarPlano(acompanhamentoDe(edital({ dados: outro, dadosAntes: dadosDeTeste(), mudouEm: TERCA }), feitas, em(TERCA)))?.mudanca;
    expect([mudou?.deDia.length, mudou?.novos.length, mudou?.retirados.length, mudou?.tempoPorMateria.length].every((n) => n && n > 0)).toBe(true);
    const falta = montarPlano(acompanhamentoDe(edital({ dados: semHoras, dadosAntes: dadosDeTeste(), mudouEm: TERCA }), [], em(TERCA)));
    expect([falta?.falta?.paraOFim.length, falta?.mudanca].every(Boolean)).toBe(true);
  });
  it("id que não segue o formato do motor também volta igual", () => {
    const r = resposta(inicial);
    const tarefa = r.plano?.semanas[0]?.dias.flatMap((d) => d.tarefas)[0];
    if (tarefa) tarefa.id = "revisao:t:x:007";
    r.feitas = ["solta", "a:b", "estudo:t:x:0", "revisao:t:x:r2", "geral:m:m0:12", "outro:t:x:1", ":::", ""];
    expect(irEVoltar(r)).toEqual(r);
  });

  it("cada nome vai uma vez, por mais tarefas que ele tenha", () => {
    const dados = dadosDeTeste({ minutosPorDia: minutos(720) }, { materias: 1, assuntos: 2 });
    const nome = "NOME-DO-ASSUNTO";
    dados.materias[0]?.assuntos.forEach((a, i) => (a.nome.valor = `${nome}-${i}-`));
    const texto = JSON.stringify(separarTextos(resposta(acompanhamentoDe(edital({ dados, dadosAntes: dadosDeTeste(), mudouEm: TERCA }), [], em(TERCA)))));
    expect([texto.split(`${nome}-0-`).length - 1, texto.split(`${nome}-1-`).length - 1]).toEqual([1, 1]);
  });
});
