import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Andamento, EditalNaLista } from "@/dados/tipos";

import type { Resposta } from "./conta";
import { acompanharLeitura, enviarPdf, etapaDe, idDoEndereco, INTERVALO, nomeDoPdf, pdfPendente } from "./leitura";

const edital = (id: string, situacao: EditalNaLista["situacao"], versao = 0): EditalNaLista => ({
  id, situacao, versao, falha: null, criadoEm: "2026-12-30T17:20:00.000Z", inicio: null, orgao: null, cargo: null, prova: null,
});

it("em que pé está cada PDF, e qual deles pede atenção", () => {
  expect((["recebido", "processando", "pronto", "falhou"] as const).map((s) => etapaDe(edital("a", s)))).toEqual(["fila", "lendo", "lida", "falhou"]);
  expect(etapaDe(edital("a", "falhou", 1)), "com dados, é um edital como os outros").toBeNull();
  expect(pdfPendente([edital("novo", "pronto", 3), edital("lido", "pronto"), edital("lendo", "processando")])?.id).toBe("lendo");
  expect(pdfPendente([edital("falhou", "falhou"), edital("lido", "pronto")])?.id).toBe("falhou");
  expect(pdfPendente([edital("a", "pronto", 1)])).toBeUndefined();
});

it("o nome do PDF é a hora do envio, no fuso da pessoa", () => {
  expect(nomeDoPdf(edital("a", "pronto"), "America/Sao_Paulo")).toBe("PDF enviado em 30/12 às 14h20");
});

it("do endereço só passa um id: ele entra no caminho dos pedidos", () => {
  const id = "0b7a1f8e-1111-4222-8333-944445555666";
  expect(idDoEndereco(id)).toBe(id);
  for (const ruim of [undefined, "", "novo", "../conta/sair", `${id}/../x`, `${id}?`, [id, id]]) expect(idDoEndereco(ruim)).toBeUndefined();
});

