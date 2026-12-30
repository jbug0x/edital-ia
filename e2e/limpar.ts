import { rm } from "node:fs/promises";
import { PASTA_DOS_PDFS } from "./ambiente.ts";
import { limparContasDeTeste } from "./contas.ts";

/** Roda uma vez, no fim de tudo: durante os testes, apagaria a conta de outro que ainda está rodando. */
export default async function limpar() {
  await limparContasDeTeste();
  await rm(PASTA_DOS_PDFS, { recursive: true, force: true });
}
