import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { somarMinutos } from "../../lib/progresso";
import { somarDias } from "../../lib/tempo";
import type { MateriaConferida, MinutosPorDia, Plano, Respostas, Tarefa } from "../tipos";
import { abertasDeAntes, avancar, comecar, desfazer, fazerAgora, gerar, marcar, marcarAntigas, montar, responder, type Acompanhamento } from "./acompanhar";
import { explicarAviso } from "./avisos";
import { montarPlano } from "./tela";

const HOJE = "2027-01-12"; // terça
const PROVA = "2027-04-25";
const todoDia = (m: number): MinutosPorDia => ({ dom: m, seg: m, ter: m, qua: m, qui: m, sex: m, sab: m });
const COM_FOLGA = { ...todoDia(120), sex: 0 };
const materia = (id: string, n: number, resto: Partial<MateriaConferida> = {}): MateriaConferida => ({
  id, nome: `Matéria ${id}`, questoes: 10, peso: 1, pagina: 1, paginaDosAssuntos: 1, pesoDispensado: false, situacao: "lida",
  assuntos: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i + 1}`, nome: `Assunto ${i + 1} de ${id}` })), ...resto,
});
const respostas = (resto: Partial<Respostas> = {}): Respostas => ({
  cargo: "Cargo", prova: { data: PROVA, estimativa: false }, materias: [materia("a", 8), materia("b", 8), materia("c", 8)],
  minutosPorDia: COM_FOLGA, niveis: {}, soOMaisImportante: false, ...resto,
});
const novo = (resto?: Partial<Respostas>) => montar(comecar(HOJE, respostas(resto)));

const plano = (a: Acompanhamento): Plano => {
  const p = montarPlano(a);
  if (!p) throw new Error("sem plano");
  return p;
};
const doDia = (a: Acompanhamento, data = a.hoje) => plano(a).semanas.flatMap((s) => s.dias).find((d) => d.data === data);
const tarefas = (a: Acompanhamento) => doDia(a)?.tarefas ?? [];
const idsDe = (lista: readonly Tarefa[]) => lista.map((t) => `${t.id}=${t.minutos}`).sort();
const cumprir = (a: Acompanhamento, dias: number) => {
  for (let i = 0; i < dias; i++) a = avancar(marcar(a, tarefas(a).map((t) => t.id)), 1);
  return a;
};

describe("quando há plano", () => {
  it("só depois de montar, com a data confirmada (D21) e com matéria", () => {
    expect(montarPlano(comecar(HOJE, respostas()))).toBeNull();
    expect(montarPlano(novo({ prova: null }))).toBeNull();
    expect(montarPlano(novo({ materias: [] }))).toBeNull();
    expect(montarPlano(novo())).not.toBeNull();
  });
});

describe("semanas", () => {
  const p = plano(novo());
  const dias = p.semanas.flatMap((s) => s.dias);
  it("vão do dia em que o plano foi montado até a véspera, sem buraco", () => {
    expect(p.semanas).toHaveLength(15);
    expect(dias.map((d) => d.data)).toEqual(Array.from({ length: 103 }, (_, i) => somarDias(HOJE, i)));
    expect([p.semanas[0]?.ate, p.semanas[1]?.de, p.semanas.at(-1)?.ate]).toEqual(["2027-01-18", "2027-01-19", "2027-04-24"]);
  });
  it("os totais fecham com a soma das matérias e da revisão geral", () => {
    const soma = p.materias.reduce((s, m) => s + m.minutos, 0) + (p.revisaoGeral?.minutos ?? 0);
    expect([soma, somarMinutos(dias.flatMap((d) => d.tarefas)), p.semanas.reduce((s, x) => s + x.minutos, 0)]).toEqual([p.minutos, p.minutos, p.minutos]);
    expect(p.totalDeAssuntos).toBe(24);
    expect(p.revisaoGeral?.ate).toBe("2027-04-24");
    expect(p.semanas.at(-1)?.revisaoGeral).toBe(true);
    expect(p.semanas[0]?.revisaoGeral).toBe(false);
  });
  it("todo nome vem do edital, e a revisão diz quando a pessoa estudou antes", () => {
    const nomes = new Set(respostas().materias.flatMap((m) => m.assuntos.map((a) => a.nome)));
    for (const d of dias) {
      for (const t of d.tarefas) {
        if (t.tipo !== "revisao_geral") expect(nomes).toContain(t.assunto);
        if (t.estudadoEm) expect(t.estudadoEm < d.data).toBe(true);
      }
    }
    expect(dias.flatMap((d) => d.tarefas).filter((t) => t.tipo === "revisao").every((t) => t.estudadoEm)).toBe(true);
  });
  it("matéria sem assuntos e revisão geral têm nome próprio", () => {
    const q = plano(novo({ materias: [materia("a", 0), materia("b", 3)] }));
    const lista = q.semanas.flatMap((s) => s.dias).flatMap((d) => d.tarefas);
    expect(lista.find((t) => t.materia === "a" && t.tipo === "estudo")?.assunto).toBe("Matéria inteira");
    expect(lista.find((t) => t.tipo === "revisao_geral")?.assunto).toBe("Volta aos assuntos principais");
    expect(q.avisos.map((a) => a.sobre)).toContain("assuntos");
  });
});

describe("marcar e desfazer", () => {
  it("marcar não troca as outras de hoje, e desfazer devolve o plano igual", () => {
    let a = novo();
    const antes = tarefas(a);
    expect(antes.length).toBeGreaterThan(1);
    for (const t of antes) {
      a = marcar(a, [t.id]);
      expect(idsDe(tarefas(a))).toEqual(idsDe(antes));
    }
    expect(a.registros).toHaveLength(antes.length);
    expect(plano(a).mudanca).toBeNull();
    for (const t of antes) a = desfazer(a, t.id);
    expect(a.registros).toEqual([]);
    expect(plano(a)).toEqual(plano(novo()));
  });
  it("tarefa já feita, ou que não é de hoje, não entra de novo", () => {
    const a = marcar(novo(), [tarefas(novo())[0]?.id ?? ""]);
    expect(marcar(a, [a.registros[0]?.tarefa.id ?? ""])).toBe(a);
    expect(marcar(a, [doDia(a, somarDias(HOJE, 1))?.tarefas.at(-1)?.id ?? ""])).toBe(a);
  });
  it("a pedida e a desfeita vão para a frente, e o dia novo começa limpo", () => {
    const [x, y] = tarefas(novo()).map((t) => t.id) as [string, string];
    const a = fazerAgora(novo(), y);
    expect(a.naFrente).toEqual([y]);
    expect(marcar(a, [y]).naFrente).toEqual([]);
    expect(desfazer(fazerAgora(marcar(a, [x]), y), x).naFrente).toEqual([x, y]);
    expect(avancar(a, 1).naFrente).toEqual([]);
  });
});

describe("passar o dia", () => {
  it("quem cumpre não vê mudança, e o que fez continua no mapa", () => {
    const a = cumprir(novo(), 5);
    const p = plano(a);
    expect(p.mudanca).toBeNull();
    expect(doDia(a, HOJE)?.tarefas.map((t) => t.id)).toEqual(tarefas(novo()).map((t) => t.id));
    expect(p.minutos).toBe(plano(novo()).minutos);
    expect(doDia(a, "2027-01-15")).toMatchObject({ tarefas: [], livre: false }); // sexta, folga
  });
  it("dia aberto vira livre, e a mudança diz o que ficou e para onde foi", () => {
    const antes = novo();
    const a = avancar(antes, 1);
    const { mudanca } = plano(a);
    expect(doDia(a, HOJE)).toMatchObject({ tarefas: [], livre: true });
    expect(mudanca?.diasAbertos).toEqual([{ data: HOJE, tarefas: tarefas(antes) }]);
    expect(mudanca?.deDia.length).toBeGreaterThan(0);
    expect(mudanca?.deDia.every((x) => x.para >= a.hoje && x.de !== x.para)).toBe(true);
    expect([mudanca?.minutos, mudanca?.tempoPorMateria, mudanca?.prova]).toEqual([null, [], null]);
  });
  it("a folga não apaga o aviso, e um dia cumprido apaga", () => {
    const quinta = cumprir(novo(), 2);
    const sabado = avancar(avancar(quinta, 1), 1); // sexta é folga
    expect([sabado.hoje, plano(sabado).mudanca?.diasAbertos.map((d) => d.data)]).toEqual(["2027-01-16", ["2027-01-14"]]);
    expect(plano(cumprir(sabado, 1)).mudanca).toBeNull();
  });
  it("uma semana sem abrir junta os dias com tarefa, sem a folga", () => {
    const a = avancar(novo(), 7);
    expect(plano(a).mudanca?.diasAbertos.map((d) => d.data)).toEqual([0, 1, 2, 4, 5, 6].map((n) => somarDias(HOJE, n)));
    expect(plano(a).semanaDeHoje).toBe(1);
  });
  it("marcar depois conta no dia em que a tarefa estava, e com todas marcadas nada mudou", () => {
    let a = avancar(novo(), 1);
    const [aberta] = abertasDeAntes(a);
    const ids = aberta?.tarefas.map((t) => t.id) ?? [];
    a = marcarAntigas(a, ids.slice(0, 1));
    expect(a.registros.map((r) => r.progresso.data)).toEqual([HOJE]);
    expect(plano(a).mudanca?.diasAbertos[0]?.tarefas).toHaveLength(ids.length - 1);
    a = marcarAntigas(a, ids);
    expect(a.registros).toHaveLength(ids.length);
    expect(plano(a).mudanca).toBeNull();
    expect(idsDe(tarefas(a))).toEqual(idsDe(tarefas(cumprir(novo(), 1))));
  });
  it("no dia da prova e depois dele, o plano está encerrado e o feito continua", () => {
    const a = avancar(marcar(novo(), tarefas(novo()).map((t) => t.id)), 103);
    expect([a.hoje, plano(a).situacao, plano(a).falta, plano(a).semanaDeHoje]).toEqual([PROVA, "encerrado", null, 14]);
    expect(plano(avancar(a, 30)).semanaDeHoje).toBe(14);
    expect(doDia(a, HOJE)?.tarefas.length).toBeGreaterThan(0);
  });
});

describe("mudar uma resposta", () => {
  const menos = { ...COM_FOLGA, sab: 60, dom: 60 };
  it("horas refazem na hora e dizem o tempo de antes e de agora", () => {
    const a = responder(novo(), { minutosPorDia: menos });
    const { mudanca, minutos } = plano(a);
    expect(mudanca?.diasAbertos).toEqual([]);
    expect(mudanca?.minutos).toEqual({ de: plano(novo()).minutos, para: minutos });
    expect(mudanca?.tempoPorMateria.length).toBeGreaterThan(0);
  });
  it("voltar ao que era não é mudança, e a comparação é com o começo do dia", () => {
    const a = responder(responder(novo(), { minutosPorDia: menos }), { minutosPorDia: COM_FOLGA });
    expect(plano(a).mudanca).toBeNull();
  });
  it("nível, peso, questões, matéria e data mudam o plano", () => {
    const base = plano(novo()).mudanca;
    const { materias } = respostas();
    const [primeira, ...outras] = materias as [MateriaConferida, ...MateriaConferida[]];
    const partes: Partial<Respostas>[] = [
      { niveis: { a: "domino" } },
      { materias: [{ ...primeira, peso: 5 }, ...outras] },
      { materias: [{ ...primeira, questoes: 40 }, ...outras] },
      { materias: outras },
      { prova: { data: "2027-03-14", estimativa: true } },
    ];
    expect(base).toBeNull();
    for (const parte of partes) expect(plano(responder(novo(), parte)).mudanca, JSON.stringify(parte).slice(0, 60)).not.toBeNull();
    expect(plano(responder(novo(), partes[3] ?? {})).mudanca?.retirados[0]).toEqual({ materia: "Matéria a", assunto: "Assunto 1 de a" });
    expect(plano(responder(novo(), partes[4] ?? {})).mudanca?.prova).toEqual({ de: PROVA, para: "2027-03-14" });
  });
  it("antes de montar, responder não conta como mudança", () => {
    expect(responder(comecar(HOJE, respostas()), { niveis: { a: "domino" } }).antes).toBeNull();
  });
  it("o feito numa matéria retirada sai do mapa, com aviso, e volta se ela voltar", () => {
    const a = cumprir(novo(), 3);
    const { materias } = a.respostas;
    const tirada = a.registros[0]?.tarefa.materia;
    const sem = responder(a, { materias: materias.filter((m) => m.id !== tirada) });
    expect(plano(sem).semanas.flatMap((s) => s.dias).flatMap((d) => d.tarefas).some((t) => t.materia === tirada)).toBe(false);
    expect(plano(sem).avisos.map((x) => x.sobre)).toContain("progresso");
    expect(plano(responder(sem, { materias })).mudanca).toBeNull();
  });
});

describe("não cabe", () => {
  const apertado = novo({ minutosPorDia: { ...todoDia(0), seg: 30, qua: 30 } });
  const { falta } = plano(apertado);
  it("diz o que falta, quantos cabem e quais ficam para o fim", () => {
    expect(falta).toMatchObject({ porAtraso: false, minutosPorSemana: 60, todasAsMateriasNoPlano: true });
    expect(falta?.minutos).toBeGreaterThan(0);
    expect((falta?.assuntosQueCabem ?? 0) + (falta?.paraOFim.flatMap((x) => x.assuntos).length ?? 0)).toBe(24);
  });
  it("cada sugestão de horas resolve de verdade", () => {
    expect(falta?.sugestoes.map((s) => s.comRevisoes)).toEqual([false, true]);
    for (const s of falta?.sugestoes ?? []) {
      expect(s.aMaisPorSemana).toBeGreaterThan(0);
      expect(plano(responder(apertado, { minutosPorDia: s.minutosPorDia })).situacao).toBe("cabe");
    }
  });
  it("deixar de caber por um dia aberto é diferente de nunca ter cabido", () => {
    const justo = novo({ minutosPorDia: falta?.sugestoes[0]?.minutosPorDia ?? todoDia(0) });
    expect(plano(justo).falta).toBeNull();
    const a = avancar(justo, 14);
    expect(plano(a).falta?.porAtraso).toBe(true);
    expect(plano(a).mudanca?.foramParaOFim.length).toBeGreaterThan(0);
    expect(plano(avancar(apertado, 7)).falta?.porAtraso).toBe(false);
  });
  it("aceitar o mais importante vale até a pessoa mudar outra resposta", () => {
    const a = responder(apertado, { soOMaisImportante: true });
    expect([a.respostas.soOMaisImportante, a.antes]).toEqual([true, null]);
    expect(responder(a, { minutosPorDia: COM_FOLGA }).respostas.soOMaisImportante).toBe(false);
  });
  it("sem solução nem com 12 horas por dia, não há sugestão", () => {
    expect(plano(novo({ prova: { data: "2027-01-14", estimativa: false } })).falta?.sugestoes).toEqual([]);
  });
});

describe("avisos do motor", () => {
  const textos = (resto: Partial<Respostas>) => plano(novo(resto)).avisos.map((a) => a.texto);
  it("peso: nenhum, um ou alguns (D26)", () => {
    const semPeso = (n: number) => respostas().materias.map((m, i) => (i < n ? { ...m, peso: null } : m));
    expect(textos({ materias: semPeso(3) })).toContain("O edital não informa pesos. No plano, todas as matérias contam igual.");
    expect(textos({ materias: semPeso(1) })).toContain("O edital não informa o peso de Matéria a. No plano, ela conta igual às outras matérias.");
    expect(textos({ materias: semPeso(2) })).toContain("O edital não informa o peso de Matéria a e Matéria b. No plano, elas contam igual às outras.");
  });
  it("todo código tem texto ou é dito em outro lugar da tela", () => {
    const dizer = (a: Parameters<typeof explicarAviso>[0]) => explicarAviso(a, (id) => id.toUpperCase())?.texto;
    expect([dizer({ codigo: "data_estimada" }), dizer({ codigo: "prova_hoje" }), dizer({ codigo: "prova_passou" })]).toEqual([undefined, undefined, undefined]);
    expect(dizer({ codigo: "revisoes_reduzidas", porAssunto: 0 })).toContain("não garante a revisão de todos");
    expect(dizer({ codigo: "revisoes_reduzidas", porAssunto: 1 })).toContain("depois de 1 dia.");
    expect(dizer({ codigo: "revisoes_reduzidas", porAssunto: 2 })).toContain("depois de 1 e 7 dias.");
    expect(dizer({ codigo: "materias_sem_estudo", materias: ["a", "b"] })).toBe("O tempo não dá para começar A e B.");
    expect(dizer({ codigo: "sobra_tempo", minutos: 90 })).toContain("Sobram 1h30");
    expect(dizer({ codigo: "questoes_ausentes_em_algumas", materias: ["a"] })).toContain("questões de A. No plano, ela conta");
  });
});

/* Fichas de avaliacao/, não conferidas pelo dono: só dado realista para teste. Nada delas vai para o site. */
type Campo<T> = { valor: T } | "nao_encontrado";
const ler = <T>(c: Campo<T>) => (typeof c === "string" ? null : c.valor);
function daFicha(nome: string): Acompanhamento {
  const ficha = JSON.parse(readFileSync(new URL(`../../../../../avaliacao/fichas/${nome}.json`, import.meta.url), "utf8")) as {
    cargo_detalhado: { disciplinas: { nome: Campo<string>; questoes: Campo<number>; peso: Campo<number>; topicos: Campo<string>[] }[] };
  };
  const materias = ficha.cargo_detalhado.disciplinas.map((d, i) =>
    materia(`f${i}`, 0, {
      nome: ler(d.nome) ?? "não encontrado", questoes: ler(d.questoes), peso: ler(d.peso),
      assuntos: d.topicos.map((t, j) => ({ id: `f${i}-${j}`, nome: ler(t) ?? "não encontrado" })),
    }),
  );
  return novo({ materias });
}
describe.each(["anpd-2026", "augusto-correa-2009", "cetesb-medio-2026", "salvador-educacao-2026", "taua-2025"])("edital do tamanho de %s", (nome) => {
  it("vive três semanas, com um dia aberto por semana, sem nome vazio nem conta aberta", () => {
    let a = daFicha(nome);
    for (let i = 0; i < 21; i++) {
      const lista = tarefas(a);
      if (i % 7 !== 2) {
        for (const t of lista) {
          a = marcar(a, [t.id]);
          expect(idsDe(tarefas(a))).toEqual(idsDe(lista));
        }
      }
      a = avancar(a, 1);
      const p = plano(a);
      const todas = p.semanas.flatMap((s) => s.dias).flatMap((d) => d.tarefas);
      // Quinta fica aberta, e sexta é folga.
      expect(p.mudanca !== null, a.hoje).toBe(i % 7 === 2 || i % 7 === 3);
      expect(todas.every((t) => t.assunto && p.materias.some((m) => m.id === t.materia))).toBe(true);
      expect(new Set(todas.map((t) => t.id)).size).toBe(todas.length);
      expect(somarMinutos(todas)).toBe(p.minutos);
    }
    expect(new Set(plano(a).materias.map((m) => m.sigla)).size).toBe(a.respostas.materias.length);
  });
});

it("o mesmo plano não é calculado de novo quando só a ordem da tela muda", () => {
  const a = novo();
  expect(gerar(fazerAgora(a, tarefas(a).at(-1)?.id ?? ""))).toBe(gerar(a));
});
