import { mkdtemp, readdir, readFile, rm, stat, truncate, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { caminhoDoPdf } from "@edital/banco/pdfs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroDaConta } from "../conta/erros";
import { LIMITES } from "./limites";
import { comLugar, receberPdf, type Lugar } from "./recebimento";

vi.mock("server-only", () => ({}));
const disco = vi.hoisted(() => ({ cheio: false }));
vi.mock("node:fs/promises", async (original) => {
  const fs = await original<typeof import("node:fs/promises")>();
  const open: typeof fs.open = async (...a) => {
    const arquivo = await fs.open(...a);
    if (disco.cheio) arquivo.writeFile = () => Promise.reject(Object.assign(new Error("caminho secreto"), { code: "ENOSPC" }));
    return arquivo;
  };
  return { ...fs, open };
});

const MB = 1024 * 1024;
let pasta: string;
let destino: string;
const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
beforeEach(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "receber-"));
  destino = path.join(pasta, "x.parte");
});
afterEach(async () => {
  vi.useRealTimers();
  disco.cheio = false;
  log.mockClear();
  await rm(pasta, { recursive: true, force: true });
});

const emPedacos = (...partes: (string | Uint8Array<ArrayBuffer>)[]) =>
  new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull(controle) {
      const parte = partes.shift();
      if (parte === undefined) controle.close();
      else controle.enqueue(typeof parte === "string" ? new TextEncoder().encode(parte) : parte);
    },
  });
const sinal = () => new AbortController().signal;

describe("receberPdf", () => {
  it("grava o que chegou, com o cabeçalho partido em pedaços e bytes antes dele", async () => {
    await receberPdf(emPedacos("lixo %P", "DF-1.7 ", "fim"), destino, sinal());
    expect(await readFile(destino, "utf8")).toBe("lixo %PDF-1.7 fim");
  });

  it.each([
    ["vazio", []],
    ["texto com nome de PDF", ["isto não é um PDF"]],
    ["cabeçalho depois dos 1024 primeiros bytes", ["x".repeat(1024), "%PDF-1.7"]],
  ])("recusa %s", async (_caso, partes) => {
    await expect(receberPdf(emPedacos(...partes), destino, sinal())).rejects.toMatchObject({ codigo: "nao_e_pdf", status: 415 });
  });
  it("recusa pedido sem corpo", async () => {
    await expect(receberPdf(null, destino, sinal())).rejects.toMatchObject({ codigo: "nao_e_pdf" });
  });

  it("aceita exatamente 50 MB e para no primeiro pedaço além, sem ler o resto", async () => {
    const pedaco = new Uint8Array(MB);
    const cheio = () => ["%PDF-", new Uint8Array(MB - 5), ...Array<Uint8Array<ArrayBuffer>>(49).fill(pedaco)];
    await receberPdf(emPedacos(...cheio()), destino, sinal());
    expect((await readFile(destino)).byteLength).toBe(50 * MB);
    const resto = ["x", pedaco, pedaco];
    const partes = [...cheio(), ...resto];
    const corpo = new ReadableStream<Uint8Array>({
      pull(c) {
        const parte = partes.shift();
        c.enqueue(typeof parte === "string" ? new TextEncoder().encode(parte) : (parte ?? new Uint8Array(1)));
      },
    }, { highWaterMark: 0 });
    await rm(destino);
    await expect(receberPdf(corpo, destino, sinal())).rejects.toMatchObject({ codigo: "grande_demais", status: 413 });
    expect(partes).toHaveLength(2);
  });

  it("corta quem fica parado, quem pinga devagar e quem vai embora", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { prazoS, paradoS } = LIMITES.pdf;
    const aberto = () => {
      let controle!: ReadableStreamDefaultController<Uint8Array>;
      const corpo = new ReadableStream<Uint8Array>({ start: (c) => void (controle = c) });
      return { corpo, mandar: (t: string) => controle.enqueue(new TextEncoder().encode(t)) };
    };
    const respiro = () => new Promise((ok) => setImmediate(ok));
    /** Abrir o arquivo passa pelo sistema: espera os relógios existirem antes de adiantá-los. */
    const comecar = async (corpo: ReadableStream<Uint8Array>, quem: AbortSignal, nome: string) => {
      const fim = receberPdf(corpo, path.join(pasta, nome), quem).then(() => "ok", (e: { codigo: string }) => e.codigo);
      while (vi.getTimerCount() < 2) await respiro();
      return { fim };
    };
    const parado = aberto();
    parado.mandar("%PDF-");
    const p1 = await comecar(parado.corpo, sinal(), "a");
    await vi.advanceTimersByTimeAsync(paradoS * 1000 + 1);
    expect(await p1.fim).toBe("interrompido");

    const lento = aberto();
    lento.mandar("%PDF-");
    let acabou = false;
    const p2 = await comecar(lento.corpo, sinal(), "b");
    void p2.fim.then(() => (acabou = true));
    for (let s = 0; s < prazoS - 10; s += 10) {
      await vi.advanceTimersByTimeAsync(10_000);
      lento.mandar("x");
      // Só adianta o relógio de novo depois de o byte chegar ao disco.
      while ((await stat(path.join(pasta, "b"))).size < 5 + s / 10 + 1) await respiro();
    }
    expect(acabou).toBe(false);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await p2.fim).toBe("interrompido");

    const foi = new AbortController();
    const p3 = await comecar(aberto().corpo, foi.signal, "c");
    foi.abort();
    expect(await p3.fim).toBe("interrompido");
  });

  it("quem perde o lugar recebe o motivo, e o total que chegou é informado", async () => {
    const cedeu = new AbortController();
    const totais: number[] = [];
    let mandar!: (t: string) => void;
    const corpo = new ReadableStream<Uint8Array>({ start: (c) => void (mandar = (t) => c.enqueue(new TextEncoder().encode(t))) });
    const fim = receberPdf(corpo, destino, cedeu.signal, (t) => void totais.push(t)).catch((e: unknown) => e);
    mandar("%PDF-");
    mandar("xy");
    await vi.waitFor(() => expect(totais).toEqual([5, 7]));
    cedeu.abort(new ErroDaConta("ocupado", { esperarS: 60 }));
    expect(await fim).toMatchObject({ codigo: "ocupado", extra: { esperarS: 60 } });
  });

  it("disco cheio vira ocupado, e o log só leva o código", async () => {
    disco.cheio = true;
    await expect(receberPdf(emPedacos("%PDF-"), destino, sinal())).rejects.toMatchObject({ codigo: "ocupado", status: 503 });
    expect(log.mock.calls).toEqual([["Falha ao gravar um PDF (ENOSPC)"]]);
  });
});

