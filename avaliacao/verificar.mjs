// Confere o catálogo, os PDFs baixados e se cada trecho das fichas existe na página citada.
// Uso: node avaliacao/verificar.mjs [--provar]
//   --provar  estraga cada campo de propósito e exige que a conferência acuse todos
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PASTA = dirname(fileURLToPath(import.meta.url));
const FALTA = "nao_encontrado";
const erros = [];
const erro = (onde, texto) => {
  erros.push(`${onde}: ${texto}`);
};
const lerJson = (arquivo) => JSON.parse(readFileSync(join(PASTA, arquivo), "utf8"));

const { editais } = lerJson("catalogo.json");
const porId = new Map(editais.map((e) => [e.id, e]));
const paginas = new Map(); // id -> [{ leitura, tabela }] por página

conferirCatalogo();
const baixados = editais.filter(conferirPdf);
const fichas = readdirSync(join(PASTA, "fichas")).filter((f) => f.endsWith(".json")).sort().map((f) => [f, lerJson(`fichas/${f}`)]);
const conta = { conferidos: 0, imagem: 0, ausentes: 0 };
const alvos = [];
for (const [arquivo, ficha] of fichas) conferirFicha(arquivo, ficha);

console.log(`Catálogo: ${editais.length} editais, ${baixados.length} PDFs conferidos (tamanho, hash, páginas e tipo).`);
console.log(`Fichas: ${fichas.length}, das quais ${fichas.filter(([, f]) => f.conferido_pelo_dono === true).length} conferidas pelo dono.`);
console.log(`Trechos achados na página: ${conta.conferidos}. Lidos por imagem, sem conferência automática: ${conta.imagem}. Campos nao_encontrado: ${conta.ausentes}.`);
if (process.argv.includes("--provar")) provar();
for (const e of erros) console.error(`ERRO ${e}`);
console.log(erros.length ? `\n${erros.length} erro(s).` : "\nNenhum erro.");
process.exitCode = erros.length ? 1 : 0;

function conferirCatalogo() {
  if (porId.size !== editais.length) erro("catálogo", "id repetido");
  const chaves = ["id", "titulo", "orgao", "banca", "ano", "url_pdf", "pagina_oficial", "acessado_em", "sha256", "bytes", "paginas", "tipo", "casos", "retifica", "observacao"];
  for (const e of editais) {
    for (const c of chaves) if (!(c in e)) erro(e.id, `falta ${c}`);
    if (!/^[a-z0-9-]+$/.test(e.id)) erro(e.id, "id inválido");
    if (!e.url_pdf?.startsWith("https://")) erro(e.id, "url_pdf sem https");
    if (!/^[0-9a-f]{64}$/.test(e.sha256)) erro(e.id, "sha256 inválido");
    if (!["texto", "imagem", "misto"].includes(e.tipo)) erro(e.id, "tipo inválido");
    if (e.retifica && !porId.has(e.retifica)) erro(e.id, `retifica um id que não existe: ${e.retifica}`);
    if (Boolean(e.retifica) !== e.casos.includes("retificacao")) erro(e.id, "retifica e casos não combinam");
  }
}

function conferirPdf({ id, sha256, bytes, paginas: total, tipo }) {
  const arquivo = join(PASTA, "pdfs", `${id}.pdf`);
  if (!existsSync(arquivo)) return erro(id, "PDF não baixado (rode baixar.mjs)");
  const pdf = readFileSync(arquivo);
  if (pdf.length !== bytes || createHash("sha256").update(pdf).digest("hex") !== sha256) return erro(id, "tamanho ou hash diferente do catálogo");
  const leitura = textos(arquivo, []);
  const tabela = textos(arquivo, ["-layout"]);
  if (leitura.length !== total) return erro(id, `tem ${leitura.length} páginas, e não ${total}`);
  const semTexto = leitura.filter((t) => t.trim().length < 20).length;
  const real = semTexto === 0 ? "texto" : semTexto === total ? "imagem" : "misto";
  if (real !== tipo) return erro(id, `tipo é ${real}, e não ${tipo}`);
  paginas.set(id, leitura.map((t, i) => ({ leitura: normalizar(t), tabela: normalizar(tabela[i]) })));
  return true;
}

