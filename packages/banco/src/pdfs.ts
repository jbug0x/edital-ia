import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { Banco } from "./banco.ts";

/*
 * A pasta que app e worker dividem. O app grava, o worker lê, e os dois apagam. O nome do arquivo é o id do edital, que é nosso: o nome
 * original nunca é guardado.
 */

const HORA = 3_600_000;
/** Bem mais que o prazo de um envio. Arquivo mais novo pode ser de um envio que ainda não chegou ao banco. */
const NOVO_DEMAIS = 10 * 60_000;
/** Com a limpeza de hora em hora, nenhum PDF passa de 24 horas. */
const VELHO_DEMAIS = 23 * HORA;

const NOME = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(pdf|parte)$/;

/** O PDF inteiro, à espera da leitura. */
export const caminhoDoPdf = (pasta: string, edital: string) => path.join(/* turbopackIgnore: true */ pasta, `${edital}.pdf`);
/** O PDF que ainda está chegando. */
export const caminhoDaParte = (pasta: string, edital: string) => path.join(/* turbopackIgnore: true */ pasta, `${edital}.parte`);

/**
 * Apaga se ainda existir. O que não sair agora, como no Windows com o arquivo aberto, sai na limpeza, por isso nunca lança. O código do erro
 * vai para o log sem o caminho.
 */
export async function apagarArquivo(caminho: string): Promise<void> {
  await rm(/* turbopackIgnore: true */ caminho, { force: true }).catch((erro: NodeJS.ErrnoException) => {
    console.error(`Um PDF não pôde ser apagado agora (${erro.code ?? erro.name})`);
  });
}

type Arquivo = { edital: string; inteiro: boolean; caminho: string; bytes: number; idadeMs: number };

/** Só os arquivos com nome nosso: se a pasta configurada estiver errada, nada de fora é tocado. */
export async function listarPdfs(pasta: string): Promise<Arquivo[]> {
  const achados: Arquivo[] = [];
  for (const nome of await readdir(/* turbopackIgnore: true */ pasta)) {
    const [, edital, tipo] = NOME.exec(nome) ?? [];
    if (!edital) continue;
    const caminho = path.join(/* turbopackIgnore: true */ pasta, nome);
    // Pode ter sido apagado entre uma linha e outra.
    const dados = await stat(/* turbopackIgnore: true */ caminho).catch(() => undefined);
    if (dados?.isFile()) achados.push({ edital, inteiro: tipo === "pdf", caminho, bytes: dados.size, idadeMs: Date.now() - dados.mtimeMs });
  }
  return achados;
}

/** Apaga envio que parou no meio e PDF velho demais. Não usa o banco: o app também roda, e assim o prazo vale com o worker parado. */
export async function limparPelaIdade(pasta: string): Promise<void> {
  for (const { inteiro, caminho, idadeMs } of await listarPdfs(pasta)) {
    if (idadeMs > (inteiro ? VELHO_DEMAIS : NOVO_DEMAIS)) await apagarArquivo(caminho);
  }
}

/** Dos editais pedidos, os que ainda serão lidos, de qualquer conta. Só o worker pode chamar. A função do banco também faz a limpeza dela. */
async function aindaEsperados(db: Banco, ids: string[]): Promise<Set<string>> {
  const { rows } = await db.$client.query<{ id: string }>("select id from edital.limpar_leituras($1::uuid[]) id", [ids]);
  return new Set(rows.map((r) => r.id));
}

/** Apaga o PDF, a menos que alguma conta ainda espere a leitura dele. Só o worker pode chamar. */
export async function apagarSeNinguemEspera(db: Banco, pasta: string, edital: string): Promise<void> {
  if (!(await aindaEsperados(db, [edital])).has(edital)) await apagarArquivo(caminhoDoPdf(pasta, edital));
}

/**
 * Só o worker pode chamar. Vence as leituras paradas, apaga os editais que ninguém concluiu em 7 dias e, na pasta, os PDFs que nenhuma
 * leitura espera. Sem pasta, faz só a parte do banco.
 */
export async function limparLeituras(db: Banco, pasta: string | undefined): Promise<void> {
  const arquivos = pasta === undefined ? [] : (await listarPdfs(pasta)).filter((a) => a.idadeMs > NOVO_DEMAIS);
  const esperados = await aindaEsperados(db, arquivos.map((a) => a.edital));
  for (const { edital, inteiro, caminho } of arquivos) if (!inteiro || !esperados.has(edital)) await apagarArquivo(caminho);
}
