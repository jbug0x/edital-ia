import { afterEach, describe, expect, it, vi } from "vitest";
import { criarFila, criarProntos } from "./vez";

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
    const daAna = [1, 2, 3].map((n) => naVez("ana", async () => (passos.push(`ana ${n}`), await aberto)));
    await naVez("bia", async () => passos.push("bia"));
    expect(passos).toEqual(["ana 1", "bia"]);
    abrir();
    await Promise.all(daAna);
    expect(passos).toEqual(["ana 1", "bia", "ana 2", "ana 3"]);
  });
  it("cheia, recusa com o tempo de espera, sem afetar outro nome, e volta a aceitar", async () => {
    const naVez = criarFila(2);
    const { abrir, aberto } = abrivel();
    const dentro = [1, 2, 3].map(() => naVez("ana", () => aberto));
    await expect(naVez("ana", () => aberto)).rejects.toMatchObject({ codigo: "muitas_tentativas", status: 429, extra: { esperarS: expect.any(Number) } });
    await naVez("bia", async () => undefined);
    abrir();
    await Promise.all(dentro);
    expect(await naVez("ana", async () => "ok")).toBe("ok");
  });
  it("quem falha passa a vez", async () => {
    const naVez = criarFila(1);
    const [ruim, bom] = await Promise.allSettled([naVez("a", () => Promise.reject(new Error("x"))), naVez("a", async () => 1)]);
    expect([ruim?.status, bom?.status]).toEqual(["rejected", "fulfilled"]);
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
    return { LIMITES, texto, pedir: (conta: string, soCabecalho = false) => comEntrega(conta, soCabecalho, async () => NextResponse.json(texto, { status: 201 })) };
  };
  it("chega inteira, e o lugar só vaga quando ela acaba de ser lida ou quem pediu desiste", async () => {
    const { LIMITES, texto, pedir } = await preparar();
    const abertas = await Promise.all(Array.from({ length: LIMITES.emAberto.conta }, () => pedir("ana")));
    await expect(pedir("ana")).rejects.toMatchObject({ status: 429 });
    const [primeira, segunda] = abertas;
    expect([primeira?.status, await primeira?.json()]).toEqual([201, texto]);
    await segunda?.body?.cancel();
    const outras = [await pedir("ana"), await pedir("ana")];
    await expect(pedir("ana")).rejects.toMatchObject({ status: 429 });
    expect((await pedir("bia")).status, "outra conta não espera por ela").toBe(201);
    await Promise.all([...abertas.slice(2), ...outras].map((r) => r.body?.cancel()));
    expect(await (await pedir("ana")).json()).toBe(texto);
  });
  it("quem não lê perde a resposta depois do prazo, e pedido que falha ou só quer o cabeçalho não segura lugar", async () => {
    const { LIMITES, pedir } = await preparar();
    const { comEntrega } = await import("./entrega");
    vi.useFakeTimers();
    const parada = await pedir("caio");
    for (let i = 0; i < LIMITES.emAberto.conta - 1; i++) await pedir("caio");
    await expect(pedir("caio")).rejects.toMatchObject({ status: 429 });
    vi.advanceTimersByTime(LIMITES.emAberto.prazoS * 1000);
    await expect(parada.text()).rejects.toThrow("não foi lida a tempo");
    for (let i = 0; i < LIMITES.emAberto.conta + 1; i++) {
      await expect(comEntrega("caio", false, () => Promise.reject(new Error("x")))).rejects.toThrow("x");
      await pedir("caio", true);
    }
    expect((await pedir("caio")).status).toBe(201);
  });
});
