import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { EntradaInvalida, gerarPlano, minutosPorSemanaNecessarios, type Entrada } from "../src/index.ts";
import { dataDoNumero, diaDaSemana, numeroDoDia } from "../src/datas.ts";
import { cumprir, entrada, entradaSorteada, materia, minutosDe, somarDias, tarefasDe, todoDia } from "./apoio.ts";

const provaEm = (data: string) => ({ prova: { data, estimativa: false } });

test("prova amanhã: só hoje, dentro das horas", () => {
  const p = gerarPlano(entrada(provaEm("2027-01-05")));
  expect(p.dias.map((d) => d.data)).toEqual(["2027-01-04"]);
  expect(minutosDe(tarefasDe(p))).toBe(120);
  expect(p.situacao).toBe("nao_cabe");
});

test.each([["2027-01-04", "prova_hoje"], ["2026-12-01", "prova_passou"]])("prova em %s: nenhum dia, e aviso %s", (data, codigo) => {
  const p = gerarPlano(entrada(provaEm(data)));
  expect(p.dias).toEqual([]);
  expect(p.avisos).toContainEqual({ codigo });
  expect([p.situacao, p.falta]).toEqual(["encerrado", null]);
});

test("zero minuto livre: dias vazios, aviso e quanto resolveria", () => {
  const p = gerarPlano(entrada({ minutosPorDia: todoDia(0) }));
  expect(tarefasDe(p)).toEqual([]);
  expect(p.avisos).toContainEqual({ codigo: "sem_minutos_livres" });
  expect(p.situacao).toBe("nao_cabe");
  expect(gerarPlano(entrada({ minutosPorDia: p.falta?.semana?.minutosPorDia ?? todoDia(0) })).situacao).toBe("cabe");
});

test("uma matéria só, e matéria sem assuntos no edital", () => {
  const p = gerarPlano(entrada({ materias: [materia("a", 0)] }));
  expect(tarefasDe(p)[0]).toMatchObject({ tipo: "estudo", materia: "a", topico: null });
  expect(p.avisos).toContainEqual({ codigo: "materias_sem_assuntos", materias: ["a"] });
});

test("tudo já feito: só revisão, e nada de estudo", () => {
  const e = entrada();
  const progresso = e.materias.flatMap((m) => m.topicos.map((t) => ({ tarefa: `estudo:t:${t.id}:1`, data: e.hoje, minutos: 60, terminouAssunto: true })));
  const p = gerarPlano({ ...e, hoje: "2027-01-05", progresso });
  expect(p.situacao).toBe("cabe");
  expect(new Set(tarefasDe(p).map((t) => t.tipo))).toEqual(new Set(["revisao", "revisao_geral"]));
  expect(minutosDe(tarefasDe(p))).toBeGreaterThan(0);
});

test.each([[14, 40], [14, 300], [1, 1]])("prova em 2 anos, %i matérias de %i assuntos, 12h por dia: menos de 200 ms", (materias, assuntos) => {
  const e = entrada({ ...provaEm("2029-01-04"), minutosPorDia: todoDia(720), materias: Array.from({ length: materias }, (_, i) => materia(`m${i}`, assuntos, { questoes: 1 + i })) });
  // O melhor de 5, para outro teste ao mesmo tempo não derrubar este.
  const tempos = Array.from({ length: 5 }, () => {
    const inicio = performance.now();
    gerarPlano(e);
    return performance.now() - inicio;
  });
  expect(Math.min(...tempos)).toBeLessThan(200);
  const p = gerarPlano(e);
  expect(p.dias).toHaveLength(731);
  expect(p.dias.some((d) => d.data === "2028-02-29")).toBe(true);
});

test("tempo de sobra: assunto para no máximo, e o resto vira reforço, com aviso", () => {
  const p = gerarPlano(entrada({ ...provaEm("2028-12-31"), materias: [materia("a", 3), materia("b", 3)] }));
  expect(p.assuntos.every((a) => a.minutosPrevistos === 600)).toBe(true);
  expect(p.avisos.map((a) => a.codigo)).toContain("sobra_tempo");
});

test("datas: ida e volta, ano bissexto e dia da semana", () => {
  expect(somarDias("2028-02-28", 1)).toBe("2028-02-29");
  expect(somarDias("2027-02-28", 1)).toBe("2027-03-01");
  expect(diaDaSemana(numeroDoDia("2027-01-04"))).toBe("seg");
  for (let d = 10_957; d < 30_000; d++) expect(numeroDoDia(dataDoNumero(d))).toBe(d);
});

