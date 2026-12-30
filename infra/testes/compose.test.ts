import { describe, expect, it } from "vitest";
import { type Compose, ehMigracao, lerCompose, lerTexto, portasAbertas, problemasEmProducao, variaveis } from "./regras.ts";

/** Um Compose correto e pequeno, para estragar de propósito. Independe do arquivo real. */
function exemplo(): Compose {
  const comum = {
    cap_drop: ["ALL"],
    security_opt: ["no-new-privileges:true"],
    mem_limit: "256m",
    cpus: 0.5,
    pids_limit: 100,
  };
  return {
    volumes: { pdfs: { driver_opts: { type: "tmpfs", o: "size=320m,mode=0700,noexec" } } },
    networks: { borda: {}, saida: {}, dados: { internal: true }, leitura: { internal: true } },
    services: {
      cloudflared: { ...comum, environment: { TUNNEL_TOKEN: "x" }, networks: ["borda"] },
      app: { ...comum, volumes: ["pdfs:/pdfs"], environment: { URL_BANCO_APP: "x" }, networks: ["borda", "dados"] },
      worker: { ...comum, volumes: ["pdfs:/pdfs"], environment: ["URL_BANCO_WORKER=x"], networks: ["dados", "leitura", "saida"] },
      leitor: { ...comum, ipc: "none", environment: { PORTA: 4000 }, networks: ["leitura"] },
      postgres: { ...comum, environment: { POSTGRES_PASSWORD: "x" }, networks: { dados: {} } },
      migracao: { ...comum, environment: { URL_BANCO_ADMIN: "x", URL_BANCO_DONO: "x" }, networks: ["dados"], restart: "no" },
    },
  };
}

describe("compose.prod.yaml", () => {
  it("segue docs/seguranca.md", () => {
    expect(problemasEmProducao(lerCompose("compose.prod.yaml"))).toEqual([]);
  });

  it("tem um serviço de migração com as credenciais de administração", () => {
    const { services } = lerCompose("compose.prod.yaml");
    const usadas = Object.entries(services)
      .filter(([nome]) => ehMigracao(nome))
      .flatMap(([, servico]) => Object.keys(variaveis(servico)));
    expect(usadas).toEqual(expect.arrayContaining(["URL_BANCO_ADMIN", "URL_BANCO_DONO"]));
  });
});

it("o envio de PDF nasce desligado em produção, e o volume cabe o teto do app com folga", () => {
  const { services, volumes } = lerCompose("compose.prod.yaml");
  expect(services["app"] && variaveis(services["app"])["ENVIO_DE_PDF"]).toBe("${ENVIO_DE_PDF:-0}");
  const teto = Number(/espaco: (\d+) \* MB/.exec(lerTexto("apps/app/src/servidor/editais/limites.ts"))?.[1]);
  const volume = Number(/size=(\d+)m/.exec(volumes?.["pdfs"]?.driver_opts?.["o"] ?? "")?.[1]);
  expect(teto).toBeGreaterThan(0);
  expect(volume).toBeGreaterThan(teto);
});

