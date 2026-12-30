import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export const RAIZ = fileURLToPath(new URL("../..", import.meta.url));

export interface Servico {
  [chave: string]: unknown;
  ports?: unknown[];
  environment?: Record<string, unknown> | string[];
  networks?: Record<string, unknown> | string[];
}

export interface Compose {
  services: Record<string, Servico>;
  networks?: Record<string, { internal?: boolean; external?: boolean } | null>;
  volumes?: Record<string, { driver_opts?: Record<string, string> } | null>;
}

export function lerTexto(caminho: string): string {
  return readFileSync(`${RAIZ}/${caminho}`, "utf8");
}

export function lerCompose(caminho: string): Compose {
  // merge: aceita as âncoras `<<: *padrao`, como o Docker Compose.
  return parse(lerTexto(caminho), { merge: true }) as Compose;
}

export function variaveis(servico: Servico): Record<string, string> {
  const { environment = {} } = servico;
  if (Array.isArray(environment)) {
    return Object.fromEntries(
      environment.map((item) => {
        const corte = item.indexOf("=");
        return corte === -1 ? [item, ""] : [item.slice(0, corte), item.slice(corte + 1)];
      }),
    );
  }
  return Object.fromEntries(Object.entries(environment).map(([nome, valor]) => [nome, String(valor ?? "")]));
}

export function redesDe(servico: Servico): string[] {
  if (servico["network_mode"] === "none") return [];
  // Sem `networks`, o Compose põe o serviço na rede `default`, que tem internet.
  if (servico.networks === undefined) return ["default"];
  return Array.isArray(servico.networks) ? servico.networks : Object.keys(servico.networks);
}

const ehInterna = (compose: Compose, rede: string) => compose.networks?.[rede]?.internal === true;
const lista = (valor: unknown): string[] => (Array.isArray(valor) ? valor.map((v) => (typeof v === "string" ? v : JSON.stringify(v))) : []);
const objeto = (valor: unknown): Record<string, unknown> => (typeof valor === "object" && valor !== null ? (valor as Record<string, unknown>) : {});

/** Serviços que rodam uma vez, na instalação, e podem usar as credenciais de administração. */
export const ehMigracao = (nome: string) => /migra|prepara/.test(nome);

/** Capacidades que a imagem oficial do Postgres usa para trocar de root para postgres. */
const CAPACIDADES_ACEITAS = new Set(["CHOWN", "DAC_OVERRIDE", "DAC_READ_SEARCH", "FOWNER", "SETGID", "SETUID"]);