describe("acompanhar", () => {
  const ouvintes = new Set<() => void>();
  const pagina = {
    hidden: false,
    addEventListener: (_: string, fn: () => void) => ouvintes.add(fn),
    removeEventListener: (_: string, fn: () => void) => ouvintes.delete(fn),
  };
  const esconder = (sim: boolean) => {
    pagina.hidden = sim;
    ouvintes.forEach((avisar) => avisar());
  };
  let respostas: (() => Response | Promise<Response>)[];
  const pedir = vi.fn(async () => (respostas.length > 1 ? respostas.shift() : respostas[0])?.() ?? Response.error());
  const etapa = (a: Andamento) => () => Response.json(a);
  let recebidas: string[];
  const receber = (r: Resposta<Andamento>) => void recebidas.push(r.ok ? r.dados.etapa : r.falha.codigo);
  const passar = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  beforeEach(() => {
    vi.useFakeTimers();
    pagina.hidden = false;
    ouvintes.clear();
    recebidas = [];
    pedir.mockClear();
    vi.stubGlobal("document", pagina);
    vi.stubGlobal("fetch", pedir);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("pergunta a cada 3 s e para quando acaba", async () => {
    respostas = [etapa({ etapa: "fila" }), etapa({ etapa: "lendo" }), etapa({ etapa: "pronta", paginas: 2 })];
    acompanharLeitura("id", receber);
    await passar(0);
    expect(recebidas).toEqual(["fila"]);
    await passar(INTERVALO - 1);
    expect(pedir).toHaveBeenCalledTimes(1);
    await passar(1 + 10 * INTERVALO);
    expect(recebidas).toEqual(["fila", "lendo", "pronta"]);
    expect([pedir.mock.calls.length, ouvintes.size]).toEqual([3, 0]);
  });
  it("aba escondida não pergunta, e ao voltar pergunta na hora", async () => {
    respostas = [etapa({ etapa: "lendo" })];
    const parar = acompanharLeitura("id", receber);
    await passar(0);
    esconder(true);
    await passar(60_000);
    expect(pedir).toHaveBeenCalledTimes(1);
    esconder(false);
    await passar(0);
    expect(pedir).toHaveBeenCalledTimes(2);
    parar();
    await passar(60_000);
    expect(pedir).toHaveBeenCalledTimes(2);
  });
  it("sem internet insiste; com limite, espera o que o servidor pediu, mesmo se a aba voltar", async () => {
    const recusa = Response.json({ erro: "muitas_tentativas" }, { status: 429, headers: { "Retry-After": "30" } });
    respostas = [() => Promise.reject(new TypeError("caiu")), () => recusa, etapa({ etapa: "lendo" })];
    acompanharLeitura("id", receber)
    await passar(INTERVALO);
    expect(recebidas).toEqual(["sem_internet", "muitas_tentativas"]);
    esconder(true);
    esconder(false);
    await passar(29_000);
    expect(pedir).toHaveBeenCalledTimes(2);
    await passar(1_000);
    expect(recebidas.at(-1)).toBe("lendo");
  });
  it("cancelada em outra aba, para; sem sessão, só tenta quando a pessoa volta", async () => {
    respostas = [() => Response.json({ erro: "sem_sessao" }, { status: 401 }), () => Response.json({ erro: "nao_encontrado" }, { status: 404 })];
    acompanharLeitura("id", receber);
    await passar(60_000);
    expect(recebidas).toEqual(["sem_sessao"]);
    esconder(true);
    esconder(false);
    await passar(60_000);
    expect(recebidas).toEqual(["sem_sessao", "nao_encontrado"]);
    expect(pedir).toHaveBeenCalledTimes(2);
  });
});

describe("enviar", () => {
  /** O bastante do XMLHttpRequest para o caminho do envio. */
  class Pedido {
    static ultimo: Pedido;
    upload: { onprogress?: (e: { loaded: number }) => void; onload?: () => void } = {};
    status = 0;
    responseText = "";
    cabecalhos: Record<string, string> = {};
    enviado: unknown;
    onload?: () => void;
    onerror?: () => void;
    onabort?: () => void;
    open = vi.fn();
    setRequestHeader = vi.fn();
    getResponseHeader = (nome: string) => this.cabecalhos[nome] ?? null;
    abort = () => this.onabort?.();
    send = (corpo: unknown) => void (this.enviado = corpo);
    constructor() {
      Pedido.ultimo = this;
    }
    responder(status: number, texto: string, cabecalhos = {}) {
      Object.assign(this, { status, responseText: texto, cabecalhos });
      this.onload?.();
    }
  }
  const arquivo = new Blob(["%PDF-1.7"]);
  let andou: [number, boolean][];
  let controle: AbortController;
  const comecar = () => enviarPdf(arquivo, { sinal: controle.signal, aoAndar: (...a) => void andou.push(a) });
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("XMLHttpRequest", Pedido);
    andou = [];
    controle = new AbortController();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("manda o arquivo cru, diz quanto foi e devolve o id", async () => {
    const enviando = comecar();
    const pedido = Pedido.ultimo;
    expect(pedido.open).toHaveBeenCalledWith("POST", "/api/editais/pdf");
    expect(pedido.setRequestHeader).toHaveBeenCalledWith("Content-Type", "application/pdf");
    expect(pedido.enviado).toBe(arquivo);
    pedido.upload.onprogress?.({ loaded: 3 });
    pedido.upload.onload?.();
    expect(andou).toEqual([[3, false], [8, true]]);
    pedido.responder(202, '{"id":"novo"}');
    expect(await enviando).toEqual({ ok: true, dados: { id: "novo" } });
  });
  it("traduz a recusa, com o tempo de espera, e aguenta HTML", async () => {
    let enviando = comecar();
    Pedido.ultimo.responder(429, '{"erro":"envios_demais"}', { "Retry-After": "120" });
    expect(await enviando).toMatchObject({ ok: false, falha: { codigo: "envios_demais", esperarS: 120 } });
    enviando = comecar();
    Pedido.ultimo.responder(502, "<html>");
    expect(await enviando).toMatchObject({ falha: { codigo: "erro_interno" } });
    enviando = comecar();
    Pedido.ultimo.onerror?.();
    expect(await enviando).toMatchObject({ falha: { codigo: "sem_internet" } });
  });
  it("para quando a pessoa cancela ou quando nada anda", async () => {
    let enviando = comecar();
    controle.abort();
    expect(await enviando).toMatchObject({ falha: { codigo: "interrompido" } });
    controle = new AbortController();
    enviando = comecar();
    await vi.advanceTimersByTimeAsync(40_000);
    Pedido.ultimo.upload.onprogress?.({ loaded: 1 });
    await vi.advanceTimersByTimeAsync(40_000);
    expect(andou).toEqual([[1, false]]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await enviando).toMatchObject({ falha: { codigo: "interrompido" } });
  });
});
