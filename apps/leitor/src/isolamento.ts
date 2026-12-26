import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";

/*
 * Os programas que abrem o PDF rodam com o mesmo usuário do leitor, porque sem root não há como
 * trocar. Se um PDF tomar conta de um deles, duas barreiras protegem os PDFs seguintes:
 *
 * 1. O executável do Node na imagem não pode ser lido (modo 0711). Com isso, o Linux marca o
 *    processo como não inspecionável, e outro processo do mesmo usuário não abre a memória dele.
 *    O mesmo vale para o tini, que é o processo 1.
 * 2. Entre um PDF e outro, todos os processos do container morrem, menos esses dois, e a pasta
 *    temporária é esvaziada.
 */

const PRAZO_MS = 5_000;

/**
 * Lança se o container não tiver as duas barreiras. Também é o que impede `limparContainer` de rodar
 * fora dele, onde mataria os processos da pessoa.
 */
export function exigirContainer(): void {
  const inicial = readFileSync("/proc/1/comm", "utf8").trim();
  if (process.ppid !== 1 || inicial !== "tini") throw new Error("o leitor isolado precisa do tini da imagem como processo 1");
  // Os arquivos em /proc de um processo não inspecionável pertencem ao root.
  for (const pid of [1, process.pid]) {
    if (statSync(`/proc/${pid}/mem`).uid === process.getuid?.()) {
      throw new Error("a memória do leitor está aberta: o executável do Node e o tini devem ter modo 0711");
    }
  }
}

function outrosProcessos(): number {
  return readdirSync("/proc").filter((nome) => {
    if (!/^\d+$/.test(nome) || nome === "1" || nome === String(process.pid)) return false;
    try {
      // Um processo já morto, à espera do tini (Z ou X), não roda mais.
      return !/^State:\s+[ZX]/m.test(readFileSync(`/proc/${nome}/status`, "utf8"));
    } catch {
      return false;
    }
  }).length;
}

/** Mata todos os outros processos do container e esvazia a pasta temporária. Lança se sobrar algum. */
export async function limparContainer(): Promise<void> {
  exigirContainer();
  const fim = Date.now() + PRAZO_MS;
  do {
    try {
      // -1 é "todos, menos eu e o processo 1", de uma vez só: ninguém escapa criando filhos.
      process.kill(-1, "SIGKILL");
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== "ESRCH") throw erro;
    }
    if (outrosProcessos() === 0) {
      const pasta = tmpdir();
      for (const nome of readdirSync(pasta)) rmSync(join(pasta, nome), { recursive: true, force: true });
      return;
    }
    await esperar(10);
  } while (Date.now() < fim);
  throw new Error("sobraram processos depois da limpeza");
}
