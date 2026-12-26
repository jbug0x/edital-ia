import { describe, expect, test } from "vitest";
import { compararPlanos, gerarPlano, minutosPorSemanaNecessarios, type Entrada, type Plano } from "../src/index.ts";
import { numeroDoDia } from "../src/datas.ts";
import { cumprir, daFicha, entrada, entradaSorteada, feita, horas, materia, minutosDe, SEMENTES, somarDias, sorteio, tarefasDe, tempoTotal, todoDia } from "./apoio.ts";

const estudoPorMateria = (p: Plano, id: string) => minutosDe(tarefasDe(p).filter((t) => t.tipo === "estudo" && t.materia === id));
const revisoesDe = (p: Plano, topico: string) => tarefasDe(p).filter((t) => t.tipo === "revisao" && t.topico === topico && t.revisao !== null);
const codigos = (p: Plano) => p.avisos.map((a) => a.codigo);

/** O que vale para todo plano, em qualquer entrada. */
function conferirPlano(e: Entrada, p: Plano) {
  const feitoHoje = minutosDe(e.progresso.filter((x) => x.data === e.hoje));
  expect(p.dias.length).toBe(Math.max(0, numeroDoDia(e.prova.data) - numeroDoDia(e.hoje)));
  p.dias.forEach((d, i) => {
    expect(d.data).toBe(somarDias(e.hoje, i));
    expect(d.data < e.prova.data).toBe(true);
    const cabe = Math.max(0, d.minutosLivres - (i === 0 ? feitoHoje : 0));
    expect(minutosDe(d.tarefas)).toBeLessThanOrEqual(cabe);
    expect(d.tarefas.filter((t) => t.minutos < 15 || t.minutos > 60)).toEqual([]);
  });
  const ids = tarefasDe(p).map((t) => t.id);
  expect(new Set(ids).size).toBe(ids.length);
  const feitas = new Set(e.progresso.filter((x) => x.minutos > 0).map((x) => x.tarefa));
  expect(ids.filter((id) => feitas.has(id))).toEqual([]);
  const estudo = new Map<string, number>();
  for (const t of tarefasDe(p)) if (t.tipo === "estudo") estudo.set(`${t.materia}|${t.topico}`, (estudo.get(`${t.materia}|${t.topico}`) ?? 0) + t.minutos);
  for (const a of p.assuntos) {
    const planejado = estudo.get(`${a.materia}|${a.topico}`) ?? 0;
    if (a.situacao === "feito") expect(planejado).toBe(0);
    else if (a.situacao === "para_o_fim") expect(a.minutosFeitos + planejado).toBeLessThan(a.minutosPrevistos);
    else if (a.minutosFeitos + 15 > a.minutosPrevistos) expect(planejado).toBe(15);
    else expect(Math.abs(a.minutosFeitos + planejado - a.minutosPrevistos)).toBeLessThan(15);
  }
  // Nenhum minuto livre fica vazio enquanto houver o que fazer.
  if (p.assuntos.some((a) => a.situacao !== "para_o_fim") || p.situacao === "nao_cabe") {
    for (const d of p.dias.slice(1)) expect(minutosDe(d.tarefas)).toBe(d.minutosLivres);
  }
  if (p.situacao !== "encerrado") expect(p.situacao === "cabe").toBe(p.assuntos.every((a) => a.situacao !== "para_o_fim"));
}

