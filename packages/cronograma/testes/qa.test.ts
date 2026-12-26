/** Os defeitos que o QA achou no motor, um teste para cada, com a reprodução dele. */
import { describe, expect, test } from "vitest";
import { compararPlanos, gerarPlano, minutosPorSemanaNecessarios, registrar, type Entrada, type Plano, type Tarefa } from "../src/index.ts";
import { valorDasMaterias } from "../src/valor.ts";
import { cumprir, daFicha, entrada, entradaSorteada, feita, horas, materia, minutosDe, SEMENTES, somarDias, sorteio, tarefasDe, todoDia } from "./apoio.ts";

const comum = (resto: Partial<Entrada> = {}) =>
  entrada({
    prova: { data: "2027-04-04", estimativa: false },
    materias: [
      materia("port", 10, { questoes: 20 }),
      materia("rlm", 8),
      materia("info", 10),
      materia("const", 6, { peso: 2 }),
      materia("adm", 8, { questoes: 15, peso: 2 }),
      materia("esp", 6, { questoes: 15, peso: 3 }),
    ],
    ...resto,
  });
const ficha = (nome: string, minutos: number, dias: number) => {
  const e = daFicha(nome, { minutosPorDia: todoDia(minutos) });
  return { ...e, prova: { ...e.prova, data: somarDias(e.hoje, dias) } };
};
const codigos = (p: Plano) => p.avisos.map((a) => a.codigo);
const assunto = (p: Plano, topico: string) => p.assuntos.find((a) => a.topico === topico);
const revisoes = (p: Plano) => [1, 7, 30].map((dias) => tarefasDe(p).filter((t) => t.revisao === dias).length);

/** Parte dos minutos que está na matéria errada, em %, comparando com a parte dos pontos. */
function foraDoLugar(e: Entrada, p: Plano, conta: (t: Tarefa) => boolean) {
  const valores = valorDasMaterias(e.materias).valores.map((v) => v.valor);
  const soma = valores.reduce((a, b) => a + b, 0);
  const tarefas = tarefasDe(p).filter(conta);
  const total = minutosDe(tarefas);
  return 50 * e.materias.reduce((a, m, i) => a + Math.abs(minutosDe(tarefas.filter((t) => t.materia === m.id)) / total - (valores[i] as number) / soma), 0);
}

describe("A1: com tempo apertado, o estudo segue os pontos", () => {
  test.each<[string, Entrada, number]>([
    ["comum, 1h e 90 dias (era 29%)", comum({ minutosPorDia: todoDia(60) }), 5],
    ["CETESB, 1h e 90 dias (era 46%)", ficha("cetesb-medio-2026", 60, 90), 12],
    ["CETESB, 2h e 90 dias (era 22%)", ficha("cetesb-medio-2026", 120, 90), 4],
    ["CETESB, 2h e 30 dias, em que nem tudo cabe (era 38%)", ficha("cetesb-medio-2026", 120, 30), 6],
  ])("%s", (_, e, limite) => {
    const p = gerarPlano(e);
    expect(foraDoLugar(e, p, (t) => t.tipo === "estudo")).toBeLessThan(limite);
    for (const a of p.assuntos) if (a.situacao === "no_plano") expect(a.minutosPrevistos).toBeGreaterThanOrEqual(30);
  });

  test("perder um dia, num plano no limite, tira no máximo dois assuntos", () => {
    let e = ficha("cetesb-medio-2026", 60, 90);
    for (let dia = 0; dia < 60; dia++) {
      const p = gerarPlano(e);
      const amanha = somarDias(e.hoje, 1);
      const deFora = (x: Plano) => x.assuntos.filter((a) => a.situacao === "para_o_fim").length;
      expect(deFora(gerarPlano({ ...e, hoje: amanha })) - deFora(p), `dia ${dia}`).toBeLessThanOrEqual(2);
      e = { ...e, hoje: amanha, progresso: [...e.progresso, ...cumprir(p.dias.slice(0, 1))] };
    }
  });
});

