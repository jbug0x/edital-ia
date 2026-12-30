import type { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { criarFila, criarGastos, criarProntos } from "./vez";

const quem = (conta: string, sinal = new AbortController().signal) => ({ conta, sinal });

describe("fila", () => {
  const abrivel = () => {
    let abrir = () => {};
    const aberto = new Promise<void>((pronto) => (abrir = pronto));
    return { abrir, aberto };
  };
  it("um por vez em cada nome, na ordem, e um nome não espera o outro", async () => {
    const naVez = criarFila(5);
    const { abrir, aberto } = abrivel();
    const passos: string[] = [];
    const daAna = [1, 2, 3].map((n) => naVez("ana", quem("ana"), async () => (passos.push(`ana ${n}`), await aberto)));
    await naVez("bia", quem("bia"), async () => passos.push("bia"));
    expect(passos).toEqual(["ana 1", "bia"]);
    abrir();
    await Promise.all(daAna);
    expect(passos).toEqual(["ana 1", "bia", "ana 2", "ana 3"]);
  });
  it("cheia, recusa com o tempo de espera, sem afetar outro nome, e volta a aceitar", async () => {
    const naVez = criarFila(2);
    const { abrir, aberto } = abrivel();
    const dentro = [1, 2, 3].map(() => naVez("ana", quem("ana"), () => aberto));
    await expect(naVez("ana", quem("ana"), () => aberto)).rejects.toMatchObject({ codigo: "muitas_tentativas", status: 429, extra: { esperarS: expect.any(Number) } });
    await naVez("bia", quem("bia"), async () => undefined);
    abrir();
    await Promise.all(dentro);
    expect(await naVez("ana", quem("ana"), async () => "ok")).toBe("ok");
  });
  it("quem falha passa a vez", async () => {
    const naVez = criarFila(1);
    const [ruim, bom] = await Promise.allSettled([naVez("a", quem("a"), () => Promise.reject(new Error("x"))), naVez("a", quem("a"), async () => 1)]);
    expect([ruim?.status, bom?.status]).toEqual(["rejected", "fulfilled"]);
  });
});

describe("fila dividida entre as contas", () => {
  /** Enquanto a primeira está dentro, as outras esperam nesta ordem. */
  const encher = (espera: number, contas: string[], peso?: (conta: string) => number) => {
    const naVez = criarFila(espera, peso);
    let abrir = () => {};
    const passos: string[] = [];
    const aborto = contas.map(() => new AbortController());
    const primeira = naVez("", quem("primeira"), () => new Promise<void>((pronto) => (abrir = pronto)));
    const outras = contas.map((c, i) => naVez("", quem(c, aborto[i]?.signal), async () => void passos.push(c)));
    return { naVez, passos, aborto, outras, acabar: async () => (abrir(), Promise.allSettled([primeira, ...outras])) };
  };
  it("quem calculou menos passa na frente, e no empate vale a ordem de chegada", async () => {
    const pesos: Record<string, number> = { ana: 900, bia: 0, caio: 300, duda: 0 };
    const f = encher(5, ["ana", "ana", "bia", "caio", "duda"], (c) => pesos[c] ?? 0);
    await f.acabar();
    expect(f.passos).toEqual(["bia", "duda", "caio", "ana", "ana"]);
  });
  it("cheia, dá o lugar de quem calculou mais a quem calculou menos, e só a ele", async () => {
    const pesos: Record<string, number> = { ana: 900, bia: 300, caio: 100, duda: 900 };
    const f = encher(2, ["ana", "bia"], (c) => pesos[c] ?? 0);
    await expect(f.naVez("", quem("duda"), async () => undefined)).rejects.toMatchObject({ codigo: "muitas_tentativas" });
    const recusada = expect(f.outras[0]).rejects.toMatchObject({ codigo: "muitas_tentativas", status: 429 });
    const nova = f.naVez("", quem("caio"), async () => void f.passos.push("caio"));
    await recusada;
    // Quem perdeu o lugar já saiu: ir embora depois não tira o de outra pessoa.
    f.aborto[0]?.abort();
    await f.acabar();
    await nova;
    expect(f.passos).toEqual(["caio", "bia"]);
  });
  it("quem espera há muito tempo é atendido, mesmo tendo calculado mais", async () => {
    vi.useFakeTimers();
    try {
      const f = encher(5, ["ana"], (c) => (c === "ana" ? 900 : 0));
      vi.advanceTimersByTime(5_000);
      const novas = ["bia", "caio"].map((c) => f.naVez("", quem(c), async () => void f.passos.push(c)));
      await f.acabar();
      await Promise.all(novas);
      expect(f.passos).toEqual(["ana", "bia", "caio"]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("quem vai embora sai da fila sem rodar, abre lugar na hora, e a ordem dos outros não muda", async () => {
    const f = encher(3, ["ana", "bia", "caio"]);
    const recusada = expect(f.outras[1]).rejects.toMatchObject({ codigo: "interrompido" });
    f.aborto[1]?.abort();
    await recusada;
    const nova = f.naVez("", quem("duda"), async () => void f.passos.push("duda"));
    await f.acabar();
    await nova;
    expect(f.passos).toEqual(["ana", "caio", "duda"]);
    // Depois da vez, ir embora não muda mais nada.
    f.aborto[0]?.abort();
    await f.naVez("", quem("ana"), async () => void f.passos.push("de novo"));
    expect(f.passos.at(-1)).toBe("de novo");
  });
  it("quem já foi embora nem entra, mesmo com a fila vazia", async () => {
    const fn = vi.fn();
    await expect(criarFila(1)("", quem("ana", AbortSignal.abort()), fn)).rejects.toMatchObject({ codigo: "interrompido" });
    expect(fn).not.toHaveBeenCalled();
  });
  it("o que cada conta calculou pesa menos com o tempo, e some", () => {
    vi.useFakeTimers();
    try {
      const g = criarGastos(10);
      g.somar("ana", 800);
      vi.advanceTimersByTime(10_000);
      expect([g.de("ana"), g.de("bia")]).toEqual([400, 0]);
      g.somar("ana", 100);
      expect(g.de("ana")).toBe(500);
      vi.advanceTimersByTime(200_000);
      g.somar("bia", 5);
      expect([g.de("ana"), g.de("bia")]).toEqual([0, 5]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("planos prontos", () => {
  const corpo = (n: number, valor = 1) => new Uint8Array(n).fill(valor);
  it("só serve para a mesma conta, o mesmo edital e a mesma chave", () => {
    const p = criarProntos(100);
    p.guardar("ana", "e1", "v1", corpo(10));
    expect(p.ler("ana", "e1", "v1")).toEqual(corpo(10));
    expect([p.ler("bia", "e1", "v1"), p.ler("ana", "e2", "v1"), p.ler("ana", "e1", "v2")]).toEqual([undefined, undefined, undefined]);
  });
  it("guarda só o último de cada edital, e o total tem teto", () => {
    const p = criarProntos(30);
    p.guardar("ana", "e1", "v1", corpo(10));
    p.guardar("ana", "e1", "v2", corpo(12));
    expect([p.ler("ana", "e1", "v1"), p.bytes()]).toEqual([undefined, 12]);
    p.guardar("ana", "e2", "v1", corpo(10));
    p.ler("ana", "e1", "v2");
    p.guardar("bia", "e3", "v1", corpo(10));
    expect([p.ler("ana", "e2", "v1"), p.ler("ana", "e1", "v2")?.byteLength, p.bytes()]).toEqual([undefined, 12, 22]);
    p.guardar("bia", "e3", "v2", corpo(31));
    expect([p.ler("bia", "e3", "v2"), p.ler("bia", "e3", "v1"), p.bytes()]).toEqual([undefined, undefined, 12]);
  });
  it("esquece um edital ou a conta inteira, e só dela", () => {
    const p = criarProntos(100);
    for (const [c, e] of [["ana", "e1"], ["ana", "e2"], ["bia", "e1"]] as const) p.guardar(c, e, "v", corpo(1));
    p.esquecer("ana", "e1");
    expect([p.ler("ana", "e1", "v"), p.bytes()]).toEqual([undefined, 2]);
    p.esquecer("ana");
    expect([p.ler("ana", "e2", "v"), p.ler("bia", "e1", "v")?.byteLength, p.bytes()]).toEqual([undefined, 1, 1]);
  });
});

describe("respostas a caminho", () => {
  afterEach(() => void vi.useRealTimers());
  const preparar = async () => {
    const { NextResponse } = await import("next/server");
    const { comEntrega } = await import("./entrega");
    const { LIMITES } = await import("./limites");
    const texto = "a".repeat(200_000);
    const responder = async () => NextResponse.json(texto, { status: 201 });
    const pedir = (conta: string, { method = "GET", signal = new AbortController().signal, fn = responder as () => Promise<NextResponse> } = {}) => comEntrega(conta, { method, signal }, fn);
    /** Quantos lugares a conta ainda tem. Devolve todos no fim. */
    const vagas = async (conta: string) => {
      const abertas: Response[] = [];
      while (abertas.length <= LIMITES.emAberto.conta) {
        const r = await pedir(conta).catch(() => null);
        if (!r) break;
        abertas.push(r);
      }
      await Promise.all(abertas.map((r) => r.body?.cancel()));
      return abertas.length;
    };
    return { LIMITES, TODAS: LIMITES.emAberto.conta, texto, pedir, vagas, json: (corpo: unknown) => async () => NextResponse.json(corpo, { status: 201 }) };
  };
  it("chega inteira, e o lugar só vaga quando ela acaba de ser lida ou quem pediu desiste", async () => {
    const { TODAS, texto, pedir, vagas } = await preparar();
    const abertas = await Promise.all(Array.from({ length: TODAS }, () => pedir("ana")));
    await expect(pedir("ana")).rejects.toMatchObject({ status: 429 });
    expect(await vagas("bia"), "outra conta não espera por ela").toBe(TODAS);
    const [primeira, segunda] = abertas;
    expect([primeira?.status, await primeira?.json()]).toEqual([201, texto]);
    await segunda?.body?.cancel();
    expect(await vagas("ana")).toBe(2);
    await Promise.all(abertas.slice(2).map((r) => r.body?.cancel()));
    expect(await vagas("ana")).toBe(TODAS);
  });
  it("a conexão que acaba devolve o lugar na hora, em qualquer momento", async () => {
    const { TODAS, pedir, vagas } = await preparar();
    const nunca = vi.fn(() => Promise.reject(new Error("não devia rodar")));
    await expect(pedir("davi", { signal: AbortSignal.abort(), fn: nunca })).rejects.toMatchObject({ codigo: "interrompido" });
    expect([nunca.mock.calls.length, await vagas("davi")]).toEqual([0, TODAS]);

    const durante = new AbortController();
    let acabar: (r: NextResponse) => void = () => {};
    const calculando = pedir("davi", { signal: durante.signal, fn: () => new Promise((pronto) => (acabar = pronto)) });
    expect(await vagas("davi")).toBe(TODAS - 1);
    durante.abort();
    expect(await vagas("davi")).toBe(TODAS);
    const { NextResponse } = await import("next/server");
    acabar(NextResponse.json("pronto tarde"));
    expect((await calculando).body, "não prende a resposta que ninguém vai ler").toBeNull();
    expect(await vagas("davi")).toBe(TODAS);

    // Sem ninguém cancelar nem ler o corpo, como o Next faz com quem já foi embora.
    const envio = new AbortController();
    const parada = await pedir("davi", { signal: envio.signal });
    const leitor = parada.body?.getReader();
    await leitor?.read();
    expect(await vagas("davi")).toBe(TODAS - 1);
    envio.abort();
    expect(await vagas("davi")).toBe(TODAS);
    expect(await leitor?.read()).toEqual({ done: true, value: undefined });
    envio.abort();
    expect(await vagas("davi"), "não devolve duas vezes").toBe(TODAS);
  });
  it("com o total cheio, só a resposta grande espera", async () => {
    const { LIMITES, TODAS, pedir, json } = await preparar();
    const grande = json("a".repeat(LIMITES.emAberto.bytes / 60));
    const abertas: Response[] = [];
    let falha: unknown;
    for (let i = 0; !falha && i < 80; i++) await pedir(`conta ${Math.floor(i / TODAS)}`, { fn: grande }).then((r) => abertas.push(r), (e: unknown) => (falha = e));
    expect([falha, abertas.length]).toMatchObject([{ codigo: "ocupado", status: 503 }, 59]);
    expect(await (await pedir("elis", { fn: json("pequena") })).json()).toBe("pequena");
    await Promise.all(abertas.map((r) => r.body?.cancel()));
    const depois = await pedir("elis", { fn: grande });
    expect(depois.status).toBe(201);
    await depois.body?.cancel();
  });
  it("quem não lê perde a resposta depois do prazo, e erro ou HEAD não segura lugar", async () => {
    const { LIMITES, TODAS, pedir, vagas } = await preparar();
    vi.useFakeTimers();
    const parada = await pedir("caio");
    expect(await vagas("caio")).toBe(TODAS - 1);
    vi.advanceTimersByTime(LIMITES.emAberto.prazoS * 1000);
    await expect(parada.text()).rejects.toThrow("não foi lida a tempo");
    for (let i = 0; i <= TODAS; i++) {
      await expect(pedir("caio", { fn: () => Promise.reject(new Error("x")) })).rejects.toThrow("x");
      expect((await pedir("caio", { method: "HEAD" })).status).toBe(201);
    }
    expect(await vagas("caio")).toBe(TODAS);
  });
});

describe("arquivo em partes", () => {
  afterEach(() => void vi.useRealTimers());
  const preparar = async () => {
    const { comPartes } = await import("./entrega");
    const { LIMITES } = await import("./limites");
    let geradas = 0;
    let fechados = 0;
    async function* partes(n = 50, tamanho = 100_000): AsyncGenerator<string, void> {
      try {
        for (let i = 0; i < n; i++) yield (geradas++, String.fromCharCode(97 + (i % 26)).repeat(tamanho));
      } finally {
        fechados++;
      }
    }
    const pedir = (conta: string, { method = "GET", signal = new AbortController().signal, de = partes() } = {}) => comPartes(conta, { method, signal }, { "x-teste": "1" }, de);
    const livre = (conta: string) => vi.waitFor(async () => void (await (await pedir(conta, { de: partes(1) })).body?.cancel()));
    return { limites: LIMITES.exportar, partes, pedir, livre, contar: () => ({ geradas, fechados }) };
  };
  it("chega inteiro, em pedaços pequenos, e cada parte só é gerada quando a anterior foi lida", async () => {
    const { pedir, contar } = await preparar();
    const resposta = await pedir("ana");
    expect(resposta.headers.get("x-teste")).toBe("1");
    const leitor = resposta.body?.getReader() as ReadableStreamDefaultReader<Uint8Array>;
    let total = 0;
    for (let i = 0; ; i++) {
      const { done, value } = await leitor.read();
      if (done) break;
      expect(value.byteLength).toBeLessThanOrEqual(64 * 1024);
      total += value.byteLength;
      if (i === 2) expect(contar().geradas).toBeLessThanOrEqual(3);
    }
    expect([total, contar()]).toEqual([5_000_000, { geradas: 50, fechados: 1 }]);
  });
  it("o lugar fica preso até a entrega acabar: um por conta, e um teto no site", async () => {
    const { limites, pedir, livre, partes } = await preparar();
    const abertas = await Promise.all(Array.from({ length: limites.juntas }, (_, i) => pedir(`conta ${i}`)));
    for (const quem of ["conta 0", "outra"]) await expect(pedir(quem)).rejects.toMatchObject({ codigo: "ocupado", status: 503 });
    await abertas[0]?.text();
    await livre("outra");
    await abertas[1]?.body?.cancel();
    await livre("conta 1");
    const conexao = new AbortController();
    const caiu = await pedir("conta 0", { signal: conexao.signal });
    conexao.abort();
    await livre("conta 0");
    await expect(caiu.text()).rejects.toThrow("A conexão acabou");
    await expect(pedir("conta 0", { signal: AbortSignal.abort(), de: partes() })).rejects.toMatchObject({ codigo: "interrompido" });
    await Promise.all(abertas.slice(2).map((r) => r.body?.cancel()));
  });
  it("quem não lê perde o resto, quem lê devagar tem um prazo, e a geração para junto", async () => {
    const { limites, pedir, livre, contar } = await preparar();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const parada = await pedir("bia");
    vi.advanceTimersByTime(limites.paradoS * 1000);
    await expect(parada.text()).rejects.toThrow("não foi lida a tempo");
    const leitor = (await pedir("caio")).body?.getReader();
    for (let s = 0; s < limites.prazoS - 10; s += 10) {
      expect((await leitor?.read())?.done, `${s} s`).toBe(false);
      vi.advanceTimersByTime(10_000);
    }
    vi.advanceTimersByTime(10_000);
    await expect(leitor?.read()).rejects.toThrow("não foi lida a tempo");
    vi.useRealTimers();
    await livre("bia");
    await livre("caio");
    expect(contar().fechados).toBe(4);
  });
  it("falha antes da primeira parte é erro, falha no meio derruba o arquivo, e nenhuma prende o lugar", async () => {
    const { pedir, livre } = await preparar();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    async function* falha(antes: number): AsyncGenerator<string, void> {
      for (let i = 0; i < antes; i++) yield "x";
      throw new Error("texto secreto");
    }
    await expect(pedir("davi", { de: falha(0) })).rejects.toThrow("texto secreto");
    const meio = await pedir("davi", { de: falha(2) });
    await expect(meio.text()).rejects.toThrow("parou no meio");
    expect(JSON.stringify(log.mock.calls)).not.toContain("secreto");
    log.mockRestore();
    expect((await pedir("davi", { method: "HEAD" })).body).toBeNull();
    await livre("davi");
  });
});