describe("regra 1: reserva final para revisão geral", () => {
  test("100 dias de 2h: os últimos 25h dos 200h são revisão geral", () => {
    const p = gerarPlano(entrada());
    const geral = tarefasDe(p).filter((t) => t.tipo === "revisao_geral");
    expect(minutosDe(geral)).toBe(0.125 * 100 * 120);
    expect(tarefasDe(p).slice(-geral.length).every((t) => t.tipo === "revisao_geral")).toBe(true);
    expect(new Set(geral.map((t) => t.materia)).size).toBe(3);
  });

  test("fica entre 10 e 15% e no fim, em entradas sorteadas", () => {
    for (const s of SEMENTES) {
      const p = gerarPlano(entradaSorteada(s));
      const total = tempoTotal(p);
      if (total < 210) continue; // Abaixo de 3h30, um passo de 15 minutos não acerta a faixa.
      const tarefas = tarefasDe(p);
      const geral = tarefas.filter((t) => t.tipo === "revisao_geral");
      expect(minutosDe(geral) / total, `semente ${s}`).toBeGreaterThanOrEqual(0.1);
      expect(minutosDe(geral) / total, `semente ${s}`).toBeLessThanOrEqual(0.15);
      expect(tarefas.slice(-geral.length).every((t) => t.tipo === "revisao_geral")).toBe(true);
    }
  });
});

describe("regra 2: tempo por matéria", () => {
  const plano = (a: Partial<Entrada["materias"][number]>, b: Partial<Entrada["materias"][number]>) =>
    gerarPlano(entrada({ materias: [materia("a", 5, a), materia("b", 5, b)] }));

  test("o triplo dos pontos leva cerca do triplo do tempo", () => {
    const p = gerarPlano(entrada({ materias: [materia("a", 20, { peso: 3 }), materia("b", 20, { peso: 1 })] }));
    expect(estudoPorMateria(p, "a") / estudoPorMateria(p, "b")).toBeCloseTo(3, 0);
  });
  test("quem domina estuda menos, e pular vale como nunca estudei", () => {
    const p = gerarPlano(entrada({ materias: [materia("a", 20), materia("b", 20, { nivel: "ja_vi" }), materia("c", 20, { nivel: "domino" })], minutosPorDia: todoDia(180) }));
    // Longe do mínimo e do máximo, o tempo segue 1 : 0,6 : 0,3.
    expect(estudoPorMateria(p, "b") / estudoPorMateria(p, "a")).toBeCloseTo(0.6, 1);
    expect(estudoPorMateria(p, "c") / estudoPorMateria(p, "a")).toBeCloseTo(0.3, 1);
    const pulou = plano({ nivel: null }, { nivel: "nunca" });
    expect(estudoPorMateria(pulou, "a")).toBe(estudoPorMateria(pulou, "b"));
  });
  test("sem peso em nenhuma: contam igual, com aviso (D26)", () => {
    const p = plano({ peso: null }, { peso: null });
    expect(estudoPorMateria(p, "a")).toBe(estudoPorMateria(p, "b"));
    expect(p.avisos).toContainEqual({ codigo: "peso_nao_informado" });
  });
  test("peso ausente só em algumas conta igual às outras, com aviso (D26)", () => {
    const p = plano({ peso: null }, { peso: 3 });
    expect(estudoPorMateria(p, "a")).toBe(estudoPorMateria(p, "b"));
    expect(p.avisos).toContainEqual({ codigo: "peso_ausente_em_algumas", materias: ["a"] });
  });
  test("questões ausentes contam como a média das outras, com aviso", () => {
    const p = gerarPlano(entrada({ materias: [materia("a", 4, { questoes: 10 }), materia("b", 4, { questoes: 30 }), materia("c", 4, { questoes: null }), materia("d", 4, { questoes: 20 })] }));
    expect(estudoPorMateria(p, "c")).toBe(estudoPorMateria(p, "d"));
    expect(p.avisos).toContainEqual({ codigo: "questoes_ausentes_em_algumas", materias: ["c"] });
    expect(codigos(plano({ questoes: null }, { questoes: null }))).toContain("questoes_nao_informadas");
  });
  test("matéria de poucos ou zero pontos não some", () => {
    const p = plano({ questoes: 60, peso: 3 }, { questoes: 0, peso: 1 });
    expect(estudoPorMateria(p, "b")).toBeGreaterThanOrEqual(5 * 30);
    expect(tarefasDe(p).some((t) => t.tipo === "revisao_geral" && t.materia === "b")).toBe(true);
  });
  test("com o mesmo número de assuntos, valer mais nunca dá menos tempo", () => {
    for (const s of SEMENTES) {
      const r = sorteio(s);
      const [qa, qb] = [r.ate(40), r.ate(40)];
      const p = plano({ questoes: Math.max(qa, qb) }, { questoes: Math.min(qa, qb) });
      expect(estudoPorMateria(p, "a"), `semente ${s}`).toBeGreaterThanOrEqual(estudoPorMateria(p, "b"));
    }
  });
});

