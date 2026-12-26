import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { connect, type AddressInfo } from "node:net";
import { setTimeout as esperar } from "node:timers/promises";
import { afterEach, describe, expect, test, vi } from "vitest";
import { criarServidor } from "../src/servidor.ts";
import { Leitor, processos } from "./leitor.ts";
import { criarPdf, desenharTexto } from "./pdf.ts";

vi.setConfig({ testTimeout: 15_000 });

const NORMAL = criarPdf([{ linhas: Array<string>(8).fill("Marca-do-documento, com texto digital de sobra para dispensar o OCR.") }]);
const IMAGEM = desenharTexto(Array<string>(12).fill("TEXTO EM IMAGEM PARA LEITURA"));
/** Muitas páginas de OCR, no limite padrão: leva dezenas de segundos se ninguém interromper. */
const DEMORADO = criarPdf(Array.from({ length: 40 }, () => ({ imagem: IMAGEM, largura: 600, altura: 420 })));
const OCUPADO = { status: 503, corpo: { erro: "ocupado" } };

let leitor: Leitor | undefined;
afterEach(async () => {
  const usado = leitor;
  leitor = undefined;
  await usado?.encerrar();
  expect(usado?.saida ?? "").not.toMatch(/Marca-do-documento|TEXTO EM IMAGEM/);
});

const atual = () => {
  if (!leitor) throw new Error("o teste não subiu o leitor");
  return leitor;
};
const lendo = () => atual().ate(() => processos().length > 0, "nenhum processo de leitura começou");
const vagaLivre = async () => {
  await atual().semSobras();
  expect(await atual().extrair(NORMAL)).toMatchObject({ status: 200, corpo: { totalPaginas: 1 } });
};

describe("uma vaga", () => {
  test("segundo pedido recebe ocupado, e desconectar devolve a vaga", async () => {
    leitor = await Leitor.subir({ TEMPO_LIMITE_S: "60" });
    const { pedido } = leitor.abrir("/extrair", { "content-length": DEMORADO.length });
    pedido.end(DEMORADO);
    await lendo();
    expect(await leitor.extrair(NORMAL)).toMatchObject(OCUPADO);
    expect(await leitor.enviar("/paginas?numeros=1", NORMAL)).toMatchObject(OCUPADO);
    // O pedido recusado não pode soltar a vaga do outro.
    expect(await leitor.extrair(NORMAL)).toMatchObject(OCUPADO);
    expect(await leitor.saude()).toBe(200);
    pedido.destroy();
    await vagaLivre();
  });

  test("volta depois de sucesso, de cada erro e de pedido inválido", async () => {
    leitor = await Leitor.subir({ TEMPO_LIMITE_S: "20", LIMITE_MB: "1" });
    for (const [rota, corpo, status] of [
      ["/extrair", NORMAL, 200],
      ["/extrair", Buffer.from("nada"), 415],
      ["/extrair", Buffer.from("%PDF-1.7\n"), 422],
      ["/extrair", Buffer.alloc(3 * 1024 * 1024), 413],
      ["/extrair", criarPdf([{}], { senhaDeAbertura: "x" }), 422],
      ["/paginas?numeros=9", NORMAL, 400],
      ["/paginas?numeros=1", NORMAL, 200],
    ] as const) {
      expect((await leitor.enviar(rota, corpo)).status).toBe(status);
      await vagaLivre();
    }
  });

  test("tempo esgotado responde 504, mata os processos e devolve a vaga", async () => {
    leitor = await Leitor.subir({ TEMPO_LIMITE_S: "1" });
    const { ms, ...resposta } = await leitor.extrair(DEMORADO);
    expect(resposta).toEqual({ status: 504, corpo: { erro: "tempo_esgotado" } });
    expect(ms).toBeLessThan(3_000);
    await vagaLivre();
  });

  test("dois pedidos no mesmo instante: só um é atendido", async () => {
    leitor = await Leitor.subir({ TEMPO_LIMITE_S: "1" });
    const respostas = await Promise.all([leitor.extrair(DEMORADO), leitor.extrair(DEMORADO), leitor.extrair(DEMORADO)]);
    expect(respostas.map((r) => r.status).sort()).toEqual([503, 503, 504]);
    await vagaLivre();
  });
});