describe("comLugar", () => {
  const cabecalhos = (n?: number | string, body: ReadableStream<Uint8Array<ArrayBuffer>> | null = emPedacos("%PDF-1.7 ", "resto"), signal = sinal()) => ({ headers: new Headers(n === undefined ? {} : { "content-length": String(n) }), body, signal });
  const vaga = (conta: string, n?: number | string, fn: () => Promise<unknown> = async () => "ok") => comLugar(pasta, conta, randomUUID(), cabecalhos(n), fn);
  const segurar = () => {
    let soltar!: () => void;
    const espera = new Promise<void>((ok) => (soltar = ok));
    let entrou!: () => void;
    const dentro = new Promise<void>((ok) => (entrou = ok));
    return { fn: () => (entrou(), espera), dentro, soltar };
  };

  it("recusa cedo o tamanho declarado acima do limite", async () => {
    await expect(vaga("ana", 50 * MB + 1)).rejects.toMatchObject({ codigo: "grande_demais" });
    expect(await vaga("ana", 50 * MB)).toBe("ok");
    expect(await vaga("ana", "abc")).toBe("ok");
  });

  it("um por conta, 6 no total, e o lugar volta mesmo com erro", async () => {
    const s = segurar();
    const contas = Array.from({ length: LIMITES.pdf.juntos }, (_, i) => `c${i}`);
    const abertos = contas.map((c) => vaga(c, 100, s.fn));
    await expect(vaga("c0", 100)).rejects.toMatchObject({ codigo: "leitura_em_andamento" });
    await expect(vaga("outra", 100)).rejects.toMatchObject({ codigo: "ocupado", status: 503, extra: { esperarS: 60 } });
    s.soltar();
    await Promise.all(abertos);
    await expect(vaga("c0", 100, () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    expect(await vaga("c0", 100)).toBe("ok");
  });

  it("o que está no disco e o que está chegando dividem o mesmo teto", async () => {
    const guardado = caminhoDoPdf(pasta, randomUUID());
    await writeFile(guardado, "");
    // Arquivo esparso: tem o tamanho, mas não ocupa o disco de quem testa.
    await truncate(guardado, LIMITES.pdf.espaco - 60 * MB);
    const s = segurar();
    // Sem Content-Length, reserva os 50 MB.
    const aberto = vaga("ana", undefined, s.fn);
    await s.dentro;
    await expect(vaga("bia", 11 * MB)).rejects.toMatchObject({ codigo: "ocupado" });
    expect(await vaga("bia", 10 * MB)).toBe("ok");
    s.soltar();
    await aberto;
    expect(await vaga("bia", 11 * MB)).toBe("ok");
    expect(await readdir(pasta)).toHaveLength(1);
  });

  describe("com tudo cheio e alguém novo chegando", () => {
    const KB = 1024;
    const { ritmo, carenciaS, janelaS, perdidoS } = LIMITES.lentos;
    let agora = 0;
    beforeEach(() => {
      agora += 10 * janelaS * 1000;
      vi.spyOn(performance, "now").mockImplementation(() => agora);
    });
    afterEach(() => void vi.mocked(performance.now).mockRestore());
    const passar = (s: number) => (agora += s * 1000);

    /** Um envio que só acaba quando o teste manda, ou quando perde o lugar. */
    const abrir = async (conta: string, tamanho = 100, corpo?: ReadableStream<Uint8Array<ArrayBuffer>>) => {
      let texto = "";
      let lugar!: Lugar;
      let acabar!: () => void;
      let entrou!: () => void;
      const dentro = new Promise<void>((ok) => (entrou = ok));
      const fim = comLugar(pasta, conta, randomUUID(), cabecalhos(tamanho, corpo), async (l, recebido) => {
        lugar = l;
        if (corpo) texto = await new Response(recebido).text();
        entrou();
        return new Promise<string>((ok, falhar) => {
          acabar = () => ok("ok");
          l.sinal.addEventListener("abort", () => falhar(l.sinal.reason as Error));
        });
      }).catch((e: { codigo: string; extra?: object }) => ({ codigo: e.codigo, ...e.extra }));
      await Promise.race([dentro, fim]);
      let total = 0;
      return { fim, texto: () => texto, acabar: () => acabar(), mandar: (bytes: number) => lugar.chegou((total += bytes)), saiu: () => lugar.sinal.aborted };
    };
    const lotar = (tamanho?: number, n: number = LIMITES.pdf.juntos) => Promise.all(Array.from({ length: n }, (_, i) => abrir(`c${i}`, tamanho)));
    const encerrar = (envios: Awaited<ReturnType<typeof abrir>>[]) => (envios.forEach((e) => e.acabar()), Promise.all(envios.map((e) => e.fim)));

    it("sai o mais lento, com um erro que diz quanto esperar, e só ele", async () => {
      const envios = await lotar();
      passar(carenciaS + 1);
      for (const [i, e] of envios.entries()) e.mandar(i === 3 ? 10 : i === 4 ? 500 : ritmo * 60);
      const nova = await abrir("nova");
      expect(envios.map((e) => e.saiu())).toEqual([false, false, false, true, false, false]);
      expect(await envios[3]?.fim).toEqual({ codigo: "ocupado", esperarS: 60 });
      const fins = await encerrar([...envios.filter((_, i) => i !== 3), nova]);
      expect(fins).toEqual(Array(6).fill("ok"));
    });
    it("quem chega só tira alguém depois de mostrar o começo de um PDF, e o corpo segue inteiro", async () => {
      const envios = await lotar();
      passar(carenciaS + 1);
      const nenhum = () => expect(envios.some((e) => e.saiu())).toBe(false);
      expect(await (await abrir("a", 100, emPedacos("isto não é um PDF"))).fim).toMatchObject({ codigo: "nao_e_pdf" });
      expect(await (await abrir("a", 100, emPedacos("x".repeat(1024), "%PDF-1.7"))).fim).toMatchObject({ codigo: "nao_e_pdf" });
      nenhum();
      const nova = await abrir("a", 100, emPedacos("%P", "DF-1.7", " o resto"));
      expect([nova.texto(), envios.filter((e) => e.saiu()).length]).toEqual(["%PDF-1.7 o resto", 1]);
      await encerrar([...envios, nova]);
    });
    it("mostrar o começo tem prazo e teto, uma vez por conta, e quem desiste abre lugar", async () => {
      const envios = await lotar();
      passar(carenciaS + 1);
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const { provando, provaS } = LIMITES.lentos;
      const parado = () => new ReadableStream<Uint8Array<ArrayBuffer>>();
      const tentar = (conta: string, quem = sinal()) => comLugar(pasta, conta, randomUUID(), cabecalhos(1, parado(), quem), async () => "ok").catch((e: { codigo: string }) => e.codigo);
      const foi = new AbortController();
      const esperas = Array.from({ length: provando }, (_, i) => tentar(`p${i}`, i ? undefined : foi.signal));
      expect(await tentar("p1")).toBe("leitura_em_andamento");
      expect(await tentar("outra")).toBe("ocupado");
      foi.abort();
      expect(await esperas[0]).toBe("interrompido");
      const depois = tentar("outra");
      vi.advanceTimersByTime(provaS * 1000);
      expect(await Promise.all([...esperas, depois])).toEqual(Array(provando + 1).fill("interrompido"));
      expect(envios.some((e) => e.saiu())).toBe(false);
      vi.useRealTimers();
      await encerrar(envios);
    });
    it("quem tem 1 Mbps não sai, nem com uma pausa curta", async () => {
      const envios = await lotar();
      for (let s = 0; s < 60; s += 5) {
        passar(5);
        // De 25 a 40 s, nada chega.
        if (s < 25 || s >= 40) for (const e of envios) e.mandar(5 * 125_000);
        if (s >= 10) expect(await (await abrir("nova")).fim, `${s} s`).toMatchObject({ codigo: "ocupado" });
      }
      expect(await encerrar(envios)).toEqual(Array(6).fill("ok"));
    });
    it("quem perde o lugar não gasta o tempo dele, por mais vezes que isso aconteça", async () => {
      for (let i = 0; i < 4; i++) {
        const envios = await lotar();
        passar(LIMITES.pdf.prazoS - 1);
        for (const e of envios.slice(1)) e.mandar(ritmo * LIMITES.pdf.prazoS);
        const nova = await abrir("nova");
        expect(envios[0]?.saiu()).toBe(true);
        await encerrar([...envios.slice(1), nova]);
      }
      expect(await vaga("c0", 1)).toBe("ok");
    });
    it("ninguém sai antes da carência nem acima do ritmo: quem chega é que espera", async () => {
      const envios = await lotar();
      passar(carenciaS - 1);
      expect(await (await abrir("nova")).fim).toMatchObject({ codigo: "ocupado" });
      passar(2);
      for (const e of envios) e.mandar(ritmo * 12);
      expect(await (await abrir("nova")).fim).toMatchObject({ codigo: "ocupado" });
      expect(await encerrar(envios)).toEqual(Array(6).fill("ok"));
    });
    it("vale o ritmo de agora: quem começou rápido e parou também é lento", async () => {
      const envios = await lotar();
      passar(carenciaS + 1);
      for (const e of envios) e.mandar(20 * MB);
      for (let s = 0; s < LIMITES.lentos.medidaS + carenciaS; s += carenciaS) {
        passar(carenciaS);
        for (const [n, e] of envios.entries()) e.mandar(n ? 2 * MB : 1);
      }
      const nova = await abrir("nova");
      expect(envios.map((e) => e.saiu())).toEqual([true, false, false, false, false, false]);
      await encerrar([...envios, nova]);
    });
    it("com lugar livre, o lento continua", async () => {
      const lento = await abrir("c0");
      passar(200);
      const nova = await abrir("nova");
      expect(lento.saiu()).toBe(false);
      expect(await encerrar([lento, nova])).toEqual(["ok", "ok"]);
    });
    it("por falta de espaço, sai quem precisar sair, e ninguém se nem isso bastar", async () => {
      const cheios = Math.floor(LIMITES.pdf.espaco / (50 * MB)) - 1;
      const envios = await lotar(50 * MB, cheios);
      await writeFile(caminhoDoPdf(pasta, randomUUID()), "x".repeat(KB));
      passar(carenciaS + 1);
      for (const e of envios.slice(1)) e.mandar(ritmo * 60);
      const nova = await abrir("nova", 50 * MB);
      expect([envios[0]?.saiu(), await envios[0]?.fim]).toMatchObject([true, { codigo: "ocupado" }]);
      // O que está parado no disco não sai do caminho de ninguém.
      const guardado = caminhoDoPdf(pasta, randomUUID());
      await writeFile(guardado, "");
      await truncate(guardado, 100 * MB);
      expect(await (await abrir("outra", 50 * MB)).fim).toMatchObject({ codigo: "ocupado" });
      expect(await encerrar([...envios.slice(1), nova])).toEqual(Array(cheios).fill("ok"));
    });
    it("quem gasta tempo demais com envios que não terminam espera, e duas quedas não bastam para isso", async () => {
      const cair = (conta: string, s: number) => comLugar(pasta, conta, randomUUID(), cabecalhos(1), async () => (passar(s), Promise.reject(new Error("caiu")))).catch(() => undefined);
      for (let i = 0; i < 2; i++) await cair("ana", LIMITES.pdf.prazoS);
      expect(await vaga("ana", 1)).toBe("ok");
      await cair("ana", perdidoS - 2 * LIMITES.pdf.prazoS);
      const erro = await vaga("ana", 1).catch((e: unknown) => e);
      expect(erro).toMatchObject({ codigo: "muitas_tentativas", status: 429 });
      expect(await vaga("bia", 1)).toBe("ok");
      passar((erro as { extra: { esperarS: number } }).extra.esperarS);
      expect(await vaga("ana", 1)).toBe("ok");
    });
  });
});
