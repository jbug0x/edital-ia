import { describe, expect, test } from "vitest";
import { compararPlanos, EntradaInvalida, gerarPlano, type Entrada, type Plano, type Progresso, type Tarefa } from "../src/index.ts";
import { daFicha, entrada, entradaSorteada, feita, horas, materia, SEMENTES, somarDias, tarefasDe, todoDia } from "./apoio.ts";

/** Edital inventado, com matérias de tamanhos e valores diferentes: 6 matérias, 48 assuntos, prova em 90 dias. */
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

type Pessoa = (dia: number, plano: Plano, hoje: string) => Progresso[];
const tudo = (tarefas: Tarefa[], data: string) => tarefas.map((t) => feita(t, data));

/** Abre o app todo dia até a véspera. Em cada dia, confere que o plano respeita as horas e o que já foi feito. */
function viver(inicio: Entrada, pessoa: Pessoa, mudar: (dia: number, e: Entrada) => Entrada = (_, e) => e) {
  let e = inicio;
  let plano = gerarPlano(e);
  const total = plano.dias.length;
  for (let dia = 0; dia < total; dia++) {
    const hoje = somarDias(inicio.hoje, dia);
    e = mudar(dia, { ...e, hoje });
    plano = gerarPlano(e);
    const feitas = new Set(e.progresso.map((p) => p.tarefa));
    const estudadoHoje = e.progresso.filter((p) => p.data === hoje).reduce((a, p) => a + p.minutos, 0);
    expect(plano.dias).toHaveLength(total - dia);
    plano.dias.forEach((d, i) => {
      const minutos = d.tarefas.reduce((a, t) => a + t.minutos, 0);
      expect(minutos).toBeLessThanOrEqual(Math.max(0, d.minutosLivres - (i === 0 ? estudadoHoje : 0)));
      for (const t of d.tarefas) expect(feitas.has(t.id), t.id).toBe(false);
    });
    e = { ...e, progresso: [...e.progresso, ...pessoa(dia, plano, hoje)] };
  }
  const fim = gerarPlano(e);
  return { feitos: fim.assuntos.filter((a) => a.situacao === "feito").length, total: fim.assuntos.length };
}

describe("pessoas usando o app até a prova", () => {
  const hojeTudo: Pessoa = (_, p, hoje) => tudo(p.dias[0]?.tarefas ?? [], hoje);

  test.each<[string, Pessoa]>([
    ["some por 3 semanas e volta", (dia, p, hoje) => (dia >= 30 && dia < 51 ? [] : hojeTudo(dia, p, hoje))],
    ["estuda dia sim, dia não, adiantando as tarefas de amanhã", (dia, p, hoje) => (dia % 2 ? [] : tudo(p.dias.slice(0, 2).flatMap((d) => d.tarefas), hoje))],
    ["pula todas as revisões", (_, p, hoje) => tudo((p.dias[0]?.tarefas ?? []).filter((t) => t.tipo !== "revisao"), hoje)],
    ["faz metade das tarefas longas", (_, p, hoje) => (p.dias[0]?.tarefas ?? []).map((t) => feita(t, hoje, t.minutos > 15 ? Math.ceil(t.minutos / 2) : 15))],
  ])("%s: com 2h por dia, termina todos os assuntos", (_, pessoa) => {
    const r = viver(comum(), pessoa);
    expect(r.feitos).toBe(r.total);
  });

  test("só fim de semana, com 4h por dia: termina tudo, e as revisões de 1 e 7 dias que cabem antes da reserva acontecem", () => {
    const e = comum({ minutosPorDia: horas(0, 0, 0, 0, 0, 240, 240) });
    const r = viver(e, hojeTudo);
    expect(r.feitos).toBe(r.total);
    const tarefas = tarefasDe(gerarPlano(e));
    const reserva = tarefas.find((t) => t.tipo === "revisao_geral")?.data ?? "";
    for (const fim of tarefas.filter((t) => t.terminaAssunto)) {
      const feitas = tarefas.filter((t) => t.topico === fim.topico && t.revisao !== null).map((t) => t.revisao);
      // Com uma semana de folga: quem só estuda no fim de semana faz a revisão no fim de semana seguinte ao prazo.
      for (const dias of [1, 7]) if (somarDias(fim.data, dias + 7) < reserva) expect(feitas, `${fim.topico} em ${fim.data}`).toContain(dias);
    }
  });

  test("passa a ter mais horas no meio: termina tudo", () => {
    const r = viver(comum({ minutosPorDia: todoDia(60) }), hojeTudo, (dia, e) => (dia >= 45 ? { ...e, minutosPorDia: todoDia(240) } : e));
    expect(r.feitos).toBe(r.total);
  });

  test("estudar na folga vale, e a folga continua sem tarefas", () => {
    const e = comum({ hoje: "2027-01-09", minutosPorDia: horas(120) });
    const tarefa = gerarPlano(e).dias[2]?.tarefas[0] as Tarefa;
    const p = gerarPlano({ ...e, progresso: [feita(tarefa, e.hoje)] });
    expect(p.dias[0]?.tarefas).toEqual([]);
    expect(p.assuntos.find((a) => a.topico === tarefa.topico)?.minutosFeitos).toBe(tarefa.minutos);
    expect(tarefasDe(p).some((t) => t.id === tarefa.id)).toBe(false);
  });

  test("desmarcar a única tarefa de ontem traz a mesma tarefa de volta", () => {
    const e = comum();
    const [primeira, ...outras] = gerarPlano(e).dias[0]?.tarefas as Tarefa[];
    const p = gerarPlano({ ...e, hoje: somarDias(e.hoje, 1), progresso: tudo(outras, e.hoje) });
    expect(tarefasDe(p).map((t) => t.id)).toContain(primeira?.id);
  });
});