test("a mesma saída, byte a byte, em qualquer fuso", () => {
  const codigo = `
    import { gerarPlano } from ${JSON.stringify(new URL("../src/index.ts", import.meta.url).href)};
    import { createHash } from "node:crypto";
    let texto = ""; for await (const c of process.stdin) texto += c;
    process.stdout.write(createHash("sha256").update(JSON.stringify(gerarPlano(JSON.parse(texto)))).digest("hex"));`;
  // O fuso de São Paulo teve horário de verão até 2019: o plano atravessa a virada.
  const e = entrada({ hoje: "2018-09-01", ...provaEm("2019-04-01") });
  const rodar = (TZ: string) =>
    execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", codigo], { input: JSON.stringify(e), env: { ...process.env, TZ }, encoding: "utf8" });
  const [a, ...resto] = ["UTC", "America/Sao_Paulo", "Pacific/Kiritimati", "Pacific/Pago_Pago"].map(rodar);
  expect(a).toMatch(/^[0-9a-f]{64}$/);
  expect(resto).toEqual([a, a, a]);
}, 30_000);

test("não altera a entrada e repete a saída", () => {
  for (let s = 1; s <= 30; s++) {
    const e = entradaSorteada(s);
    const copia = JSON.stringify(e);
    expect(JSON.stringify(gerarPlano(e))).toBe(JSON.stringify(gerarPlano(JSON.parse(copia) as Entrada)));
    expect(JSON.stringify(e)).toBe(copia);
  }
});

test("o código não lê relógio, sorteio, fuso, rede, banco nem ambiente", () => {
  const pasta = new URL("../src/", import.meta.url);
  for (const arquivo of readdirSync(pasta)) {
    const fonte = readFileSync(new URL(arquivo, pasta), "utf8");
    expect(fonte, arquivo).not.toMatch(/Date\.now|new Date\(\)|Math\.random|getTimezone|Intl|toLocale|process\.|fetch\(|node:|performance/);
    expect([...fonte.matchAll(/from "([^".][^"]*)"/g)].map((m) => m[1]).filter((m) => m !== "zod"), arquivo).toEqual([]);
  }
});

const invalidas: [string, object][] = [
  ["data que não existe", { hoje: "2027-02-29" }],
  ["data com hora", { hoje: "2027-01-04T00:00:00Z" }],
  ["prova longe demais", provaEm("2927-01-04")],
  ["nenhuma matéria", { materias: [] }],
  ["matéria repetida", { materias: [materia("a", 1), materia("a", 0)] }],
  ["assunto repetido em outra matéria", { materias: [materia("a", 1), { ...materia("b", 0), topicos: [{ id: "a-1" }] }] }],
  ["questões infinitas", { materias: [materia("a", 1, { questoes: Infinity })] }],
  ["questões NaN", { materias: [materia("a", 1, { questoes: NaN })] }],
  ["peso negativo", { materias: [materia("a", 1, { peso: -1 })] }],
  ["peso enorme", { materias: [materia("a", 1, { peso: 1e300 })] }],
  ["mais de 12 horas", { minutosPorDia: todoDia(750) }],
  ["minutos fora de 30 em 30", { minutosPorDia: todoDia(45) }],
  ["assuntos demais", { materias: [materia("a", 5_001)] }],
  ["progresso no futuro", { progresso: [{ tarefa: "x", data: "2027-01-05", minutos: 10, terminouAssunto: false }] }],
  ["progresso negativo", { progresso: [{ tarefa: "x", data: "2027-01-04", minutos: -10, terminouAssunto: false }] }],
];
test.each(invalidas)("recusa com erro claro: %s", (_, resto) => {
  const ruim = { ...entrada(), ...resto } as Entrada;
  expect(() => gerarPlano(ruim)).toThrow(EntradaInvalida);
  expect(() => minutosPorSemanaNecessarios(ruim)).toThrow(EntradaInvalida);
});
test("o erro diz onde, sem repetir o conteúdo recebido", () => {
  const ruim = { ...entrada(), hoje: "segredo da pessoa", materias: [materia("texto-do-edital", 1), materia("texto-do-edital", 0)] };
  try {
    gerarPlano(ruim);
    expect.unreachable();
  } catch (erro) {
    expect((erro as Error).message).toContain("hoje (");
    expect((erro as Error).message).not.toMatch(/segredo|texto-do-edital/);
  }
});

test("ids estranhos vão e voltam no progresso", () => {
  const estranhos = ["a:1", "t:a:1", "m:x", "çã \n:r2", "__proto__", "1"].map((id) => ({ id }));
  const e = entrada({ materias: [{ ...materia("m:x", 0), topicos: estranhos }, materia("x", 0)] });
  const p = gerarPlano(e);
  const novo = gerarPlano({ ...e, hoje: somarDias(e.hoje, 40), progresso: cumprir(p.dias.slice(0, 40)) });
  expect(novo.dias).toEqual(p.dias.slice(40));
  expect(novo.avisos.map((a) => a.codigo)).not.toContain("progresso_ignorado");
});