describe("A2: a última parte só termina o assunto com as anteriores feitas", () => {
  const e = comum();
  const partes = tarefasDe(gerarPlano(e)).filter((t) => t.tipo === "estudo" && t.topico === "esp-1");
  const ultima = partes.at(-1) as Tarefa;
  const amanha = { ...e, hoje: somarDias(e.hoje, 1) };

  test("marcar a última antes da primeira: as outras continuam no plano, e terminam o assunto", () => {
    expect(partes.length).toBeGreaterThan(2);
    const p = gerarPlano({ ...amanha, progresso: [feita(ultima, e.hoje)] });
    const faltam = tarefasDe(p).filter((t) => t.tipo === "estudo" && t.topico === "esp-1");
    expect(assunto(p, "esp-1")?.situacao).toBe("no_plano");
    expect(faltam.map((t) => t.id)).toEqual(partes.slice(0, -1).map((t) => t.id));
    const fim = gerarPlano({ ...amanha, progresso: [ultima, ...faltam].map((t) => feita(t, e.hoje)) });
    expect(assunto(fim, "esp-1")).toMatchObject({ situacao: "feito", minutosFeitos: minutosDe([ultima, ...faltam]) });
  });
  test("desmarcar a primeira depois: ela volta ao plano", () => {
    const todas = partes.map((t) => feita(t, e.hoje));
    expect(assunto(gerarPlano({ ...amanha, progresso: todas }), "esp-1")?.situacao).toBe("feito");
    const p = gerarPlano({ ...amanha, progresso: todas.slice(1) });
    expect(assunto(p, "esp-1")?.situacao).toBe("no_plano");
    expect(tarefasDe(p).find((t) => t.topico === "esp-1")?.id).toBe(partes[0]?.id);
  });
});

describe("A3: quem para antes também termina", () => {
  // Pior caso: quem chama só diz que terminou se a tarefa foi feita inteira. Com `registrar`, é mais rápido.
  test.each<[string, (minutos: number) => number]>([
    ["5 min a menos por tarefa", (m) => m - 5],
    ["90% de cada tarefa", (m) => Math.floor(m * 0.9)],
    ["metade de cada tarefa", (m) => Math.ceil(m / 2)],
  ])("%s", (_, fazer) => {
    for (const comRegistrar of [false, true]) {
      let e = comum();
      let feitas = 0;
      for (let dia = 0; dia < 90; dia++) {
        const hoje = somarDias("2027-01-04", dia);
        const tarefas = gerarPlano({ ...e, hoje }).dias[0]?.tarefas ?? [];
        feitas += tarefas.filter((t) => t.revisao !== null).length;
        e = { ...e, progresso: [...e.progresso, ...tarefas.map((t) => (comRegistrar ? registrar(t, hoje, fazer(t.minutos)) : feita(t, hoje, fazer(t.minutos))))] };
      }
      const p = gerarPlano({ ...e, hoje: e.prova.data });
      expect(p.assuntos.filter((a) => a.minutosFeitos > 0)).toHaveLength(48);
      expect(p.assuntos.filter((a) => a.situacao === "feito").length).toBeGreaterThanOrEqual(comRegistrar ? 48 : 46);
      expect(feitas).toBeGreaterThan(100);
    }
  });
  test("registrar: faltando menos de 15 min termina, e 0 minuto nunca", () => {
    const t = tarefasDe(gerarPlano(comum())).find((x) => x.terminaAssunto && x.minutos === 60) as Tarefa;
    expect([60, 46, 45, 0].map((m) => registrar(t, "2027-01-04", m).terminouAssunto)).toEqual([true, true, false, false]);
    expect(registrar({ ...t, minutos: 15 }, "2027-01-04", 0).terminouAssunto).toBe(false);
    expect(registrar({ ...t, terminaAssunto: false }, "2027-01-04").terminouAssunto).toBe(false);
  });
});

test("M1: com tempo de sobra, estudo e reforço juntos seguem os pontos", () => {
  // CETESB: uma matéria vale 67% e levava 26%. Chega a 45%, porque o reforço alterna as matérias.
  const casos: [Entrada, number][] = [
    [comum({ minutosPorDia: todoDia(240), prova: { data: "2027-07-03", estimativa: false } }), 8],
    [ficha("augusto-correa-2009", 240, 180), 7],
    [ficha("cetesb-medio-2026", 240, 180), 25],
  ];
  for (const [e, limite] of casos) {
    const p = gerarPlano(e);
    expect(codigos(p)).toContain("sobra_tempo");
    expect(foraDoLugar(e, p, (t) => t.tipo !== "revisao_geral")).toBeLessThan(limite);
  }
});

