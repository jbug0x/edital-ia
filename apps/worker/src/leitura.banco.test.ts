import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { comUsuario, criarBanco } from "@edital/banco";
import { criarFila, FILA_LEITURA, FILA_LEITURA_FALHOU, pedirLeitura, type ItemDeLeitura } from "@edital/banco/fila";
import { caminhoDoPdf } from "@edital/banco/pdfs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { abrirPool, apagarContas, criarContas, url } from "../../../packages/banco/testes/ajudas.ts";
import { desistirDoPdf, lerPdf, limparTexto, TEXTO_MAXIMO, type Leitura } from "./leitura.ts";

const SEGREDO = "TEXTO-SECRETO-DO-EDITAL";
const admin = abrirPool("URL_BANCO_ADMIN");
const { db, encerrar } = criarBanco(url("URL_BANCO_WORKER"));
const [ana, bia] = [randomUUID(), randomUUID()];

/** Leitor de mentira: cada teste diz como ele responde. `pedidos` conta quantos PDFs chegaram inteiros. */
let responder: (resposta: ServerResponse) => void;
let pedidos = 0;
/** O endereço de cada pedido, e os itens que voltaram para a fila. */
let enderecos: string[] = [];
let devolvidos: ItemDeLeitura[] = [];
let desligados = 0;
let servidor: Server;
let urlLeitor: string;
const comJson = (status: number, corpo: unknown) => (r: ServerResponse) => void r.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(corpo));
const comPaginas = (...textos: string[]) =>
  comJson(200, { totalPaginas: textos.length, paginas: textos.map((texto, i) => ({ numero: i + 1, origem: texto ? "texto" : "vazia", texto })) });

let pasta: string;
let parar: AbortController;
const leitura = (mais: Partial<Leitura> = {}): Leitura => ({ db, pasta, urlLeitor, sinal: parar.signal, pedirOcr: async (i) => devolvidos.push(i) > 0, conferirMs: 50, leitor: { esperaMs: 0 }, ...mais });

async function novo(dono = ana, corpo = "%PDF-1.7 de teste") {
  const { rows } = await admin.query<{ id: string }>("insert into edital.editais (usuario_id) values ($1) returning id", [dono]);
  const edital = rows[0]?.id ?? "";
  await writeFile(caminhoDoPdf(pasta, edital), corpo);
  return { edital, usuario: dono };
}
const situacaoDe = async (id: string) => (await admin.query("select situacao, falha from edital.editais where id = $1", [id])).rows[0];
const textosDe = async (id: string) => (await admin.query("select numero, origem, texto from edital.paginas where edital_id = $1 order by numero", [id])).rows;
/** O que os workers de verdade escreveram no terminal. */
let saida = "";
const ate = async (condicao: () => boolean | Promise<boolean>, prazoMs = 10_000) => {
  const fim = Date.now() + prazoMs;
  while (!(await condicao())) {
    if (Date.now() > fim) throw new Error(`não aconteceu a tempo\n${saida}`);
    await new Promise((r) => setTimeout(r, 50));
  }
};

beforeAll(async () => {
  await criarContas(admin, [ana, bia]);
  servidor = createServer((pedido, resposta) => {
    if (pedido.url === "/saude") return comJson(200, {})(resposta);
    resposta.on("close", () => void (resposta.writableFinished || desligados++));
    pedido.resume().on("end", () => {
      pedidos++;
      enderecos.push(pedido.url ?? "");
      responder(resposta);
    });
  });
  await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
  urlLeitor = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "worker-pdfs-"));
  parar = new AbortController();
  [pedidos, desligados, enderecos, devolvidos] = [0, 0, [], []];
  responder = comPaginas("um", "", "três");
});
afterEach(async () => {
  await admin.query("delete from edital.editais where usuario_id in ($1, $2)", [ana, bia]);
  await rm(pasta, { recursive: true, force: true });
});
afterAll(async () => {
  await apagarContas(admin, [ana, bia]);
  servidor.closeAllConnections();
  servidor.close();
  await Promise.all([admin.end(), encerrar()]);
});