describe("regra 3: revisões espaçadas", () => {
  test("1, 7 e 30 dias depois de terminar", () => {
    const p = gerarPlano(entrada());
    const fim = tarefasDe(p).find((t) => t.topico === "por-1" && t.terminaAssunto);
    expect(revisoesDe(p, "por-1").map((t) => [t.revisao, t.data])).toEqual([1, 7, 30].map((n) => [n, somarDias(fim?.data ?? "", n)]));
  });
  test("dia de folga passa para o próximo dia livre", () => {
    // Um assunto de 60 a 120 min na sexta termina antes do fim de semana de folga.
    const e = entrada({ minutosPorDia: horas(120), materias: [materia("a", 40)] });
    const p = gerarPlano(e);
    const naSexta = tarefasDe(p).find((t) => t.terminaAssunto && new Date(`${t.data}T00:00:00Z`).getUTCDay() === 5);
    expect(naSexta).toBeDefined();
    expect(revisoesDe(p, naSexta?.topico ?? "")[0]).toMatchObject({ revisao: 1, data: somarDias(naSexta?.data ?? "", 3) });
  });
  test("nunca antes do prazo, nunca duas do mesmo assunto no dia, e antes do conteúdo novo", () => {
    for (const s of SEMENTES) {
      const p = gerarPlano(entradaSorteada(s));
      const fim = new Map(tarefasDe(p).filter((t) => t.terminaAssunto).map((t) => [`${t.materia}|${t.topico}`, numeroDoDia(t.data)]));
      for (const d of p.dias) {
        const rev = d.tarefas.filter((t) => t.revisao !== null);
        expect(new Set(rev.map((t) => `${t.materia}|${t.topico}`)).size).toBe(rev.length);
        for (const t of rev) expect(numeroDoDia(d.data)).toBeGreaterThanOrEqual((fim.get(`${t.materia}|${t.topico}`) ?? Infinity) + (t.revisao ?? 0));
        const ordem = d.tarefas.map((t) => ["revisao", "estudo", "revisao_geral"].indexOf(t.tipo));
        expect(ordem).toEqual([...ordem].sort((a, b) => a - b));
      }
    }
  });
  test("com folga de tempo, todo assunto que termina 40 dias antes da reserva tem as três", () => {
    const p = gerarPlano(entrada({ materias: [materia("a", 10), materia("b", 10)] }));
    const reserva = tarefasDe(p).find((t) => t.tipo === "revisao_geral")?.data ?? "";
    const cedo = tarefasDe(p).filter((t) => t.terminaAssunto && numeroDoDia(reserva) - numeroDoDia(t.data) >= 40);
    expect(cedo.length).toBeGreaterThan(5);
    for (const t of cedo) expect(revisoesDe(p, t.topico ?? "").map((r) => r.revisao)).toEqual([1, 7, 30]);
  });
  test("quando falta tempo, a revisão de 30 dias cede primeiro, antes de qualquer assunto", () => {
    // 60 assuntos de 60 min pedem 60h, e cada revisão de todos, até mais 15h. Antes da reserva há 1h45 por dia.
    const e = (dias: number) => entrada({ materias: [materia("a", 60)], prova: { data: somarDias("2027-01-04", dias), estimativa: false } });
    const quantas = [62, 50, 46, 40].map((d) => gerarPlano(e(d))).map((p) => [p.situacao, p.avisos.find((a) => a.codigo === "revisoes_reduzidas")]);
    expect(quantas).toEqual([
      ["cabe", undefined],
      ["cabe", { codigo: "revisoes_reduzidas", porAssunto: 2 }],
      ["cabe", { codigo: "revisoes_reduzidas", porAssunto: 1 }],
      ["cabe", { codigo: "revisoes_reduzidas", porAssunto: 0 }],
    ]);
  });
});

