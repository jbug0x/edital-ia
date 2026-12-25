// Baixa os PDFs do catálogo para avaliacao/pdfs/ e confere tamanho e hash.
// Uso: node avaliacao/baixar.mjs [--so=id1,id2] [--de-novo]
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PASTA = dirname(fileURLToPath(import.meta.url));
const PDFS = join(PASTA, "pdfs");
const ESPERA_MS = 3000; // entre pedidos ao mesmo site
const TEMPO_MS = 180_000;
const MAXIMO = 60 * 1024 * 1024;
const AGENTE = "Mozilla/5.0 (compatible; base-de-avaliacao)";

const opcoes = process.argv.slice(2);
const deNovo = opcoes.includes("--de-novo");
const so = opcoes.find((o) => o.startsWith("--so="))?.slice(5).split(",");
const desconhecida = opcoes.find((o) => o !== "--de-novo" && !o.startsWith("--so="));
if (desconhecida) sair(`Opção desconhecida: ${desconhecida}`);

const { editais } = JSON.parse(await readFile(join(PASTA, "catalogo.json"), "utf8"));
const idErrado = so?.find((id) => !editais.some((e) => e.id === id));
if (idErrado) sair(`Id fora do catálogo: ${idErrado}`);

await mkdir(PDFS, { recursive: true });
const ultimo = new Map();
const total = {};
for (const edital of editais.filter((e) => !so || so.includes(e.id))) {
  const [situacao, detalhe] = await baixar(edital);
  total[situacao] = (total[situacao] ?? 0) + 1;
  console.log(`${situacao.padEnd(9)} ${edital.id}${detalhe ? `  (${detalhe})` : ""}`);
}
console.log("\nResumo:", Object.entries(total).map(([s, n]) => `${s}=${n}`).join(" ") || "nada a fazer");
process.exitCode = Object.keys(total).every((s) => s === "ok" || s === "ja_tinha") ? 0 : 1;

async function baixar({ id, url_pdf, sha256, bytes }) {
  if (!/^[a-z0-9-]+$/.test(id)) return ["falhou", "id inválido"];
  const destino = join(PDFS, `${id}.pdf`);
  const outro = join(PDFS, `${id}.mudou.pdf`);
  if (!deNovo) {
    const atual = await readFile(destino).catch(() => null);
    if (atual && hash(atual) === sha256) return ["ja_tinha"];
  }
  // O que está gravado não confere ou será trocado: some antes, para não ser usado por engano.
  await rm(destino, { force: true });
  await rm(outro, { force: true });

  const url = new URL(url_pdf);
  if (url.protocol !== "https:") return ["falhou", "só https"];
  const falta = (ultimo.get(url.host) ?? 0) + ESPERA_MS - Date.now();
  if (falta > 0) await new Promise((r) => setTimeout(r, falta));

  try {
    const resposta = await fetch(url, {
      headers: { "user-agent": AGENTE, accept: "application/pdf" },
      signal: AbortSignal.timeout(TEMPO_MS),
    });
    if (!resposta.ok) {
      await resposta.body?.cancel();
      if ([404, 410].includes(resposta.status)) return ["sumiu", `HTTP ${resposta.status}`];
      if ([401, 403, 429].includes(resposta.status)) return ["recusado", `HTTP ${resposta.status}`];
      return ["falhou", `HTTP ${resposta.status}`];
    }
    const partes = [];
    let tamanho = 0;
    for await (const parte of resposta.body) {
      tamanho += parte.length;
      if (tamanho > MAXIMO) return ["falhou", "maior que o limite"];
      partes.push(parte);
    }
    const pdf = Buffer.concat(partes);
    if (!pdf.subarray(0, 1024).includes("%PDF-")) return ["mudou", "a resposta não é mais um PDF"];
    const novo = hash(pdf);
    if (novo !== sha256 || pdf.length !== bytes) {
      await writeFile(outro, pdf);
      return ["mudou", `${bytes} -> ${pdf.length} bytes, sha256 ${novo}; salvo como ${id}.mudou.pdf`];
    }
    await writeFile(`${destino}.parte`, pdf);
    await rename(`${destino}.parte`, destino);
    return ["ok", `${pdf.length} bytes`];
  } catch (erro) {
    return ["falhou", erro.cause?.code ?? erro.name];
  } finally {
    ultimo.set(url.host, Date.now());
  }
}

function hash(dados) {
  return createHash("sha256").update(dados).digest("hex");
}

function sair(mensagem) {
  console.error(mensagem);
  process.exit(2);
}