test("páginas demais para o OCR são recusadas antes de começar", async () => {
  leitor = await Leitor.subir({ LIMITE_PAGINAS_OCR: "1", TEMPO_LIMITE_S: "20" });
  expect(await leitor.extrair(DEMORADO)).toMatchObject({ status: 422, corpo: { erro: "ocr_demais" } });
  await vagaLivre();
});

describe("cliente que não termina o envio", () => {
  test("desconectar no meio do corpo devolve a vaga", async () => {
    leitor = await Leitor.subir({ TEMPO_LIMITE_S: "60" });
    const { pedido } = leitor.abrir("/extrair", { "content-length": NORMAL.length });
    pedido.write(NORMAL.subarray(0, 200));
    await esperar(300);
    pedido.destroy();
    await vagaLivre();
  });

  test("envio a conta-gotas acaba dentro do tempo limite", async () => {
    leitor = await Leitor.subir({ TEMPO_LIMITE_S: "2" });
    const { pedido, resposta } = leitor.abrir("/extrair", { "content-length": 1_000_000 });
    pedido.write("%PDF-1.7\n");
    const gotas = setInterval(() => pedido.write(" "), 50);
    try {
      const fim = await Promise.race([
        resposta.then((r) => ({ status: r.status, corpo: r.corpo }), () => "conexão fechada"),
        esperar(4_000, "ainda preso"),
      ]);
      expect([{ status: 504, corpo: { erro: "tempo_esgotado" } }, "conexão fechada"]).toContainEqual(fim);
      await vagaLivre();
    } finally {
      clearInterval(gotas);
      pedido.destroy();
    }
  });
});

test("cliente que não lê a resposta perde a conexão e devolve a vaga", async () => {
  // O prazo de 30 s não é variável de ambiente, então este teste sobe o servidor aqui, com um prazo menor.
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  const servidor = criarServidor({ tempoRespostaMs: 1_000 }).listen(0, "127.0.0.1");
  await once(servidor, "listening");
  const { port } = servidor.address() as AddressInfo;
  const pedir = (corpo: Buffer, caminho: string) =>
    fetch(`http://127.0.0.1:${port}${caminho}`, { method: "POST", headers: { "content-type": "application/pdf" }, body: new Uint8Array(corpo) });
  // Ruído quase não comprime: a resposta passa de 10 MB e não cabe nos buffers da conexão.
  const ruido = { largura: 1_200, altura: 1_200, bits: 8 as const, dados: Buffer.from(randomBytes(1_440_000).toString("hex")), filtro: "/ASCIIHexDecode" };
  const pdf = criarPdf(Array.from({ length: 6 }, () => ({ imagem: ruido, largura: 800, altura: 800 })));
  const surdo = connect(port, "127.0.0.1");
  surdo.on("error", () => undefined).pause();
  try {
    surdo.write(`POST /paginas?numeros=1,2,3,4,5,6 HTTP/1.1\r\nhost: x\r\ncontent-type: application/pdf\r\ncontent-length: ${pdf.length}\r\n\r\n`);
    surdo.write(pdf);
    await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.stringContaining("/paginas ok")), { timeout: 10_000 });
    // Presa enquanto o prazo corre, livre depois dele.
    expect((await pedir(NORMAL, "/extrair")).status).toBe(503);
    await vi.waitFor(async () => expect((await pedir(NORMAL, "/extrair")).status).toBe(200), { timeout: 4_000, interval: 100 });
  } finally {
    surdo.destroy();
    servidor.closeAllConnections();
    servidor.close();
    log.mockRestore();
  }
});

test("SIGTERM durante a leitura encerra no prazo do Docker, sem deixar nada", async () => {
  leitor = await Leitor.subir({ TEMPO_LIMITE_S: "60" });
  const { pedido, resposta } = leitor.abrir("/extrair", { "content-length": DEMORADO.length });
  pedido.end(DEMORADO);
  await lendo();
  const saiu = new Promise<number | null>((ok) => atual().processo.once("exit", ok));
  leitor.processo.kill("SIGTERM");
  // O Docker espera 10 s antes do SIGKILL, que não dá chance de apagar o PDF.
  expect(await Promise.race([saiu, esperar(9_000, "não encerrou")])).toBe(0);
  await resposta.catch(() => undefined);
  await leitor.semSobras(500);
});