describe("regra 4: nunca um plano impossível", () => {
  test("vale em entradas sorteadas, inclusive curtas demais", () => {
    let naoCabem = 0;
    for (const s of SEMENTES) {
      const e = entradaSorteada(s);
      const p = gerarPlano(e);
      conferirPlano(e, p);
      if (p.situacao === "nao_cabe") naoCabem++;
    }
    expect(naoCabem).toBeGreaterThan(50);
    expect(naoCabem).toBeLessThan(250);
  });

  const apertado = entrada({
    prova: { data: "2027-01-18", estimativa: false },
    minutosPorDia: horas(60),
    materias: [materia("a", 8, { questoes: 30 }), materia("b", 8, { questoes: 10 }), materia("c", 3, { questoes: 2 })],
  });
  test("não cabe: diz quanto falta, o que resolve e o que fica para o fim, sem tirar matéria", () => {
    // 10 dias de 1h = 600 min. Reserva: 75. Sobram 525 para 19 assuntos de 60 = 1140.
    const p = gerarPlano(apertado);
    expect(p.situacao).toBe("nao_cabe");
    const noPlano = p.assuntos.filter((a) => a.situacao === "no_plano");
    expect(noPlano).toHaveLength(8);
    expect(noPlano.map((a) => a.materia).join("")).toBe("aaaaaabc");
    expect(p.falta?.minutos).toBe(705); // (600 + 705) menos a reserva de 165 = 1140.
    expect(p.falta?.paraOFim).toHaveLength(11);
    expect(p.falta?.paraOFim[0]).toEqual({ materia: "b", topico: "b-2" });
    conferirPlano(apertado, p);
  });
  test("os minutos por semana resolvem, e 30 a menos não", () => {
    const semana = gerarPlano(apertado).falta?.semana;
    expect(semana?.minutos).toBe(660); // duas semanas de 660 = 1320, o primeiro múltiplo que passa de 1305.
    expect(gerarPlano({ ...apertado, minutosPorDia: semana?.minutosPorDia ?? todoDia(0) }).situacao).toBe("cabe");
  });
  test("a semana sugerida sempre cabe, em entradas sorteadas", () => {
    let nulas = 0;
    for (const s of SEMENTES) {
      const e = entradaSorteada(s);
      const semana = minutosPorSemanaNecessarios(e);
      if (!semana) {
        nulas++;
        expect(gerarPlano({ ...e, minutosPorDia: todoDia(720) }).situacao).toBe("nao_cabe");
        continue;
      }
      expect(semana.minutos).toBe(Object.values(semana.minutosPorDia).reduce((a, b) => a + b, 0));
      expect(gerarPlano({ ...e, minutosPorDia: semana.minutosPorDia }).situacao, `semente ${s}`).toBe("cabe");
    }
    expect(nulas).toBeLessThan(100);
  });
  test("sem tempo nem para um assunto de cada matéria, avisa quais", () => {
    const p = gerarPlano({ ...apertado, prova: { data: "2027-01-06", estimativa: false } });
    expect(p.avisos).toContainEqual({ codigo: "materias_sem_estudo", materias: ["c"] });
  });
});

