/** Marcar uma tarefa de hoje nunca troca, encurta, cria ou tira as outras de hoje ("não trocar sob o dedo"). */
import { describe, expect, test } from "vitest";
import { gerarPlano, registrar, type Entrada, type Progresso, type Tarefa } from "../src/index.ts";
import { entrada, entradaSorteada, horas, materia, somarDias, sorteio } from "./apoio.ts";

type Sorteio = ReturnType<typeof sorteio>;
const ver = (tarefas: Tarefa[]) => tarefas.map((t) => `${t.id} ${t.tipo} ${t.minutos}`).join("; ");
const deHoje = (e: Entrada, feitas: Progresso[] = []) => gerarPlano({ ...e, progresso: [...e.progresso, ...feitas] }).dias[0]?.tarefas ?? [];

/** Planos curtos, com matéria sem assuntos e passado irregular: é onde o defeito aparecia. */
function comeco(semente: number): Entrada {
  const r = sorteio(semente + 70_000);
  const horizonte = r.um_de([1, 2, 5, 12, 25]);
  const livre = () => (r.um() < 0.3 ? 0 : r.ate(r.um_de([4, 12, 24])) * 30);
  return entrada({
    prova: { data: somarDias("2027-01-04", horizonte + r.ate(6)), estimativa: r.um() < 0.5 },
    materias: Array.from({ length: 1 + r.ate(8) }, (_, i) =>
      materia(`m${i}`, r.um() < 0.3 ? 0 : 1 + r.ate(7), {
        questoes: r.um_de([null, 0, 5, 10, 40]),
        peso: r.um_de([null, 1, 1, 2.5]),
        nivel: r.um_de(["nunca", "ja_vi", "domino", null]),
      }),
    ),
    minutosPorDia: horas(livre(), livre(), livre(), livre(), livre(), livre(), livre()),
  });
}

/** Anda alguns dias fazendo parte das tarefas, algumas pela metade e algumas de outro dia. */
function andar(e: Entrada, dias: number, r: Sorteio): Entrada {
  for (let i = 0; i < dias && somarDias(e.hoje, 1) < e.prova.data; i++) {
    const p = gerarPlano(e);
    const feitas = (p.dias[0]?.tarefas ?? []).filter(() => r.um() < 0.8).map((t) => registrar(t, e.hoje, r.um() < 0.2 ? r.ate(t.minutos) : t.minutos));
    const adiantada = p.dias[1]?.tarefas[0];
    if (adiantada && r.um() < 0.15) feitas.push(registrar(adiantada, e.hoje));
    e = { ...e, hoje: somarDias(e.hoje, 1), progresso: [...e.progresso, ...feitas] };
  }
  return e;
}

/**
 * O plano só depende do conjunto do que foi feito: conferir todos os conjuntos confere toda ordem de marcar e de
 * desmarcar. Com mais de 4 tarefas: cada uma sozinha, e duas ordens sorteadas até o fim.
 */
