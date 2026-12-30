/* Sobe o leitor e o worker de verdade. Só para o projeto "pdf": eles atendem um PDF por vez e dividem a fila e a pasta. */
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";
import { desenharTexto } from "../apps/leitor/testes/pdf.ts";
import { PASTA_DOS_PDFS, PORTAS_DA_LEITURA } from "./ambiente.ts";

/** Endereço de um leitor já no ar, para quem não tem os programas no PC. Sem ele, os testes sobem o próprio. */
const leitorPronto = process.env["URL_LEITOR_E2E"];
const temProgramas = ["pdftotext", "tesseract"].every((nome) => !spawnSync(nome, ["-v"]).error);
/** No CI, faltar programa é defeito, e não motivo para pular. */
export const semLeitor = !leitorPronto && !temProgramas && !process.env["CI"];
export const SEM_LEITOR = "sem poppler e tesseract neste computador, e sem URL_LEITOR_E2E";
const [portaDoLeitor, portaDoWorker] = PORTAS_DA_LEITURA;
const urlLeitor = leitorPronto ?? `http://127.0.0.1:${portaDoLeitor}`;

export const FRASE = "A prova objetiva vale sessenta pontos";
/** Só imagem: o leitor precisa do OCR. */
export const digitalizada = { imagem: desenharTexto(["PROVA MATERIA", "EXAME PONTO"]), altura: 260 };

let processos: ChildProcess[] = [];
let saida = "";
export const saidaDaLeitura = () => saida;

function subir(servico: string, argumentos: string[], env: Record<string, string>) {
  const processo = spawn(process.execPath, argumentos, { cwd: fileURLToPath(new URL(`../apps/${servico}`, import.meta.url)), env: { ...process.env, ...env } });
  for (const cano of [processo.stdout, processo.stderr]) cano.on("data", (d: Buffer) => (saida += d.toString()));
  processos.push(processo);
}
async function noAr(url: string) {
  const responde = expect.poll(() => fetch(url).then((r) => r.ok, () => false), { timeout: 20_000 }).toBe(true);
  await responde.catch(() => {
    throw new Error(`${url} não respondeu:\n${saida}`);
  });
}

/** Antes disto, o PDF enviado fica na fila. */
export async function subirLeitura() {
  if (processos.length) return;
  if (!leitorPronto) subir("leitor", ["src/index.ts"], { PORTA: String(portaDoLeitor) });
  await noAr(`${urlLeitor}/saude`);
  subir("worker", ["--import", "tsx", "src/index.ts"], { URL_LEITOR: urlLeitor, PASTA_DOS_PDFS, PORTA_SAUDE: String(portaDoWorker) });
  await noAr(`http://127.0.0.1:${portaDoWorker}/saude`);
}
export async function descerLeitura() {
  await Promise.all(processos.map((p) => new Promise((ok) => (p.exitCode === null ? p.once("exit", ok) && p.kill("SIGTERM") : ok(null)))));
  processos = [];
}