describe("ler um PDF", () => {
  it("guarda o texto de cada página, marca como pronta e apaga o PDF", async () => {
    const item = await novo();
    expect(await lerPdf(leitura(), item)).toBe("pronta, 3 páginas");
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "pronto", falha: null });
    expect(await textosDe(item.edital)).toEqual([
      { numero: 1, origem: "texto", texto: "um" },
      { numero: 2, origem: "vazia", texto: "" },
      { numero: 3, origem: "texto", texto: "três" },
    ]);
    expect(await readdir(pasta)).toEqual([]);
  });

  it("processar de novo não muda nada, e apaga o PDF que a queda deixou", async () => {
    const item = await novo();
    await lerPdf(leitura(), item);
    await writeFile(caminhoDoPdf(pasta, item.edital), "%PDF-");
    responder = comPaginas("outro texto");
    expect(await lerPdf(leitura(), item)).toBe("já não era esperada");
    expect([pedidos, (await textosDe(item.edital)).length, await readdir(pasta)]).toEqual([1, 3, []]);
  });

  it("dois workers no mesmo item gravam uma vez só", async () => {
    const item = await novo();
    const fins = await Promise.all([lerPdf(leitura(), item), lerPdf(leitura(), item)]);
    expect(fins.filter((f) => f.startsWith("pronta"))).toHaveLength(1);
    expect(await textosDe(item.edital)).toHaveLength(3);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "pronto", falha: null });
  });

  it("guarda texto hostil como dado, sem o que o Postgres não aceita", async () => {
    const hostil = `a\u0000b\u0007\tc\n'); drop table edital.editais; --\ud800 <script>`;
    responder = comPaginas(hostil);
    const item = await novo();
    await lerPdf(leitura(), item);
    expect((await textosDe(item.edital))[0].texto).toBe("ab\tc\n'); drop table edital.editais; --\ufffd <script>");
    expect(limparTexto("linha\r\n\ffim\u007f")).toBe("linha\nfim");
  });

  it("id de outra conta não lê nem marca o edital dela", async () => {
    const daBia = await novo(bia);
    expect(await lerPdf(leitura(), { edital: daBia.edital, usuario: ana })).toBe("já não era esperada");
    expect([await situacaoDe(daBia.edital), pedidos]).toEqual([{ situacao: "recebido", falha: null }, 0]);
  });

  it.each([{}, { edital: "../../etc/passwd", usuario: ana }, { edital: ana, usuario: ana, extra: 1 }])("recusa item estranho na fila: %j", async (item) => {
    await expect(lerPdf(leitura(), item)).rejects.toThrow();
    expect(pedidos).toBe(0);
  });
});

describe("item cujo edital é de outra conta", () => {
  it.each([
    ["ler", (item: ItemDeLeitura) => lerPdf(leitura(), item)],
    ["desistir", (item: ItemDeLeitura) => desistirDoPdf(leitura(), item)],
  ])("%s não apaga o PDF nem encerra a leitura dela", async (_caso, agir) => {
    const daBia = await novo(bia);
    await agir({ edital: daBia.edital, usuario: ana });
    expect([await situacaoDe(daBia.edital), await readdir(pasta)]).toEqual([{ situacao: "recebido", falha: null }, [`${daBia.edital}.pdf`]]);
    expect(await lerPdf(leitura(), daBia)).toBe("pronta, 3 páginas");
  });
  it("o PDF de um edital que não existe mais sai", async () => {
    const item = await novo();
    await admin.query("delete from edital.editais where id = $1", [item.edital]);
    await lerPdf(leitura(), item);
    expect(await readdir(pasta)).toEqual([]);
  });
});

