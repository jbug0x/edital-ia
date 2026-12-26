import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { ErroDoLeitor } from "./contrato.ts";

export type OpcoesDeExecucao = {
  /** Pasta de trabalho. Também recebe os temporários que o programa criar. */
  pasta: string;
  /** Aborta quando o pedido acaba antes da hora. O motivo do aborto vira o erro. */
  sinal: AbortSignal;
  tempoMs: number;
  /** Máximo de bytes aceitos em stdout. Passar disso mata o processo. */
  saidaMaxima: number;
};

export type Resultado = { codigo: number; saida: Buffer; erros: string };

const ERROS_MAXIMO = 64 * 1024;

/**
 * Roda um programa sem shell, em um grupo de processos próprio, com teto de tempo e de saída.
 * Só resolve ou rejeita depois que o processo terminou, para a pasta poder ser apagada.
 */
export function executar(programa: string, argumentos: string[], opcoes: OpcoesDeExecucao): Promise<Resultado> {
  const { pasta, sinal, tempoMs, saidaMaxima } = opcoes;
  return new Promise((resolver, rejeitar) => {
    if (sinal.aborted) {
      rejeitar(sinal.reason);
      return;
    }
    const filho = spawn(programa, argumentos, {
      cwd: pasta,
      // Lista fechada: nada do ambiente do leitor chega ao programa.
      env: {
        PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
        LANG: "C.UTF-8",
        HOME: pasta,
        TMPDIR: pasta,
        OMP_THREAD_LIMIT: "1",
      } as unknown as NodeJS.ProcessEnv,
      stdio: ["ignore", "pipe", "pipe"],
      // Líder de um grupo novo: matar o grupo leva junto os processos netos.
      detached: true,
    });

    let falha: unknown;
    const matar = (motivo: unknown) => {
      falha ??= motivo;
      if (filho.pid === undefined) return;
      try {
        process.kill(-filho.pid, "SIGKILL");
      } catch {
        filho.kill("SIGKILL");
      }
      // Um neto que saiu do grupo pode segurar os canos e impedir o evento "close".
      filho.stdout.destroy();
      filho.stderr.destroy();
    };
    const aoAbortar = () => matar(sinal.reason);
    sinal.addEventListener("abort", aoAbortar, { once: true });
    const relogio = setTimeout(() => matar(new ErroDoLeitor("tempo_esgotado")), tempoMs);

    // Se faltar memória no container, o kernel deve matar o filho, e não o leitor.
    if (process.platform === "linux" && filho.pid !== undefined) {
      writeFile(`/proc/${filho.pid}/oom_score_adj`, "1000").catch(() => undefined);
    }

    const partes: Buffer[] = [];
    let recebidos = 0;
    filho.stdout.on("data", (parte: Buffer) => {
      recebidos += parte.length;
      if (recebidos > saidaMaxima) matar(new ErroDoLeitor("grande_demais"));
      else partes.push(parte);
    });
    let erros = "";
    filho.stderr.on("data", (parte: Buffer) => {
      // Continua lendo depois do teto, senão o programa trava com o cano cheio.
      if (erros.length < ERROS_MAXIMO) erros += parte.toString("latin1");
    });

    const terminar = () => {
      clearTimeout(relogio);
      sinal.removeEventListener("abort", aoAbortar);
    };
    filho.once("error", (erro: NodeJS.ErrnoException) => {
      terminar();
      rejeitar(erro.code === "ENOENT" ? new Error(`programa ausente: ${programa}`) : erro);
    });
    filho.once("close", (codigo) => {
      terminar();
      if (falha !== undefined) rejeitar(falha);
      // Morto por sinal que não veio daqui: na prática, falta de memória.
      else if (codigo === null) rejeitar(new ErroDoLeitor("grande_demais"));
      else resolver({ codigo, saida: Buffer.concat(partes), erros });
    });
  });
}