describe("M2: as revisões cedem na ordem certa", () => {
  test("ANPD, 1h e 90 dias: o tempo vai para as de 1 dia (era 0, 9 e 30)", () => {
    const [r1 = 0, r7, r30] = revisoes(gerarPlano(ficha("anpd-2026", 60, 90)));
    expect(r1).toBeGreaterThan(30);
    expect([r7, r30]).toEqual([0, 0]);
  });
  test("a de 30 dias, que a data não permite, não tira tempo do estudo", () => {
    // 30 dias de 4h: antes, 1/4 do tempo virava reforço no fim.
    const p = gerarPlano(comum({ minutosPorDia: todoDia(240), prova: { data: "2027-02-03", estimativa: false } }));
    expect(revisoes(p)[2]).toBe(0);
    expect(minutosDe(tarefasDe(p).filter((t) => t.tipo === "revisao" && t.revisao === null))).toBeLessThan(60);
  });
});

describe("M3: a sugestão de horas", () => {
  const e = comum({ minutosPorDia: horas(0, 0, 0, 0, 0, 120, 0) });
  const falta = gerarPlano(e).falta;

  test("quem só tem sábado não recebe um sábado de mais de 4 horas", () => {
    expect(falta?.semana?.minutosPorDia.sab).toBe(240);
    expect(Math.max(...Object.values(falta?.semanaComRevisoes?.minutosPorDia ?? { nada: 999 }))).toBeLessThanOrEqual(240);
    expect(gerarPlano({ ...e, minutosPorDia: falta?.semana?.minutosPorDia ?? todoDia(0) }).situacao).toBe("cabe");
  });
  test("a segunda conta traz as revisões de 1 e 7 dias", () => {
    const com = falta?.semanaComRevisoes;
    expect(com).toEqual(minutosPorSemanaNecessarios(e, { comRevisoes: true }));
    expect(com?.minutos).toBeGreaterThan(falta?.semana?.minutos ?? Infinity);
    const p = gerarPlano({ ...e, minutosPorDia: com?.minutosPorDia ?? todoDia(0) });
    const reduzidas = p.avisos.find((a) => a.codigo === "revisoes_reduzidas");
    expect(reduzidas === undefined || reduzidas.porAssunto === 2).toBe(true);
    const [r1, r7] = revisoes(p);
    expect(r1).toBeGreaterThanOrEqual(44);
    expect(r7).toBeGreaterThanOrEqual(38);
  });
});

test("M4: marcar uma tarefa fora de ordem não muda as outras de hoje", () => {
  let casos = 0;
  let mudou = 0;
  const ver = (tarefas: Tarefa[]) => JSON.stringify(tarefas.map((t) => [t.id, t.minutos]));
  for (const semente of SEMENTES.slice(0, 150)) {
    const inicio = entradaSorteada(semente);
    const { dias } = gerarPlano(inicio);
    for (const parte of [0, 0.5, 0.9]) {
      const i = Math.floor(dias.length * parte);
      const e = { ...inicio, hoje: somarDias(inicio.hoje, i), progresso: cumprir(dias.slice(0, i)) };
      const hoje = gerarPlano(e).dias[0]?.tarefas ?? [];
      for (const t of hoje) {
        casos++;
        const depois = gerarPlano({ ...e, progresso: [...e.progresso, feita(t, e.hoje)] }).dias[0]?.tarefas ?? [];
        if (ver(depois) !== ver(hoje.filter((x) => x !== t))) mudou++;
      }
    }
  }
  expect(casos).toBeGreaterThan(900);
  // Sobra um caso raro: num plano que não cabe, começar o assunto que ficaria de fora o traz para a frente.
  expect(mudou / casos).toBeLessThan(0.005);
});

test("M5: a matéria sem assuntos que ganha assuntos na retificação mantém o que foi feito", () => {
  const e = comum({ materias: [materia("nova", 0), materia("port", 5)] });
  const progresso = [1, 2, 3].map((n) => ({ tarefa: `estudo:m:nova:${n}`, data: e.hoje, minutos: 60, terminouAssunto: n === 3 }));
  const depois = { ...e, hoje: somarDias(e.hoje, 1), materias: [materia("nova", 5), materia("port", 5)], progresso };
  const p = gerarPlano(depois);
  expect(codigos(p)).not.toContain("progresso_ignorado");
  expect(p.assuntos.filter((a) => a.materia === "nova").map((a) => a.minutosFeitos)).toEqual([45, 45, 30, 30, 30]);
  const i = 10;
  expect(gerarPlano({ ...depois, hoje: somarDias(depois.hoje, i), progresso: [...progresso, ...cumprir(p.dias.slice(0, i))] }).dias).toEqual(p.dias.slice(i));
});