/** Lista os problemas do Compose de produção. Vazia quer dizer que está de acordo com docs/seguranca.md. */
export function problemasEmProducao(compose: Compose): string[] {
  const problemas: string[] = [];
  const servicos = Object.entries(compose.services);

  for (const nome of ["cloudflared", "app", "worker", "leitor", "postgres"]) {
    if (!compose.services[nome]) problemas.push(`falta o serviço ${nome}`);
  }

  for (const [nome, servico] of servicos) {
    const acusar = (texto: string) => problemas.push(`${nome}: ${texto}`);
    const limites = objeto(objeto(objeto(servico["deploy"])["resources"])["limits"]);
    const volumes = [...lista(servico["volumes"]), ...lista(servico["secrets"]), ...lista(servico["configs"])];

    if (servico.ports !== undefined) acusar("publica portas");
    if (servico["privileged"]) acusar("privilegiado");
    for (const chave of ["network_mode", "pid", "ipc", "uts", "userns_mode", "cgroup"]) {
      if (/host|container:|service:/.test(String(servico[chave] ?? ""))) acusar(`${chave} compartilhado`);
    }
    if (volumes.some((v) => v.includes("docker.sock"))) acusar("acesso ao docker.sock");
    if (servico["devices"] !== undefined) acusar("acesso a dispositivos");
    if (servico["extends"] !== undefined) acusar("usa extends, que esconde a configuração desta conferência");
    if (servico["env_file"] !== undefined) acusar("usa env_file, que entrega variáveis que o serviço não precisa");

    if (!lista(servico["cap_drop"]).includes("ALL")) acusar("sem cap_drop ALL");
    for (const capacidade of lista(servico["cap_add"])) {
      if (nome !== "postgres" || !CAPACIDADES_ACEITAS.has(capacidade)) acusar(`cap_add ${capacidade}`);
    }
    const seguranca = lista(servico["security_opt"]);
    if (!seguranca.some((s) => /^no-new-privileges([:=]true)?$/.test(s))) acusar("sem no-new-privileges");
    if (seguranca.some((s) => s.includes("unconfined"))) acusar("sem confinamento");

    if (!servico["mem_limit"] && !limites["memory"]) acusar("sem limite de memória");
    if (!servico["cpus"] && !limites["cpus"]) acusar("sem limite de CPU");
    if (!servico["pids_limit"] && !limites["pids"]) acusar("sem limite de processos");
    if (/^(0|root)(:|$)/.test(String(servico["user"] ?? ""))) acusar("roda como root");

    const vars = variaveis(servico);
    const conteudo = Object.entries(vars).map(([chave, valor]) => `${chave}=${valor}`);
    const usa = (variavel: string) => conteudo.some((linha) => linha.includes(variavel));

    if (!ehMigracao(nome)) {
      if (usa("URL_BANCO_ADMIN")) acusar("recebe URL_BANCO_ADMIN");
      if (usa("URL_BANCO_DONO")) acusar("recebe URL_BANCO_DONO");
      if (nome !== "app" && usa("URL_BANCO_APP")) acusar("recebe URL_BANCO_APP");
      if (nome !== "worker" && usa("URL_BANCO_WORKER")) acusar("recebe URL_BANCO_WORKER");
      if (nome !== "postgres" && usa("POSTGRES_")) acusar("recebe variável do Postgres");
      if (nome !== "cloudflared" && usa("TUNNEL_TOKEN")) acusar("recebe o token do túnel");
    } else if (servico["restart"] !== undefined && servico["restart"] !== "no" && servico["restart"] !== false) {
      acusar("migração não pode ficar reiniciando");
    }

    if (nome === "leitor" || nome === "cloudflared") {
      const proibidas = conteudo.filter((linha) => /banco|postgres|database|\bPG[A-Z]+=/i.test(linha));
      if (proibidas.length > 0) acusar("recebe variável de banco");
    }
    if (nome === "leitor") {
      if (conteudo.some((linha) => /senha|secret|segredo|token|chave|api_?key|password/i.test(linha))) acusar("recebe segredo");
      if (volumes.length > 0) acusar("tem volume, segredo ou config montado");
      // O processo 1 do Docker tem a memória aberta aos outros. O tini da imagem não tem.
      if (servico["init"]) acusar("usa o init do Docker em vez do tini da imagem");
      if (servico["ipc"] !== "none") acusar("tem memória compartilhada");
    }

    if (nome === "leitor" || nome === "postgres") {
      for (const rede of redesDe(servico)) if (!ehInterna(compose, rede)) acusar(`rede ${rede} tem internet`);
      if (nome === "leitor" && redesDe(servico).length === 0) acusar("sem rede para falar com o worker");
    }
  }

  // Os PDFs são de quem os envia: só o app, que recebe, e o worker, que entrega ao leitor, chegam neles.
  const opcoes = compose.volumes?.["pdfs"]?.driver_opts ?? {};
  if (opcoes["type"] !== "tmpfs" || !/(^|,)size=\d+m(,|$)/.test(opcoes["o"] ?? "")) problemas.push("pdfs: volume sem tamanho limitado");
  if (!/(^|,)mode=0700(,|$)/.test(opcoes["o"] ?? "") || !/noexec/.test(opcoes["o"] ?? "")) problemas.push("pdfs: volume aberto demais");
  for (const [nome, servico] of servicos) {
    const tem = lista(servico["volumes"]).some((v) => /^pdfs:|"source":"pdfs"/.test(v));
    if (tem && nome !== "app" && nome !== "worker") problemas.push(`${nome}: recebe o volume dos PDFs`);
    if (!tem && (nome === "app" || nome === "worker")) problemas.push(`${nome}: sem o volume dos PDFs`);
  }

  // Quem divide rede com quem. O resto do isolamento depende disto.
  const vizinhos = (alvo: string) => {
    const servico = compose.services[alvo];
    if (!servico) return [];
    const redes = new Set(redesDe(servico));
    return servicos.filter(([nome, outro]) => nome !== alvo && redesDe(outro).some((r) => redes.has(r))).map(([nome]) => nome);
  };
  for (const nome of vizinhos("leitor")) if (nome !== "worker") problemas.push(`leitor divide rede com ${nome}`);
  if (!vizinhos("leitor").includes("worker")) problemas.push("leitor não divide rede com worker");
  for (const nome of vizinhos("postgres")) {
    if (nome !== "app" && nome !== "worker" && !ehMigracao(nome)) problemas.push(`postgres divide rede com ${nome}`);
  }
  for (const nome of ["app", "worker"]) {
    if (!vizinhos("postgres").includes(nome)) problemas.push(`postgres não divide rede com ${nome}`);
  }
  for (const nome of vizinhos("cloudflared")) if (nome !== "app") problemas.push(`cloudflared divide rede com ${nome}`);

  return problemas;
}