describe("leitura em duas passagens", () => {
  it("o PDF que precisa de OCR volta para a fila com o arquivo, e a segunda passagem lê", async () => {
    responder = comJson(422, { erro: "precisa_de_ocr" });
    const item = await novo();
    expect(await lerPdf(leitura(), item)).toBe("de volta à fila, para o OCR");
    expect([await situacaoDe(item.edital), await readdir(pasta), devolvidos]).toEqual([{ situacao: "recebido", falha: null }, [`${item.edital}.pdf`], [item]]);
    responder = comJson(200, { totalPaginas: 2, paginas: [{ numero: 1, origem: "ocr", texto: "um" }, { numero: 2, origem: "nao_lida", texto: "" }] });
    expect(await lerPdf(leitura(), { ...item, ocr: true })).toBe("pronta, 2 páginas");
    expect(enderecos).toEqual(["/extrair?ocr=0", "/extrair"]);
    expect((await textosDe(item.edital)).map((p) => p.origem)).toEqual(["ocr", "nao_lida"]);
    expect(await readdir(pasta)).toEqual([]);
  });
  it("na segunda passagem, o mesmo aviso é falha, e não outra volta", async () => {
    responder = comJson(422, { erro: "precisa_de_ocr" });
    const item = await novo();
    expect(await lerPdf(leitura(), { ...item, ocr: true })).toBe("falha_interna");
    expect(devolvidos).toEqual([]);
  });
  it("se não ficou nenhum item na fila, a leitura termina com falha, e o PDF sai", async () => {
    responder = comJson(422, { erro: "precisa_de_ocr" });
    const item = await novo();
    expect(await lerPdf(leitura({ pedirOcr: async () => false }), item)).toBe("falha_interna");
    expect([await situacaoDe(item.edital), await readdir(pasta)]).toEqual([{ situacao: "falhou", falha: "falha_interna" }, []]);
  });
  it("se a fila cai na hora da volta, a tentativa falha e o PDF continua guardado", async () => {
    responder = comJson(422, { erro: "precisa_de_ocr" });
    const item = await novo();
    await expect(lerPdf(leitura({ pedirOcr: () => Promise.reject(new Error("caiu")) }), item)).rejects.toThrow();
    expect([await situacaoDe(item.edital), await readdir(pasta)]).toEqual([{ situacao: "recebido", falha: null }, [`${item.edital}.pdf`]]);
  });
});

describe("falha do próprio PDF encerra sem repetir", () => {
  it.each([
    ["protegido_por_senha", 422, "protegido_por_senha"],
    ["corrompido", 422, "corrompido"],
    ["paginas_demais", 422, "paginas_demais"],
    ["ocr_demais", 422, "ocr_demais"],
    ["tempo_esgotado", 504, "tempo_esgotado"],
    ["pedido_invalido", 400, "falha_interna"],
    ["codigo inventado", 418, "falha_interna"],
  ])("%s", async (erro, status, falha) => {
    responder = comJson(status, { erro });
    const item = await novo();
    expect(await lerPdf(leitura(), item)).toBe(falha);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "falhou", falha });
    expect([await readdir(pasta), await textosDe(item.edital)]).toEqual([[], []]);
  });

  it("texto demais", async () => {
    responder = comPaginas("x".repeat(TEXTO_MAXIMO), "x");
    const item = await novo();
    expect(await lerPdf(leitura(), item)).toBe("grande_demais");
  });

  it("o PDF sumiu do volume", async () => {
    const item = await novo();
    await rm(caminhoDoPdf(pasta, item.edital));
    expect(await lerPdf(leitura(), item)).toBe("falha_interna");
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "falhou", falha: "falha_interna" });
  });
});

