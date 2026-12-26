import "server-only";
import { isIP } from "node:net";
import { z } from "zod";
import { ErroDaConta } from "./erros";

/** Só http://localhost dispensa https, túnel e envio de verdade. Um site publicado nunca tem esse endereço. */
export type ConfiguracaoDeConta = { origem: string; local: boolean; confiarNoCloudflare: boolean; emailEmArquivo: boolean };

const formato = z
  .object({
    URL_DO_SITE: z.url({ protocol: /^https?$/, error: "deve ser o endereço do site, como https://exemplo.com.br" }),
    CONFIAR_CF_CONNECTING_IP: z.enum(["", "0", "1"], { error: "deve ser 1 ou ficar vazia" }).optional(),
    ENVIO_DE_EMAIL: z.enum(["", "arquivo"], { error: 'só aceita "arquivo"' }).optional(),
  })
  .transform((v, contexto): ConfiguracaoDeConta => {
    const url = new URL(v.URL_DO_SITE);
    const local = url.protocol === "http:" && url.hostname === "localhost";
    const erro = (variavel: string, message: string) => contexto.addIssue({ code: "custom", path: [variavel], message });
    if (url.protocol !== "https:" && !local) erro("URL_DO_SITE", "exige https fora de http://localhost");
    if (url.href !== `${url.origin}/`) erro("URL_DO_SITE", "não aceita caminho, usuário nem parâmetros");
    const confiarNoCloudflare = v.CONFIAR_CF_CONNECTING_IP === "1";
    // Sem o IP, todas as pessoas dividiriam o mesmo limite, e uma bloquearia as outras.
    if (!local && !confiarNoCloudflare) erro("CONFIAR_CF_CONNECTING_IP", "é obrigatória fora de http://localhost");
    const emailEmArquivo = v.ENVIO_DE_EMAIL === "arquivo";
    if (!local && emailEmArquivo) erro("ENVIO_DE_EMAIL", '"arquivo" só vale em http://localhost');
    return { origem: url.origin, local, confiarNoCloudflare, emailEmArquivo };
  });

/** Lista os nomes das variáveis com problema, sem mostrar valores. */
export function examinarConfiguracao(origem: Record<string, string | undefined> = process.env) {
  const lida = formato.safeParse(origem);
  return lida.success
    ? { configuracao: lida.data, problemas: [] }
    : { configuracao: undefined, problemas: lida.error.issues.map((p) => `${p.path.join(".")}: ${p.message}`) };
}

/** Sem configuração válida, nenhuma rota de conta funciona. */
export function lerConfiguracao(): ConfiguracaoDeConta {
  const { configuracao } = examinarConfiguracao();
  if (!configuracao) throw new ErroDaConta("conta_indisponivel");
  return configuracao;
}

/** Avisa no terminal quando o servidor sobe. O resto do site funciona sem as contas. */
export function avisarSobreContas(): void {
  const { configuracao, problemas } = examinarConfiguracao();
  if (!configuracao) console.warn(`Contas desligadas:\n${problemas.map((p) => `- ${p}`).join("\n")}`);
  else if (configuracao.emailEmArquivo) console.warn("Nenhum e-mail é enviado: as mensagens ficam em apps/app/emails-locais.");
  else console.warn("Cadastro e redefinição de senha desligados: não há envio de e-mail configurado.");
}

/**
 * Endereço de quem pede, para o limite de tentativas. CF-Connecting-IP só vale quando a configuração
 * garante que tudo passa pelo Cloudflare. Em IPv6 conta a rede /64, que costuma ser de uma pessoa só.
 */
export function enderecoDe(cabecalhos: Headers, configuracao: ConfiguracaoDeConta): string {
  if (!configuracao.confiarNoCloudflare) return "local";
  const ip = cabecalhos.get("cf-connecting-ip") ?? "";
  const versao = isIP(ip);
  if (versao === 0 || ip.includes("%")) throw new ErroDaConta("conta_indisponivel");
  if (versao === 4) return ip;
  // A URL devolve o IPv6 sempre na mesma escrita.
  const [inicio = "", fim] = new URL(`http://[${ip}]`).hostname.slice(1, -1).split("::");
  const antes = inicio.split(":").filter(Boolean);
  const depois = (fim ?? "").split(":").filter(Boolean);
  const grupos = fim === undefined ? antes : [...antes, ...Array<string>(8 - antes.length - depois.length).fill("0"), ...depois];
  if (grupos.slice(0, 5).every((g) => g === "0") && grupos[5] === "ffff") {
    const [alto = 0, baixo = 0] = grupos.slice(6).map((g) => Number.parseInt(g, 16));
    return [alto >> 8, alto & 255, baixo >> 8, baixo & 255].join(".");
  }
  return `${grupos.slice(0, 4).join(":")}::/64`;
}