test("depois de uso irregular, com minutos quebrados e partes fora de ordem, cumprir o plano não o muda", () => {
  let conferidos = 0;
  for (const semente of SEMENTES.slice(0, 150)) {
    const r = sorteio(semente + 9_000);
    let e = entradaSorteada(semente);
    for (let volta = 0; volta < 8 && e.hoje < e.prova.data; volta++) {
      const p = gerarPlano(e);
      const feitos = (p.dias[0]?.tarefas ?? []).filter(() => r.um() < 0.7).map((t) => registrar(t, e.hoje, r.um() < 0.3 ? r.ate(t.minutos) : t.minutos));
      const adiantada = tarefasDe(p)[r.ate(30)];
      if (adiantada && r.um() < 0.3 && !feitos.some((x) => x.tarefa === adiantada.id)) feitos.push(registrar(adiantada, e.hoje));
      e = { ...e, hoje: somarDias(e.hoje, 1 + r.ate(3)), progresso: [...e.progresso, ...feitos] };
    }
    if (e.hoje >= e.prova.data) continue;
    const { dias } = gerarPlano(e);
    for (const i of [1, 3, Math.floor(dias.length / 2)].filter((x) => x < dias.length)) {
      conferidos++;
      expect(gerarPlano({ ...e, hoje: somarDias(e.hoje, i), progresso: [...e.progresso, ...cumprir(dias.slice(0, i))] }).dias, `semente ${semente}, dia ${i}`).toEqual(dias.slice(i));
    }
  }
  expect(conferidos).toBeGreaterThan(250);
}, 30_000);

describe("gravidade baixa", () => {
  test("véspera com tudo feito não avisa que falta tempo livre", () => {
    const e = comum({ hoje: "2027-04-03" });
    const p = gerarPlano({ ...e, progresso: cumprir(gerarPlano(e).dias) });
    expect(tarefasDe(p)).toEqual([]);
    expect(codigos(p)).not.toContain("sem_minutos_livres");
  });
  test("prova hoje: encerrado, sem falta nem sugestão", () => {
    const p = gerarPlano(comum({ hoje: "2027-04-04" }));
    expect([p.situacao, p.falta]).toEqual(["encerrado", null]);
    expect(codigos(p)).toEqual(["prova_hoje"]);
  });
  test("revisão com 0 minuto não conta como feita", () => {
    const e = comum();
    const dias = gerarPlano(e).dias;
    const i = dias.findIndex((d) => d.tarefas.some((t) => t.revisao === 1));
    const revisao = dias[i]?.tarefas.find((t) => t.revisao === 1) as Tarefa;
    const p = gerarPlano({ ...e, hoje: somarDias(e.hoje, i), progresso: [...cumprir(dias.slice(0, i)), feita(revisao, somarDias(e.hoje, i), 0)] });
    expect(p.dias[0]?.tarefas.map((t) => t.id)).toContain(revisao.id);
  });
  test("número de parte absurdo não vira total de partes", () => {
    const p = gerarPlano(comum({ progresso: [{ tarefa: "estudo:t:esp-1:999999", data: "2027-01-03", minutos: 15, terminouAssunto: false }] }));
    expect(assunto(p, "esp-1")?.situacao).toBe("no_plano");
    const partes = tarefasDe(p).filter((t) => t.tipo === "estudo" && t.topico === "esp-1");
    expect(partes.map((t) => t.parte)).toEqual(partes.map((_, i) => ({ numero: i + 1, total: partes.length + 1 })));
  });
  test("a comparação diz que o assunto trocou de matéria", () => {
    const [a, b] = [materia("a", 3), materia("b", 3)];
    const antes = gerarPlano(entrada({ materias: [a, b] }));
    const depois = gerarPlano(entrada({ materias: [{ ...a, topicos: a.topicos.slice(1) }, { ...b, topicos: [...b.topicos, { id: "a-1" }] }] }));
    expect(compararPlanos(antes, depois)).toMatchObject({ mudou: true, assuntosMovidos: [{ topico: "a-1", de: "a", para: "b" }], assuntosNovos: [], assuntosRetirados: [] });
  });
});