describe("o que vale tentar de novo volta para a fila com o PDF guardado", () => {
  it.each([
    ["ocupado", comJson(503, { erro: "ocupado" })],
    ["falha_interna", comJson(500, { erro: "falha_interna" })],
    ["indisponivel", (r: ServerResponse) => void r.destroy()],
  ])("%s", async (codigo, resposta) => {
    responder = resposta;
    const item = await novo();
    await expect(lerPdf(leitura(), item)).rejects.toThrow(`leitor: ${codigo}`);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "recebido", falha: null });
    expect(await readdir(pasta)).toHaveLength(1);
    responder = comPaginas("agora foi");
    expect(await lerPdf(leitura(), item)).toBe("pronta, 1 páginas");
  });

  it("leitor fora do ar, e depois de todas as tentativas a leitura falha e o PDF sai", async () => {
    const item = await novo();
    await expect(lerPdf(leitura({ urlLeitor: "http://127.0.0.1:1" }), item)).rejects.toThrow("leitor: indisponivel");
    await desistirDoPdf(leitura(), item);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "falhou", falha: "falha_interna" });
    expect(await readdir(pasta)).toEqual([]);
  });

  it("desistir não mexe na leitura que já ficou pronta", async () => {
    const item = await novo();
    await lerPdf(leitura(), item);
    await desistirDoPdf(leitura(), item);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "pronto", falha: null });
  });

  it("falha do banco ao gravar não leva o texto para a fila nem para o log", async () => {
    // Número repetido não passa do cliente do leitor. Aqui quem falha é o próprio INSERT, com o texto entre os parâmetros.
    responder = comPaginas(SEGREDO);
    const item = await novo();
    await admin.query("insert into edital.paginas (edital_id, usuario_id, numero, origem, texto) values ($1, $2, 1, 'texto', 'antigo')", [item.edital, ana]);
    const erro: unknown = await lerPdf(leitura(), item).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(Error);
    expect((erro as Error).message).toBe("23505");
    expect(JSON.stringify(erro, Object.getOwnPropertyNames(erro)) + String((erro as Error).cause)).not.toContain(SEGREDO);
  });
});

describe("cancelar no meio", () => {
  const nunca = () => undefined;
  it.each([
    ["o edital", (id: string) => admin.query("delete from edital.editais where id = $1", [id])],
    ["a conta", () => apagarContas(admin, [bia])],
  ])("apagar %s durante a leitura solta o leitor e apaga o PDF", async (_caso, apagar) => {
    responder = nunca;
    const item = await novo(bia);
    const lendo = lerPdf(leitura(), item);
    await ate(() => pedidos === 1);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "processando", falha: null });
    await apagar(item.edital);
    expect(await lendo).toBe("cancelada");
    await ate(() => desligados === 1);
    expect(await readdir(pasta)).toEqual([]);
    if (!(await admin.query("select 1 from edital.contas where id = $1", [bia])).rowCount) await criarContas(admin, [bia]);
  });

  it("apagar logo antes de gravar não deixa texto", async () => {
    const item = await novo();
    responder = (r) => void admin.query("delete from edital.editais where id = $1", [item.edital]).then(() => comPaginas("tarde demais")(r));
    expect(await lerPdf(leitura({ conferirMs: 60_000 }), item)).toBe("cancelada");
    expect([await textosDe(item.edital), await readdir(pasta)]).toEqual([[], []]);
  });

  it("parar o worker devolve o item para a fila", async () => {
    responder = nunca;
    const item = await novo();
    const lendo = lerPdf(leitura(), item);
    await ate(() => pedidos === 1);
    parar.abort();
    await expect(lendo).rejects.toThrow();
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "recebido", falha: null });
    expect(await readdir(pasta)).toHaveLength(1);
  });
});