/** Portas do Compose local que ficariam abertas para a rede, e não só para o próprio PC. */
export function portasAbertas(compose: Compose): string[] {
  return Object.entries(compose.services).flatMap(([nome, { ports = [], ...servico }]) => [
    ...(servico["network_mode"] === "host" ? [`${nome}: network_mode host`] : []),
    ...ports
      .filter((porta) =>
        typeof porta === "object" && porta !== null
          ? objeto(porta)["host_ip"] !== "127.0.0.1"
          : !String(porta).startsWith("127.0.0.1:"),
      )
      .map((porta) => `${nome}: ${JSON.stringify(porta)}`),
  ]);
}

const FORMATOS_DE_SEGREDO: [string, RegExp][] = [
  ["chave da Anthropic", /sk-ant-[\w-]{8,}/],
  ["chave do Asaas", /\$aact_\w+/],
  ["token do GitHub", /\b(gh[pousr]_\w{20,}|github_pat_\w{20,})/],
  ["chave da AWS", /\bAKIA[0-9A-Z]{16}\b/],
  ["JWT ou token do Cloudflare Tunnel", /\beyJ[\w-]{16,}/],
  ["chave privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

function entropia(texto: string): number {
  const contagem = new Map<string, number>();
  for (const letra of texto) contagem.set(letra, (contagem.get(letra) ?? 0) + 1);
  return -[...contagem.values()].reduce((soma, n) => soma + (n / texto.length) * Math.log2(n / texto.length), 0);
}

/** Trechos com cara de segredo real: formato conhecido ou sequência longa e aleatória. */
export function segredosEm(texto: string): string[] {
  const achados = FORMATOS_DE_SEGREDO.filter(([, formato]) => formato.test(texto)).map(([nome]) => nome);
  texto.split("\n").forEach((linha, indice) => {
    if (linha.trimStart().startsWith("#")) return;
    for (const pedaco of linha.split(/[=:@/?&\s"']+/)) {
      const misturado = /[a-z]/i.test(pedaco) && /\d/.test(pedaco);
      if (pedaco.length >= 16 && misturado && entropia(pedaco) > 3.5) achados.push(`valor aleatório na linha ${indice + 1}`);
    }
  });
  return achados;
}
