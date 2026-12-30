import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { apagarArquivo, caminhoDaParte, caminhoDoPdf, limparPelaIdade, listarPdfs } from "./pdfs.ts";

let pasta: string;
beforeEach(async () => void (pasta = await mkdtemp(path.join(tmpdir(), "pdfs-"))));
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(pasta, { recursive: true, force: true });
});

const HORA = 3_600;
async function criar(caminho: string, idadeS: number) {
  await writeFile(caminho, "x");
  const quando = Date.now() / 1000 - idadeS;
  await utimes(caminho, quando, quando);
}

it("apaga envio parado há mais de 10 min e PDF com mais de 23 h, e não toca no que não é nosso", async () => {
  const [a, b, c, d] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  await criar(caminhoDaParte(pasta, a), 9 * 60);
  await criar(caminhoDaParte(pasta, b), 11 * 60);
  await criar(caminhoDoPdf(pasta, c), 22 * HORA);
  await criar(caminhoDoPdf(pasta, d), 23.1 * HORA);
  await criar(path.join(pasta, "contrato.pdf"), 90 * HORA);
  await mkdir(path.join(pasta, `${randomUUID()}.pdf`));
  await limparPelaIdade(pasta);
  const sobrou = await readdir(pasta);
  expect(sobrou).toEqual(expect.arrayContaining([`${a}.parte`, `${c}.pdf`, "contrato.pdf"]));
  expect(sobrou).toHaveLength(4);
  expect((await listarPdfs(pasta)).map((x) => [x.edital, x.inteiro]).sort()).toEqual([[a, false], [c, true]].sort());
});

it("apagar não lança, e o aviso não traz o caminho", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await apagarArquivo(caminhoDoPdf(pasta, randomUUID()));
  expect(log).not.toHaveBeenCalled();
  // Uma pasta no lugar do arquivo não sai com rm comum.
  const id = randomUUID();
  await mkdir(caminhoDoPdf(pasta, id));
  await apagarArquivo(caminhoDoPdf(pasta, id));
  expect(log).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(log.mock.calls)).not.toContain(id);
});
