// Uso: node .claude/scripts/uso.mjs <registro-da-sessao.jsonl>
// Só imprime números, nomes de ferramenta e a descrição curta do agente. Nunca o conteúdo da conversa.
import { createReadStream, existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createInterface } from "node:readline";

const caminho = process.argv[2];
if (!caminho || !existsSync(caminho)) {
  console.error("Informe o caminho do registro da sessão (.jsonl).");
  process.exit(1);
}

async function medir(arquivo) {
  const mensagens = new Map(); // a mesma mensagem ocupa várias linhas: uma entrada por message.id
  const nomes = new Map(); // tool_use_id -> ferramenta
  const vistos = new Set();
  const ferramentas = new Map();
  let ilegiveis = 0;

  for await (const linha of createInterface({ input: createReadStream(arquivo), crlfDelay: Infinity })) {
    if (!linha.trim()) continue;
    let registro;
    try {
      registro = JSON.parse(linha);
    } catch {
      ilegiveis++; // última linha pela metade, se o agente ainda roda
      continue;
    }
    const mensagem = registro.message;
    if (!mensagem) continue;
    if (mensagem.usage && mensagem.id) mensagens.set(mensagem.id, mensagem.usage);
    if (!Array.isArray(mensagem.content)) continue;
    for (const bloco of mensagem.content) {
      if (bloco.type === "tool_use") nomes.set(bloco.id, bloco.name);
      if (bloco.type !== "tool_result" || vistos.has(bloco.tool_use_id)) continue;
      vistos.add(bloco.tool_use_id);
      const nome = nomes.get(bloco.tool_use_id) ?? "?";
      const soma = ferramentas.get(nome) ?? { usos: 0, letras: 0, imagens: 0 };
      soma.usos++;
      const partes = Array.isArray(bloco.content) ? bloco.content : [{ type: "text", text: bloco.content ?? "" }];
      for (const parte of partes) {
        if (parte.type === "text") soma.letras += parte.text.length;
        else if (parte.type === "image") soma.imagens++;
      }
      ferramentas.set(nome, soma);
    }
  }

  const total = { chamadas: mensagens.size, entrada: 0, escrita: 0, leitura: 0, saida: 0, maior: 0, ilegiveis, ferramentas };
  for (const uso of mensagens.values()) {
    const entrada = uso.input_tokens ?? 0;
    const escrita = uso.cache_creation_input_tokens ?? 0;
    const leitura = uso.cache_read_input_tokens ?? 0;
    total.entrada += entrada;
    total.escrita += escrita;
    total.leitura += leitura;
    total.saida += uso.output_tokens ?? 0;
    total.maior = Math.max(total.maior, entrada + escrita + leitura);
  }
  return total;
}

const n = (valor) => valor.toLocaleString("pt-BR");
const lista = [{ nome: "líder", arquivo: caminho }];
const pasta = join(caminho.replace(/\.jsonl$/, ""), "subagents");
if (existsSync(pasta)) {
  for (const arquivo of readdirSync(pasta).filter((a) => a.endsWith(".jsonl")).sort()) {
    const id = basename(arquivo, ".jsonl").replace(/^agent-/, "");
    const meta = join(pasta, arquivo.replace(/\.jsonl$/, ".meta.json"));
    let descricao = "não identificado";
    let situacao = "";
    if (existsSync(meta)) {
      const dados = JSON.parse(readFileSync(meta, "utf8"));
      descricao = dados.description ?? descricao;
      if (!dados.finished) situacao = " (parcial)";
    }
    lista.push({ nome: `${id.slice(0, 7)} ${descricao}${situacao}`, arquivo: join(pasta, arquivo) });
  }
}

const linhas = [];
for (const item of lista) linhas.push({ nome: item.nome, ...(await medir(item.arquivo)) });

console.log("| Agente | Chamadas | Entrada | Escrita de cache | Leitura de cache | Saída | Maior contexto |");
console.log("|---|--:|--:|--:|--:|--:|--:|");
const soma = { nome: "Total", chamadas: 0, entrada: 0, escrita: 0, leitura: 0, saida: 0, maior: 0 };
for (const linha of linhas) {
  for (const campo of ["chamadas", "entrada", "escrita", "leitura", "saida"]) soma[campo] += linha[campo];
  soma.maior = Math.max(soma.maior, linha.maior);
}
for (const l of [...linhas, soma]) {
  console.log(`| ${l.nome} | ${[l.chamadas, l.entrada, l.escrita, l.leitura, l.saida, l.maior].map(n).join(" | ")} |`);
}

console.log("\nFerramentas com maior volume devolvido (caracteres de texto; imagens contadas à parte):\n");
for (const linha of linhas) {
  const maiores = [...linha.ferramentas]
    .sort(([, a], [, b]) => b.letras - a.letras || b.imagens - a.imagens)
    .slice(0, 4)
    .map(([nome, f]) => `${nome} ${n(f.letras)} em ${n(f.usos)} usos${f.imagens ? ` + ${n(f.imagens)} imagens` : ""}`);
  console.log(`- ${linha.nome}: ${maiores.join("; ") || "nenhuma"}`);
  if (linha.ilegiveis) console.log(`  (${linha.ilegiveis} linhas ilegíveis ignoradas)`);
}