function conjuntos(n: number, r: Sorteio): number[][] {
  if (n <= 4) return Array.from({ length: 2 ** n - 1 }, (_, x) => Array.from({ length: n }, (_, i) => i).filter((i) => (x + 1) & (1 << i)));
  const ordens = [0, 1].map(() => Array.from({ length: n }, (_, i) => [r.um(), i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i));
  return [...Array.from({ length: n }, (_, i) => [i]), ...ordens.flatMap((o) => o.slice(1).map((_, i) => o.slice(0, i + 2)))];
}

function medir(casos: Iterable<[string, Entrada]>, minutos: (t: Tarefa, r: Sorteio) => number = (t) => t.minutos) {
  const r = sorteio(1);
  const erros: string[] = [];
  const vistos = { total: 0, vesperas: 0, semAssuntos: 0, revisoes: 0, gerais: 0 };
  for (const [nome, e] of casos) {
    const hoje = deHoje(e);
    if (!hoje.length) continue;
    if (somarDias(e.hoje, 1) === e.prova.data) vistos.vesperas++;
    if (hoje.some((t) => t.topico === null && t.tipo === "estudo")) vistos.semAssuntos++;
    if (hoje.some((t) => t.tipo === "revisao")) vistos.revisoes++;
    if (hoje.some((t) => t.tipo === "revisao_geral")) vistos.gerais++;
    for (const c of conjuntos(hoje.length, r)) {
      vistos.total++;
      const depois = deHoje(e, c.map((i) => registrar(hoje[i] as Tarefa, e.hoje, minutos(hoje[i] as Tarefa, r))));
      const esperado = hoje.filter((_, i) => !c.includes(i));
      if (ver(depois) !== ver(esperado)) erros.push(`${nome}, marcadas ${c.join(",")}: esperado [${ver(esperado)}], veio [${ver(depois)}]`);
    }
  }
  return { ...vistos, falhas: erros.length, exemplos: erros.slice(0, 3) };
}

function* sorteados(de: number, ate: number): Generator<[string, Entrada]> {
  for (let s = de; s <= ate; s++) {
    const r = sorteio(s);
    const inicio = s % 4 === 0 ? entradaSorteada(s) : comeco(s);
    const noFim = Math.round((Date.parse(inicio.prova.data) - Date.parse(inicio.hoje)) / 86_400_000) - 1;
    yield [`semente ${s}`, andar(inicio, s % 3 === 0 ? 0 : s % 3 === 1 ? Math.min(noFim, 12) : r.ate(Math.min(noFim, 12)), r)];
  }
}

describe("marcar não muda as outras de hoje", () => {
  test.each([1, 101, 201, 301, 401, 501, 601, 701, 801].map((de) => [de, de + 99] as const))("inteiras, em qualquer ordem, e desmarcar: sementes %i a %i", (de, ate) => {
    const r = medir(sorteados(de, ate));
    expect(r).toMatchObject({ falhas: 0, exemplos: [] });
    expect(Math.min(r.vesperas, r.semAssuntos, r.revisoes, r.gerais)).toBeGreaterThan(5);
    expect(r.total).toBeGreaterThan(600);
  });
  test("feitas em parte: o que faltou vai para os próximos dias", () => {
    expect(medir(sorteados(1, 150), (t, r) => (r.um() < 0.6 ? 1 + r.ate(t.minutos - 1) : t.minutos))).toMatchObject({ falhas: 0, exemplos: [] });
  });
  test("feitas em mais tempo que o previsto", () => {
    expect(medir(sorteados(301, 450), (t, r) => t.minutos + r.ate(90))).toMatchObject({ falhas: 0, exemplos: [] });
  });

  test("na véspera, com matéria sem assuntos e o dia quase cheio, não surge reforço no lugar do estudo", () => {
    const e = entrada({
      hoje: "2027-12-30",
      prova: { data: "2027-12-31", estimativa: true },
      materias: [materia("m1", 4), materia("m8", 0), materia("m9", 2)],
      minutosPorDia: horas(420, 720, 390, 570, 0),
      progresso: [{ tarefa: "estudo:t:m1-3:1", data: "2027-12-29", minutos: 45, terminouAssunto: true }],
    });
    expect(medir([["véspera", e]])).toMatchObject({ vesperas: 1, semAssuntos: 1, falhas: 0, exemplos: [] });
  });

  test("os próximos dias, a situação e o que falta também não mudam, com uma ou com várias marcadas", () => {
    let vistos = 0;
    for (const [nome, e] of sorteados(1, 150)) {
      const r = sorteio(vistos);
      const fazer = deHoje(e).filter(() => r.um() < 0.6).map((t) => registrar(t, e.hoje));
      if (fazer.length < 2) continue;
      vistos++;
      const com = (feitas: Progresso[]) => gerarPlano({ ...e, progresso: [...e.progresso, ...feitas] });
      const todas = com(fazer);
      expect(com([...fazer].reverse()), nome).toEqual(todas);
      const uma = com(fazer.slice(-1));
      expect([uma.dias.slice(1), uma.situacao, uma.falta], nome).toEqual([todas.dias.slice(1), todas.situacao, todas.falta]);
    }
    expect(vistos).toBeGreaterThan(50);
  });

  test("o que a tela mostra do assunto espera a tarefa ser feita", () => {
    const e = entrada({ minutosPorDia: horas(240), prova: { data: "2027-01-13", estimativa: false } });
    const [primeira, ...outras] = deHoje(e);
    const p = gerarPlano({ ...e, progresso: [registrar(primeira as Tarefa, e.hoje)] });
    const final = outras.find((t) => t.terminaAssunto && t.topico !== primeira?.topico) as Tarefa;
    expect(p.dias[0]?.tarefas).toEqual(outras);
    expect(p.assuntos.find((a) => a.topico === final.topico)).toMatchObject({ situacao: "no_plano", minutosFeitos: 0 });
  });

  test("tarefa adiantada gasta o dia: as de hoje que ainda cabem ficam iguais, sem passar das horas", () => {
    const e = entrada();
    const p = gerarPlano(e);
    const hoje = p.dias[0]?.tarefas ?? [];
    const adiantada = p.dias[1]?.tarefas[0] as Tarefa;
    const ficam = deHoje(e, [registrar(adiantada, e.hoje)]);
    expect(ficam).toEqual(hoje.slice(0, ficam.length));
    expect(ficam.reduce((a, t) => a + t.minutos, adiantada.minutos)).toBeLessThanOrEqual(120);
    expect(medir([["adiantada", { ...e, progresso: [registrar(adiantada, e.hoje)] }]])).toMatchObject({ falhas: 0 });
  });
});