describe("o worker de verdade, com a fila", () => {
  const RAIZ = fileURLToPath(new URL("..", import.meta.url));
  const processos: ChildProcess[] = [];
  const fila = criarFila(url("URL_BANCO_APP"), "publica");
  fila.on("error", () => undefined);
  const { db: dbDoApp, encerrar: fecharApp } = criarBanco(url("URL_BANCO_APP"));

  function subir(leitor = urlLeitor) {
    const processo = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
      cwd: RAIZ,
      env: { ...process.env, URL_LEITOR: leitor, PASTA_DOS_PDFS: pasta, PORTA_SAUDE: "4391" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    for (const cano of [processo.stdout, processo.stderr]) cano.on("data", (d: Buffer) => (saida += d.toString()));
    processos.push(processo);
    return processo;
  }
  const publicar = async () => {
    const item = await novo();
    await comUsuario(dbDoApp, ana, (tx) => pedirLeitura(fila, tx, item));
    return item;
  };
  const doItem = async (id: string) =>
    (await admin.query("select name, state, retry_count, data, output from fila.job where data ->> 'edital' = $1 order by created_on", [id])).rows;

  const esvaziar = () => admin.query("delete from fila.job where name in ($1, $2)", [FILA_LEITURA, FILA_LEITURA_FALHOU]);
  beforeAll(async () => {
    await fila.start();
    // Sobra de outros testes atrasaria estes.
    await esvaziar();
  });
  beforeEach(() => void (saida = ""));
  afterEach(async () => {
    for (const p of processos.splice(0)) {
      if (p.exitCode !== null || p.signalCode !== null) continue;
      const fim = new Promise((ok) => p.once("exit", ok));
      p.kill("SIGKILL");
      await fim;
    }
    await esvaziar();
  });
  afterAll(async () => {
    await fila.stop({ graceful: false });
    await fecharApp();
  });

  it("a fila só leva os ids, e o log não traz texto nem id de pessoa", async () => {
    responder = comPaginas(SEGREDO);
    const item = await publicar();
    expect(await doItem(item.edital)).toMatchObject([{ name: FILA_LEITURA, state: "created", data: item }]);
    subir();
    await ate(async () => (await situacaoDe(item.edital)).situacao === "pronto", 20_000);
    await ate(async () => (await doItem(item.edital))[0].state === "completed");
    expect(saida).toMatch(/edital\.leitura: item [\w-]+, pronta, 1 páginas, em \d+ ms/);
    for (const proibido of [SEGREDO, item.usuario, item.edital, pasta]) expect(saida).not.toContain(proibido);
    expect(JSON.stringify(await doItem(item.edital))).not.toContain(SEGREDO);
  }, 40_000);

  it("transação desfeita não deixa item na fila", async () => {
    const item = await novo();
    await expect(comUsuario(dbDoApp, ana, async (tx) => {
      await pedirLeitura(fila, tx, item);
      throw new Error("desfaz");
    })).rejects.toThrow("desfaz");
    expect(await doItem(item.edital)).toEqual([]);
  });

  it("lê um por vez", async () => {
    let [juntos, maior] = [0, 0];
    responder = (r) => {
      maior = Math.max(maior, ++juntos);
      setTimeout(() => (juntos--, comPaginas("ok")(r)), 300);
    };
    const itens = [await publicar(), await publicar(), await publicar()];
    subir();
    await ate(async () => (await Promise.all(itens.map((i) => situacaoDe(i.edital)))).every((s) => s.situacao === "pronto"), 30_000);
    expect(maior).toBe(1);
  }, 45_000);

  it("quem só tem texto passa na frente de quem precisa de OCR", async () => {
    const ordem: string[] = [];
    // O leitor de mentira não vê o conteúdo: os dois primeiros pedidos sem OCR são dos escaneados.
    responder = (r) => {
      const semOcr = enderecos.at(-1)?.includes("ocr=0");
      if (semOcr && enderecos.length <= 2) return comJson(422, { erro: "precisa_de_ocr" })(r);
      ordem.push(semOcr ? "texto" : "ocr");
      comPaginas("ok")(r);
    };
    const itens = [await publicar(), await publicar(), await publicar()];
    subir();
    await ate(async () => (await Promise.all(itens.map((i) => situacaoDe(i.edital)))).every((s) => s.situacao === "pronto"), 40_000);
    expect(ordem).toEqual(["texto", "ocr", "ocr"]);
    expect(await readdir(pasta)).toEqual([]);
  }, 60_000);

  it("quem esperou demais se alterna com quem acabou de chegar", async () => {
    const ordem: string[] = [];
    const nomes = new Map<string, string>();
    responder = (r) => void admin.query("select id from edital.editais where situacao = 'processando' and usuario_id = $1", [ana]).then(({ rows }) => {
      ordem.push(nomes.get(rows[0]?.id) ?? "?");
      comPaginas("ok")(r);
    });
    for (const nome of ["novo 1", "novo 2", "novo 3", "novo 4", "velho 1", "velho 2"]) {
      const { edital } = await publicar();
      nomes.set(edital, nome);
      if (nome.startsWith("velho")) await admin.query("update fila.job set priority = -1000, created_on = created_on - interval '1 hour' where data ->> 'edital' = $1", [edital]);
    }
    subir();
    await ate(() => ordem.length === 6, 40_000);
    expect(ordem).toEqual(["novo 1", "velho 1", "novo 2", "velho 2", "novo 3", "novo 4"]);
    await ate(async () => (await readdir(pasta)).length === 0);
  }, 60_000);

  it("morto no meio e religado, lê de novo e grava uma vez", async () => {
    responder = () => undefined;
    const item = await publicar();
    const primeiro = subir();
    await ate(() => pedidos === 1, 20_000);
    primeiro.kill("SIGKILL");
    await ate(() => primeiro.signalCode !== null);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "processando", falha: null });
    expect(existsSync(caminhoDoPdf(pasta, item.edital))).toBe(true);

    // Faz o prazo do último sinal de vida e o intervalo entre manutenções vencerem sem esperar.
    await admin.query("update fila.job set heartbeat_on = heartbeat_on - interval '5 minutes', started_on = started_on - interval '5 minutes' where data ->> 'edital' = $1", [item.edital]);
    await admin.query("update fila.queue set monitor_claim_on = null, monitor_on = null");
    responder = comPaginas("depois da queda");
    subir();
    await ate(async () => (await doItem(item.edital))[0].state === "retry", 90_000);
    await admin.query("update fila.job set start_after = now() where data ->> 'edital' = $1", [item.edital]);
    await ate(async () => (await situacaoDe(item.edital)).situacao === "pronto", 20_000);
    expect(await textosDe(item.edital)).toHaveLength(1);
    await ate(async () => (await readdir(pasta)).length === 0);
  }, 150_000);

  it("falhou em todas as tentativas: avisa a pessoa e apaga o PDF", async () => {
    responder = comJson(500, { erro: "falha_interna" });
    const item = await publicar();
    await admin.query("update fila.job set retry_limit = 1, retry_delay = 0, retry_backoff = false where data ->> 'edital' = $1", [item.edital]);
    subir();
    await ate(async () => (await situacaoDe(item.edital)).situacao === "falhou", 40_000);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "falhou", falha: "falha_interna" });
    expect(pedidos).toBe(2);
    await ate(async () => (await readdir(pasta)).length === 0);
  }, 60_000);

  it("SIGTERM no meio encerra a tempo e devolve o item", async () => {
    responder = () => undefined;
    const item = await publicar();
    const processo = subir();
    await ate(() => pedidos === 1, 20_000);
    const inicio = Date.now();
    processo.kill("SIGTERM");
    await ate(() => processo.exitCode !== null);
    expect([processo.exitCode, Date.now() - inicio < 7_000]).toEqual([0, true]);
    expect(await doItem(item.edital)).toMatchObject([{ state: "retry" }]);
    expect(await situacaoDe(item.edital)).toEqual({ situacao: "recebido", falha: null });
  }, 40_000);
});