function textos(arquivo, opcoes) {
  const r = spawnSync("pdftotext", [...opcoes, "-enc", "UTF-8", arquivo, "-"], { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.error || r.status !== 0) {
    console.error(`pdftotext falhou (o Poppler está instalado?): ${r.error?.message ?? r.stderr}`);
    process.exit(2);
  }
  return r.stdout.split("\f").slice(0, -1);
}

function conferirFicha(arquivo, ficha) {
  const { id, conferido_pelo_dono, leitura, observacoes, ...dados } = ficha;
  const edital = porId.get(id);
  if (!edital || arquivo !== `${id}.json`) return erro(arquivo, "id fora do catálogo ou diferente do nome do arquivo");
  if (typeof conferido_pelo_dono !== "boolean") erro(id, "conferido_pelo_dono precisa ser true ou false");
  if (!Array.isArray(observacoes)) erro(id, "observacoes precisa ser uma lista");
  if (leitura !== (edital.tipo === "imagem" ? "imagem" : "texto")) erro(id, "leitura não combina com o tipo do edital");

  const forma = (objeto, chaves, onde) => {
    if (Object.keys(objeto ?? {}).sort().join() !== [...chaves].sort().join()) erro(`${id} ${onde}`, `esperava só: ${chaves.join(", ")}`);
  };
  forma(dados, ["orgao", "banca", "data_prova", "total_de_cargos_no_edital", "cargos", "cargo_detalhado"], "ficha");
  dados.cargos?.forEach((c, i) => forma(c, ["nome", "escolaridade", "vagas"], `cargos.${i}`));
  forma(dados.cargo_detalhado, ["nome", "disciplinas"], "cargo_detalhado");
  dados.cargo_detalhado?.disciplinas?.forEach((d, i) => forma(d, ["nome", "questoes", "peso", "pontos_minimos", "topicos"], `disciplinas.${i}`));

  visitar(dados, [], (campo, caminho) => {
    const onde = `${id} ${caminho.join(".")}`;
    if (campo === FALTA) return void conta.ausentes++;
    const problema = problemaDoCampo(id, campo, caminho);
    if (problema) return erro(onde, problema);
    if (leitura === "imagem") return void conta.imagem++;
    conta.conferidos++;
    alvos.push({ id, campo, caminho });
  });
}

function visitar(no, caminho, ver) {
  if (Array.isArray(no)) return no.forEach((n, i) => visitar(n, [...caminho, i], ver));
  if (no && typeof no === "object" && !("trecho" in no) && !("valor" in no)) {
    return Object.entries(no).forEach(([k, n]) => visitar(n, [...caminho, k], ver));
  }
  ver(no, caminho);
}

/** Devolve o motivo da recusa, ou null. Em edital escaneado confere só a forma e a página. */
function problemaDoCampo(id, campo, caminho) {
  if (!campo || typeof campo !== "object" || Object.keys(campo).sort().join() !== "pagina,trecho,valor") return `esperava { valor, pagina, trecho } ou "${FALTA}"`;
  const { valor, pagina, trecho } = campo;
  const nome = caminho.at(-1);
  const numerico = ["vagas", "questoes", "peso", "pontos_minimos", "total_de_cargos_no_edital"].includes(nome);
  if (numerico ? typeof valor !== "number" : typeof valor !== "string" || !valor.trim()) return "valor de tipo errado";
  if (nome === "data_prova" && !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return "data fora de AAAA-MM-DD";
  if (typeof trecho !== "string" || !trecho.trim() || trecho.length > 2000) return "trecho vazio ou longo demais";
  const { paginas: total, tipo } = porId.get(id);
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > total) return `página ${pagina} não existe`;
  if (numerico && !numeros(trecho).includes(valor)) return `o número ${valor} não está no trecho`;
  if (nome === "data_prova" && !datas(trecho).includes(valor)) return `a data ${valor} não está no trecho`;
  if (tipo === "imagem") return null;
  const texto = paginas.get(id)?.[pagina - 1];
  if (!texto) return "sem PDF válido para conferir";
  const procurado = normalizar(trecho);
  return contem(texto.leitura, procurado) || contem(texto.tabela, procurado) ? null : `trecho não está na página ${pagina}: "${trecho.slice(0, 80)}"`;
}

function numeros(texto) {
  return (texto.match(/\d+(?:,\d+)?/g) ?? []).map((n) => Number(n.replace(",", ".")));
}

function datas(texto) {
  const meses = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const iso = (d, m, a) => `${a}-${String(m).padStart(2, "0")}-${d.padStart(2, "0")}`;
  const t = normalizar(texto).toLowerCase();
  return [
    ...[...t.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map(([, d, m, a]) => iso(d, m, a)),
    ...[...t.matchAll(/(\d{1,2})o?(?: \([^)]*\))? de (\p{L}+) de (\d{4})/gu)].map(([, d, m, a]) => iso(d, meses.indexOf(m) + 1, a)),
  ];
}

// Conferência própria, com trecho literal: as fichas são escritas por gente, não pela IA. A da IA fica em packages/extracao.
function normalizar(texto) {
  return texto
    .normalize("NFKD")
    .replace(/\p{M}|\u00AD/gu, "")
    .replace(/(?<=\p{L})[-\u2010\u2011]\s*(?=\p{L})/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function contem(pagina, trecho) {
  const solido = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
  if (!solido(trecho.match(/[\p{L}\p{N}]/u)?.[0])) return false;
  for (let i = pagina.indexOf(trecho); i !== -1; i = pagina.indexOf(trecho, i + 1)) {
    if (!(solido(trecho[0]) && solido(pagina[i - 1])) && !(solido(trecho.at(-1)) && solido(pagina[i + trecho.length]))) return true;
  }
  return false;
}

/** Cada mentira precisa ser recusada em todos os campos que passaram. */
function provar() {
  const mentiras = {
    "palavra inventada no trecho": (c) => ({ ...c, trecho: `${c.trecho} palavrainventada` }),
    "letra ou número trocado no trecho": (c) => ({ ...c, trecho: c.trecho.replace(/[\p{L}\d](?=[^\p{L}\d]*$)/u, (l) => (/\d/.test(l) ? (Number(l) + 1) % 10 : l === "x" ? "y" : "x")) }),
    "página que não existe": (c, id) => ({ ...c, pagina: porId.get(id).paginas + 1 }),
    "número ou data que não está no trecho": (c) =>
      typeof c.valor === "number" ? { ...c, valor: 987654 } : /^\d{4}-\d\d-\d\d$/.test(c.valor) ? { ...c, valor: "1999-01-01" } : null,
  };
  if (alvos.length === 0) erro("prova", "nenhum campo para testar");
  console.log("\nProva de que a conferência acusa mentira:");
  for (const [nome, mentir] of Object.entries(mentiras)) {
    const testes = alvos.map((a) => ({ ...a, falso: mentir(a.campo, a.id) })).filter((a) => a.falso);
    const passaram = testes.filter((a) => problemaDoCampo(a.id, a.falso, a.caminho) === null);
    console.log(`  ${nome}: ${testes.length - passaram.length} de ${testes.length} acusados`);
    for (const a of passaram) erro(`${a.id} ${a.caminho.join(".")}`, `a prova "${nome}" não foi acusada`);
  }
}