describe("a conferência de produção acusa cada estrago", () => {
  it("e aceita o exemplo correto", () => {
    expect(problemasEmProducao(exemplo())).toEqual([]);
  });

  const servico = (compose: Compose, nome: string) => {
    const achado = compose.services[nome];
    if (!achado) throw new Error(`exemplo sem ${nome}`);
    return achado;
  };

  it.each<[string, (c: Compose) => void]>([
    ["app: publica portas", (c) => (servico(c, "app").ports = ["127.0.0.1:3000:3000"])],
    ["worker: privilegiado", (c) => (servico(c, "worker")["privileged"] = true)],
    ["app: network_mode compartilhado", (c) => (servico(c, "app")["network_mode"] = "host")],
    ["worker: acesso ao docker.sock", (c) => (servico(c, "worker")["volumes"] = ["/var/run/docker.sock:/var/run/docker.sock"])],
    [
      "worker: acesso ao docker.sock",
      (c) => (servico(c, "worker")["volumes"] = [{ type: "bind", source: "/var/run/docker.sock", target: "/d.sock" }]),
    ],
    ["app: sem cap_drop ALL", (c) => delete servico(c, "app")["cap_drop"]],
    ["app: cap_add CHOWN", (c) => (servico(c, "app")["cap_add"] = ["CHOWN"])],
    ["postgres: cap_add SYS_ADMIN", (c) => (servico(c, "postgres")["cap_add"] = ["SYS_ADMIN"])],
    ["leitor: sem no-new-privileges", (c) => (servico(c, "leitor")["security_opt"] = ["no-new-privileges:false"])],
    ["cloudflared: sem limite de memória", (c) => delete servico(c, "cloudflared")["mem_limit"]],
    ["cloudflared: sem limite de CPU", (c) => delete servico(c, "cloudflared")["cpus"]],
    ["migracao: sem limite de processos", (c) => delete servico(c, "migracao")["pids_limit"]],
    ["app: roda como root", (c) => (servico(c, "app")["user"] = "0:0")],
    ["app: usa env_file, que entrega variáveis que o serviço não precisa", (c) => (servico(c, "app")["env_file"] = ".env")],
    ["app: recebe URL_BANCO_DONO", (c) => (servico(c, "app").environment = ["URL_BANCO_DONO"])],
    ["worker: recebe URL_BANCO_ADMIN", (c) => (servico(c, "worker").environment = { URL: "${URL_BANCO_ADMIN}" })],
    ["leitor: recebe variável de banco", (c) => (servico(c, "leitor").environment = { X: "postgresql://a:b@postgres/c" })],
    ["leitor: recebe segredo", (c) => (servico(c, "leitor").environment = { ANTHROPIC_API_KEY: "x" })],
    ["cloudflared: recebe variável de banco", (c) => (servico(c, "cloudflared").environment = { PGPASSWORD: "x" })],
    ["leitor: usa o init do Docker em vez do tini da imagem", (c) => (servico(c, "leitor")["init"] = true)],
    ["leitor: tem memória compartilhada", (c) => delete servico(c, "leitor")["ipc"]],
    ["leitor: rede saida tem internet", (c) => (servico(c, "leitor").networks = ["leitura", "saida"])],
    ["leitor: rede default tem internet", (c) => delete servico(c, "leitor").networks],
    ["leitor: rede leitura tem internet", (c) => (c.networks = { ...c.networks, leitura: null })],
    ["leitor divide rede com postgres", (c) => (servico(c, "leitor").networks = ["leitura", "dados"])],
    ["postgres: rede saida tem internet", (c) => (servico(c, "postgres").networks = ["dados", "saida"])],
    ["postgres divide rede com cloudflared", (c) => (servico(c, "cloudflared").networks = ["borda", "dados"])],
    ["migracao: migração não pode ficar reiniciando", (c) => (servico(c, "migracao")["restart"] = "always")],
    ["leitor: recebe o volume dos PDFs", (c) => (servico(c, "leitor")["volumes"] = ["pdfs:/pdfs:ro"])],
    ["postgres: recebe o volume dos PDFs", (c) => (servico(c, "postgres")["volumes"] = [{ type: "volume", source: "pdfs", target: "/x" }])],
    ["worker: sem o volume dos PDFs", (c) => delete servico(c, "worker")["volumes"]],
    ["pdfs: volume sem tamanho limitado", (c) => (c.volumes = { pdfs: null })],
    ["pdfs: volume aberto demais", (c) => (c.volumes = { pdfs: { driver_opts: { type: "tmpfs", o: "size=320m,mode=0777,noexec" } } })],
    ["falta o serviço leitor", (c) => delete c.services["leitor"]],
  ])("%s", (problema, estragar) => {
    const compose = exemplo();
    estragar(compose);
    expect(problemasEmProducao(compose)).toContain(problema);
  });
});

describe("compose.yaml", () => {
  it("publica portas só para o próprio PC", () => {
    const compose = lerCompose("compose.yaml");
    expect(Object.values(compose.services).some((s) => (s.ports?.length ?? 0) > 0)).toBe(true);
    expect(portasAbertas(compose)).toEqual([]);
  });

  it.each([["5432:5432"], ["0.0.0.0:5432:5432"], [5432], ["[::]:5432:5432"], [{ target: 5432, published: "5432" }]])(
    "a conferência acusa a porta %j",
    (porta) => {
      expect(portasAbertas({ services: { postgres: { ports: [porta] } } })).toHaveLength(1);
    },
  );
});

/** Trecho da imagem de um serviço, do seu FROM até o próximo. */
const etapa = (nome: string) => new RegExp(`^FROM \\S+ AS ${nome}$[\\s\\S]*?(?=^FROM )`, "m").exec(lerTexto("infra/docker/Dockerfile"))?.[0] ?? "";

describe("imagem do leitor", () => {
  it("fecha a memória do Node e do tini, e liga a limpeza entre um PDF e outro", () => {
    expect(etapa("leitor-programas")).toMatch(/chmod 0711 \/usr\/local\/bin\/node .*tini/);
    expect(etapa("leitor")).toContain("LEITOR_ISOLADO=1");
    expect(etapa("leitor")).toContain('ENTRYPOINT ["/usr/bin/tini", "--"]');
  });

  it("não abre o depurador por sinal e não roda o tsx, que tem processo e cache próprios", () => {
    const comando = /^CMD .+$/m.exec(etapa("leitor"))?.[0];
    expect(comando).toContain("--disable-sigusr1");
    expect(comando).not.toContain("tsx");
  });
});
