import "server-only";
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