describe("regra 5: refazer com o progresso", () => {
  const semPassado = (p: Plano, data: string) => p.dias.filter((d) => d.data >= data);

  test("fazer tudo no prazo não muda os próximos dias, do começo ao fim", () => {
    for (const s of SEMENTES.slice(0, 80)) {
      const e = entradaSorteada(s);
      const original = gerarPlano(e);
      const passo = Math.max(1, Math.floor(original.dias.length / 12));
      for (let i = 1; i < original.dias.length; i += passo) {
        const hoje = somarDias(e.hoje, i);
        const novo = gerarPlano({ ...e, hoje, progresso: cumprir(original.dias.slice(0, i)) });
        expect(novo.dias, `semente ${s}, dia ${i}`).toEqual(semPassado(original, hoje));
      }
    }
  });
  test("continua valendo depois de um atraso", () => {
    for (const s of SEMENTES.slice(0, 80)) {
      const e = entradaSorteada(s);
      const n = numeroDoDia(e.prova.data) - numeroDoDia(e.hoje);
      if (n < 12) continue;
      const comeco = cumprir(gerarPlano(e).dias.slice(0, 3));
      const volta = somarDias(e.hoje, Math.floor(n / 2));
      const refeito = gerarPlano({ ...e, hoje: volta, progresso: comeco });
      for (const i of [1, 2, 5, Math.floor(refeito.dias.length / 2)]) {
        const hoje = somarDias(volta, i);
        const novo = gerarPlano({ ...e, hoje, progresso: [...comeco, ...cumprir(refeito.dias.slice(0, i))] });
        expect(novo.dias, `semente ${s}, dia ${i}`).toEqual(semPassado(refeito, hoje));
      }
    }
  });
  test("no meio do dia, sobram exatamente as tarefas que faltam", () => {
    const e = entrada({ minutosPorDia: todoDia(240) });
    const p = gerarPlano(e);
    const [primeira, ...outras] = p.dias[0]?.tarefas ?? [];
    if (!primeira) throw new Error("dia vazio");
    const novo = gerarPlano({ ...e, progresso: [feita(primeira, e.hoje)] });
    expect(novo.dias[0]?.tarefas).toEqual(outras);
    expect(novo.dias.slice(1)).toEqual(p.dias.slice(1));
  });
  test("faltar uma semana não acumula nada: a prova fica, e cada dia respeita as horas", () => {
    const e = entrada();
    const p = gerarPlano(e);
    const progresso = cumprir(p.dias.slice(0, 3));
    const atrasada = { ...e, hoje: somarDias(e.hoje, 10), progresso };
    const novo = gerarPlano(atrasada);
    conferirPlano(atrasada, novo);
    expect(novo.dias.at(-1)?.data).toBe(p.dias.at(-1)?.data);
    expect(novo.situacao).toBe("cabe");
    expect(novo.assuntos.filter((a) => a.minutosFeitos > 0).length).toBeGreaterThan(0);
  });
  test("feito em parte: o que falta continua, com id novo", () => {
    const e = entrada();
    const t = gerarPlano(e).dias[0]?.tarefas[0];
    if (!t) throw new Error("dia vazio");
    const novo = gerarPlano({ ...e, hoje: somarDias(e.hoje, 1), progresso: [feita(t, e.hoje, 30)] });
    const a = novo.assuntos.find((x) => x.topico === t.topico);
    const planejado = tarefasDe(novo).filter((x) => x.tipo === "estudo" && x.topico === t.topico);
    expect(a?.minutosFeitos).toBe(30);
    expect(30 + minutosDe(planejado)).toBe(a?.minutosPrevistos);
    expect(planejado.map((x) => x.id)).not.toContain(t.id);
  });
  test("feito fora de ordem conta, e não volta", () => {
    const e = entrada();
    const p = gerarPlano(e);
    const doFim = tarefasDe(p).filter((t) => t.tipo === "estudo" && t.topico === "dir-5");
    const progresso = doFim.map((t) => feita(t, e.hoje));
    const novo = gerarPlano({ ...e, hoje: somarDias(e.hoje, 1), progresso });
    expect(novo.assuntos.find((a) => a.topico === "dir-5")?.situacao).toBe("feito");
    expect(tarefasDe(novo).filter((t) => t.tipo === "estudo" && t.topico === "dir-5")).toEqual([]);
    expect(revisoesDe(novo, "dir-5").map((t) => t.data)).toEqual([1, 7, 30].map((n) => somarDias(e.hoje, n)));
  });
  test("assunto terminado não reabre quando a pessoa ganha tempo", () => {
    const e = entrada({ minutosPorDia: todoDia(60) });
    const p = gerarPlano(e);
    const progresso = cumprir(p.dias.slice(0, 30));
    const terminados = progresso.filter((x) => x.terminouAssunto).length;
    expect(terminados).toBeGreaterThan(1);
    const novo = gerarPlano({ ...e, hoje: somarDias(e.hoje, 30), progresso, minutosPorDia: todoDia(240) });
    expect(novo.assuntos.filter((a) => a.situacao === "feito")).toHaveLength(terminados);
  });
  test("volta depois de muito tempo: as revisões vencidas não tomam o dia nem se repetem", () => {
    const e = entrada({ materias: [materia("a", 30), materia("b", 30)], prova: { data: "2027-12-01", estimativa: false } });
    const dias = gerarPlano(e).dias;
    const feitos = cumprir(dias.slice(0, 150));
    const novo = gerarPlano({ ...e, hoje: somarDias(e.hoje, 200), progresso: feitos });
    for (const d of novo.dias.slice(0, 5)) {
      expect(minutosDe(d.tarefas.filter((t) => t.tipo === "revisao"))).toBeLessThanOrEqual(60);
      expect(d.tarefas.some((t) => t.tipo === "estudo")).toBe(true);
    }
  });
  test("semanas de uso irregular nunca quebram o plano nem perdem o feito", () => {
    for (const s of SEMENTES.slice(0, 60)) {
      const r = sorteio(s + 5_000);
      let e = entradaSorteada(s);
      for (let volta = 0; volta < 12 && e.hoje < e.prova.data; volta++) {
        const p = gerarPlano(e);
        conferirPlano(e, p);
        const doDia = (p.dias[0]?.tarefas ?? []).filter(() => r.um() < 0.7).map((t) => feita(t, e.hoje, r.um() < 0.3 ? r.ate(t.minutos) : t.minutos));
        const adiantada = tarefasDe(p)[r.ate(20)];
        if (adiantada && r.um() < 0.2 && !doDia.some((x) => x.tarefa === adiantada.id)) doDia.push(feita(adiantada, e.hoje));
        const feitosAntes = p.assuntos.filter((a) => a.situacao === "feito").length;
        e = { ...e, hoje: somarDias(e.hoje, r.um() < 0.2 ? 1 + r.ate(8) : 1), progresso: [...e.progresso, ...doDia.reverse()] };
        expect(gerarPlano(e).assuntos.filter((a) => a.situacao === "feito").length).toBeGreaterThanOrEqual(feitosAntes);
      }
    }
  }, 30_000);
});