test.each(["anpd-2026", "augusto-correa-2009", "cetesb-medio-2026", "salvador-educacao-2026", "taua-2025"])(
  "um dia perdido mantém pelo menos 65% da semana seguinte: %s",
  (ficha) => {
    const semana = (p: Plano) => {
      const minutos = new Map<string, number>();
      for (const t of p.dias.slice(0, 7).flatMap((d) => d.tarefas)) {
        const assunto = `${t.tipo} ${t.topico ?? t.materia}`;
        minutos.set(assunto, (minutos.get(assunto) ?? 0) + t.minutos);
      }
      return minutos;
    };
    for (const minutos of [60, 120, 240]) {
      let e = daFicha(ficha, { minutosPorDia: todoDia(minutos) });
      for (let dia = 0; dia < 60; dia++) {
        const p = gerarPlano(e);
        const amanha = somarDias(e.hoje, 1);
        const antes = semana(p);
        const depois = semana(gerarPlano({ ...e, hoje: amanha }));
        const iguais = [...antes].reduce((a, [assunto, m]) => a + Math.min(m, depois.get(assunto) ?? 0), 0);
        expect(iguais / (7 * minutos), `${minutos} min, dia ${dia}`).toBeGreaterThanOrEqual(0.65);
        e = { ...e, hoje: amanha, progresso: [...e.progresso, ...tudo(p.dias[0]?.tarefas ?? [], e.hoje)] };
      }
    }
  },
);

test("os minutos que faltam são exatos: com eles cabe, com 30 a menos não", () => {
  const nomes = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"] as const;
  let conferidos = 0;
  for (const semente of SEMENTES) {
    const e = entradaSorteada(semente);
    const p = gerarPlano(e);
    // Até 7 dias, cada dia da semana aparece uma vez, e dá para somar minutos sem repetir.
    if (!p.falta || p.dias.length > 7) continue;
    const com = (extra: number) => {
      const minutosPorDia = { ...e.minutosPorDia };
      for (const d of p.dias) {
        const nome = nomes[new Date(`${d.data}T00:00:00Z`).getUTCDay()] as (typeof nomes)[number];
        const soma = Math.min(720 - minutosPorDia[nome], extra);
        minutosPorDia[nome] += soma;
        extra -= soma;
      }
      return extra > 0 ? null : gerarPlano({ ...e, minutosPorDia }).situacao;
    };
    const falta = Math.ceil(p.falta.minutos / 30) * 30;
    if (com(falta) === null) continue;
    conferidos++;
    expect([com(falta), com(falta - 30)], `semente ${semente}`).toEqual(["cabe", "nao_cabe"]);
  }
  expect(conferidos).toBeGreaterThan(20);
});

