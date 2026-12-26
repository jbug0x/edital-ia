import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { type ClientRequest, type IncomingMessage, request } from "node:http";
import { type AddressInfo, createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";

const RAIZ = resolve(import.meta.dirname, "..");
const BINARIOS = /^(pdfinfo|pdftotext|pdftoppm|pdftocairo|pdfimages|tesseract)$/;

export interface Resposta {
  status: number;
  corpo: unknown;
  ms: number;
}

/** Leitor de verdade, em processo separado e com pasta temporária só dele. */
export class Leitor {
  saida = "";
  private constructor(
    readonly processo: ChildProcess,
    readonly porta: number,
    readonly temporaria: string,
  ) {}

  static async subir(ambiente: Record<string, string> = {}): Promise<Leitor> {
    const porta = await portaLivre();
    const temporaria = mkdtempSync(join(tmpdir(), "qa-leitor-"));
    const processo = spawn(process.execPath, ["src/index.ts"], {
      cwd: RAIZ,
      env: { PATH: process.env.PATH, TMPDIR: temporaria, PORTA: String(porta), SEGREDO_DE_TESTE: "nao-repasse", ...ambiente },
      stdio: ["ignore", "pipe", "pipe"],
    });
    const leitor = new Leitor(processo, porta, temporaria);
    processo.stdout?.on("data", (d) => (leitor.saida += d));
    processo.stderr?.on("data", (d) => (leitor.saida += d));
    await leitor.ate(async () => (await leitor.saude()) === 200, "o leitor não subiu", 10_000);
    leitor.arquivosIniciais = new Set(leitor.listar());
    return leitor;
  }

  private arquivosIniciais = new Set<string>();

  private listar(): string[] {
    const compartilhada = readdirSync("/tmp").filter((n) => !n.startsWith("qa-leitor-")).map((n) => `/tmp/${n}`);
    return [...readdirSync(this.temporaria).map((n) => join(this.temporaria, n)), ...compartilhada];
  }

  async saude(): Promise<number> {
    return fetch(`http://127.0.0.1:${this.porta}/saude`).then((r) => r.status, () => 0);
  }

  /** O que sobrou: arquivos temporários novos e processos de leitura vivos. */
  sobras(): string[] {
    return [...this.listar().filter((n) => !this.arquivosIniciais.has(n)), ...processos().map((p) => p.nome)];
  }

  async semSobras(prazoMs = 3_000) {
    await this.ate(() => this.sobras().length === 0, () => `sobrou: ${this.sobras().join(", ")}`, prazoMs);
  }

  async ate(condicao: () => boolean | Promise<boolean>, falha: string | (() => string), prazoMs = 5_000) {
    const fim = Date.now() + prazoMs;
    while (!(await condicao())) {
      if (Date.now() > fim) throw new Error(`${typeof falha === "string" ? falha : falha()}\n${this.saida.slice(-2_000)}`);
      await esperar(25);
    }
  }

  /** Abre o pedido sem mandar o corpo, para o teste controlar o envio. */
  abrir(caminho: string, cabecalhos: Record<string, string | number> = {}): { pedido: ClientRequest; resposta: Promise<Resposta> } {
    const inicio = Date.now();
    const pedido = request({
      host: "127.0.0.1",
      port: this.porta,
      path: caminho,
      method: "POST",
      agent: false,
      headers: { "content-type": "application/pdf", ...cabecalhos },
    });
    const resposta = new Promise<Resposta>((ok, falhou) => {
      let respondeu = false;
      pedido.on("response", (r: IncomingMessage) => {
        respondeu = true;
        const partes: Buffer[] = [];
        r.on("data", (d: Buffer) => partes.push(d));
        r.on("error", falhou);
        r.on("end", () => {
          const texto = Buffer.concat(partes).toString("utf8");
          try {
            ok({ status: r.statusCode ?? 0, corpo: JSON.parse(texto), ms: Date.now() - inicio });
          } catch {
            falhou(new Error(`resposta ${r.statusCode} sem JSON: ${texto.slice(0, 200)}`));
          }
        });
      });
      // Depois da resposta, a conexão cortada durante o envio é esperada.
      pedido.on("error", (erro) => {
        if (!respondeu) falhou(erro);
      });
    });
    resposta.catch(() => undefined);
    return { pedido, resposta };
  }

  enviar(caminho: string, corpo: Buffer, semTamanho = false): Promise<Resposta> {
    const { pedido, resposta } = this.abrir(caminho, semTamanho ? { "transfer-encoding": "chunked" } : { "content-length": corpo.length });
    pedido.end(corpo);
    return resposta;
  }

  extrair(corpo: Buffer) {
    return this.enviar("/extrair", corpo);
  }

  async encerrar() {
    if (this.processo.exitCode === null && this.processo.signalCode === null) {
      const fim = new Promise((ok) => this.processo.once("exit", ok));
      this.processo.kill("SIGKILL");
      await fim;
    }
    rmSync(this.temporaria, { recursive: true, force: true });
  }
}

async function portaLivre(): Promise<number> {
  const servidor = createServer();
  await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
  const { port } = servidor.address() as AddressInfo;
  await new Promise((ok) => servidor.close(ok));
  return port;
}

/** Processos de leitura vivos nesta máquina, com a memória residente em MB. */
export function processos(): { pid: number; nome: string; memoria: number }[] {
  return readdirSync("/proc").filter((n) => /^\d+$/.test(n)).flatMap((pid) => {
    try {
      const estado = readFileSync(`/proc/${pid}/status`, "utf8");
      const nome = /^Name:\s+(.+)$/m.exec(estado)?.[1] ?? "";
      const memoria = Number(/^VmRSS:\s+(\d+)/m.exec(estado)?.[1] ?? 0) / 1024;
      return BINARIOS.test(nome) ? [{ pid: Number(pid), nome, memoria }] : [];
    } catch {
      return [];
    }
  });
}

export function memoriaDe(pid: number | undefined): number {
  return Number(/^VmRSS:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/status`, "utf8"))?.[1] ?? 0) / 1024;
}