describe("regra 6: retificação", () => {
  const e = entrada();
  const antes = gerarPlano(e);
  const progresso = cumprir(antes.dias.slice(0, 20));
  const hoje = somarDias(e.hoje, 20);

  test("muda data e conteúdo, mantém o progresso do que continua e avisa do que saiu", () => {
    const nova: Entrada = {
      ...e,
      hoje,
      progresso,
      prova: { data: "2027-04-28", estimativa: false },
      materias: [materia("inf", 2), { ...materia("mat", 5), topicos: [{ id: "mat-nova" }, { id: "mat-2" }] }, materia("por", 5)],
    };
    const depois = gerarPlano(nova);
    conferirPlano(nova, depois);
    const feitos = (p: Plano) => p.assuntos.filter((a) => a.materia === "por").map((a) => a.minutosFeitos);
    const semMudar = gerarPlano({ ...e, hoje, progresso });
    expect(feitos(depois)).toEqual(feitos(semMudar));
    const doSegundo = (p: Plano) => p.assuntos.find((a) => a.topico === "mat-2")?.minutosFeitos;
    expect(doSegundo(depois)).toBe(doSegundo(semMudar));
    expect(feitos(depois).some((m) => m > 0)).toBe(true);
    expect(codigos(depois)).toContain("progresso_ignorado");

    const m = compararPlanos(antes, depois, progresso);
    expect(m.prova).toEqual({ de: antes.prova, para: depois.prova });
    expect(m.assuntosNovos).toEqual([{ materia: "inf", topico: "inf-1" }, { materia: "inf", topico: "inf-2" }, { materia: "mat", topico: "mat-nova" }]);
    expect(m.assuntosRetirados.map((a) => a.topico)).toEqual(["mat-1", "mat-3", "mat-4", "mat-5", "dir-1", "dir-2", "dir-3", "dir-4", "dir-5"]);
  });
  test("nada mudou: comparar com o plano refeito no prazo diz isso", () => {
    expect(compararPlanos(antes, gerarPlano({ ...e, hoje, progresso }), progresso)).toMatchObject({ mudou: false, tarefasAlteradas: [], tarefasRetiradas: [] });
  });
  test("aponta tarefa que mudou de dia e assunto que foi para o fim", () => {
    const depois = gerarPlano({ ...e, prova: { data: "2027-01-10", estimativa: false } });
    const m = compararPlanos(antes, depois);
    expect(m.situacao).toEqual({ de: "cabe", para: "nao_cabe" });
    expect(m.foramParaOFim).toHaveLength(depois.falta?.paraOFim.length ?? -1);
    const refeito = gerarPlano({ ...e, hoje: somarDias(e.hoje, 1) });
    const primeira = antes.dias[0]?.tarefas[0];
    const mudada = compararPlanos(antes, refeito).tarefasAlteradas.find((t) => t.tarefa.id === primeira?.id);
    expect(mudada).toMatchObject({ data: { de: e.hoje, para: somarDias(e.hoje, 1) }, minutos: { de: 60, para: 60 } });
  });
});