describe("retificação, conferida com contas próprias", () => {
  const e = comum();
  const progresso = gerarPlano(e).dias.slice(0, 20).flatMap((d) => tudo(d.tarefas, d.data));
  const agora = { ...e, hoje: somarDias(e.hoje, 20), progresso };
  const antes = gerarPlano(agora);

  test.each<[string, Partial<Entrada>]>([
    ["prova antes", { prova: { data: "2027-02-05", estimativa: false } }],
    ["prova depois", { prova: { data: "2027-06-14", estimativa: false } }],
    ["matéria entra", { materias: [...e.materias, materia("nova", 5)] }],
    ["matéria sai", { materias: e.materias.slice(1) }],
    ["só a estimativa", { prova: { ...e.prova, estimativa: true } }],
  ])("%s: a comparação não esconde nem inventa", (_, retificacao) => {
    const depois = gerarPlano({ ...agora, ...retificacao });
    const m = compararPlanos(antes, depois, progresso);
    const de = new Map(tarefasDe(antes).map((t) => [t.id, t]));
    const para = new Map(tarefasDe(depois).map((t) => [t.id, t]));
    expect(m.mudou).toBe(true);
    expect(m.tarefasNovas.map((t) => t.tarefa.id).sort()).toEqual([...para.keys()].filter((id) => !de.has(id)).sort());
    expect(m.tarefasRetiradas.map((t) => t.tarefa.id).sort()).toEqual([...de.keys()].filter((id) => !para.has(id)).sort());
    const alteradas = [...para.values()].filter((t) => de.has(t.id) && (de.get(t.id)?.data !== t.data || de.get(t.id)?.minutos !== t.minutos));
    expect(m.tarefasAlteradas.map((t) => t.tarefa.id).sort()).toEqual(alteradas.map((t) => t.id).sort());

    const eram = new Map(antes.assuntos.map((a) => [a.topico, a]));
    const sao = new Map(depois.assuntos.map((a) => [a.topico, a]));
    expect(m.assuntosNovos.map((a) => a.topico)).toEqual([...sao.keys()].filter((t) => !eram.has(t)));
    expect(m.assuntosRetirados.map((a) => a.topico)).toEqual([...eram.keys()].filter((t) => !sao.has(t)));
    // O progresso do que continua no edital não se perde.
    for (const [topico, a] of sao) expect(a.minutosFeitos).toBe(eram.get(topico)?.minutosFeitos ?? 0);
    for (const [topico, a] of eram) if (a.situacao === "feito" && sao.has(topico)) expect(sao.get(topico)?.situacao).toBe("feito");
  });
});

describe("entrada hostil", () => {
  const recusa = (bruta: unknown) => expect(() => gerarPlano(bruta as Entrada)).toThrow(EntradaInvalida);

  test.each([NaN, Infinity, -Infinity, -1, 1e308, "10", undefined])("número %s", (v) => {
    recusa({ ...comum(), materias: [{ ...materia("a", 2), questoes: v }] });
    recusa({ ...comum(), materias: [{ ...materia("a", 2), peso: v }] });
    recusa({ ...comum(), minutosPorDia: { ...todoDia(60), seg: v } });
    recusa({ ...comum(), progresso: [{ tarefa: "x", data: "2027-01-04", minutos: v, terminouAssunto: false }] });
  });

  test("texto gigante, listas gigantes e chave __proto__", () => {
    recusa({ ...comum(), materias: [materia("a", 2, { nome: "x".repeat(5_000_000) })] });
    recusa({ ...comum(), progresso: [{ tarefa: `estudo:t:${":".repeat(5_000_000)}`, data: "2027-01-04", minutos: 1, terminouAssunto: false }] });
    recusa({ ...comum(), materias: [materia("a", 100_000)] });
    recusa({ ...comum(), progresso: Array.from({ length: 100_000 }, () => ({ tarefa: "x", data: "2027-01-04", minutos: 1, terminouAssunto: false })) });
    recusa(JSON.parse(`{"__proto__":{"poluido":1},${JSON.stringify(comum()).slice(1)}`));
    expect(({} as { poluido?: number }).poluido).toBeUndefined();
  });

  test("no limite de tudo, com pesos quase zero, ainda sai um plano inteiro", () => {
    const materias = Array.from({ length: 100 }, (_, i) => materia(`g${i}`, 50, { peso: 5e-324 }));
    const e = entrada({ materias, minutosPorDia: todoDia(720), prova: { data: somarDias("2027-01-04", 1_830), estimativa: true } });
    const progresso = Array.from({ length: 50_000 }, (_, i) => ({ tarefa: `estudo:t:g${i % 100}-${1 + (i % 50)}:${i + 1}`, data: e.hoje, minutos: 1_440, terminouAssunto: false }));
    const p = gerarPlano({ ...e, progresso });
    expect(p.dias).toHaveLength(1_830);
    expect(p.dias[0]?.tarefas).toEqual([]);
  });

  test("progresso que não existe é avisado, sem somar em lugar nenhum", () => {
    const tarefas = ["zz", "estudo:t:nada:1", "revisao:t:port-1:5", "geral:m:port:0", "estudo:t:port-1:9999999", "estudo:t:port-1:r1", "__proto__"];
    const p = gerarPlano(comum({ progresso: tarefas.map((tarefa) => ({ tarefa, data: "2027-01-03", minutos: 30, terminouAssunto: true })) }));
    expect(p.avisos).toContainEqual({ codigo: "progresso_ignorado", tarefas });
    expect(p.assuntos.every((a) => a.minutosFeitos === 0 && a.situacao === "no_plano")).toBe(true);
  });
});