describe("regra 7: dia bom de estudar", () => {
  test("alterna as matérias dentro do dia", () => {
    // Uma matéria com 6 vezes os pontos da outra tomaria dias inteiros sem a alternância.
    const materias = [materia("a", 20, { questoes: 60 }), materia("b", 20, { questoes: 10 })];
    const p = gerarPlano(entrada({ materias, minutosPorDia: todoDia(240) }));
    for (const d of p.dias.slice(0, 10)) {
      const m = d.tarefas.filter((t) => t.tipo === "estudo").map((t) => t.materia);
      m.slice(1).forEach((x, i) => expect(x).not.toBe(m[i]));
    }
  });
  test("assunto longo vem em partes numeradas, e só a última termina", () => {
    const partes = tarefasDe(gerarPlano(entrada())).filter((t) => t.tipo === "estudo" && t.topico === "por-1");
    expect(partes.length).toBeGreaterThan(1);
    expect(partes.map((t) => t.parte)).toEqual(partes.map((_, i) => ({ numero: i + 1, total: partes.length })));
    expect(partes.map((t) => t.terminaAssunto)).toEqual(partes.map((_, i) => i === partes.length - 1));
  });
});

describe("fichas reais, não conferidas pelo dono", () => {
  test.each(["anpd-2026", "augusto-correa-2009", "cetesb-medio-2026", "salvador-educacao-2026", "taua-2025"])("%s", (nome) => {
    const e = daFicha(nome);
    const p = gerarPlano(e);
    conferirPlano(e, p);
    expect(p.situacao).toBe("cabe");
    for (const m of e.materias) expect(tarefasDe(p).some((t) => t.materia === m.id && t.tipo === "estudo")).toBe(true);
    const dia30 = somarDias(e.hoje, 30);
    expect(gerarPlano({ ...e, hoje: dia30, progresso: cumprir(p.dias.slice(0, 30)) }).dias).toEqual(p.dias.slice(30));
    const pouco = gerarPlano(daFicha(nome, { minutosPorDia: horas(30) }));
    if (pouco.situacao === "nao_cabe") expect(codigos(pouco)).not.toContain("materias_sem_estudo");
  });
});
