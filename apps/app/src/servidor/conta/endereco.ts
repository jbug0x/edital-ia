import { isIP } from "node:net";
import type { Limite } from "@edital/banco/contas";
import type { ConfiguracaoDeConta } from "./configuracao";
import { ErroDaConta } from "./erros";

/** `ip` é o IPv4 ou a rede /64, que costuma ser de uma pessoa só. `rede` é o /48, e só existe em IPv6. */
export type Endereco = { ip: string; rede?: string };

/** Quanto um /48 pode a mais que um /64: ele pode ser de um cliente só ou de muitos aparelhos de uma operadora. */
const VEZES_NA_REDE = 3;

/**
 * Endereço de quem pede, para o limite de tentativas. CF-Connecting-IP só vale quando a configuração
 * garante que tudo passa pelo Cloudflare.
 */
export function enderecoDe(cabecalhos: Headers, configuracao: ConfiguracaoDeConta): Endereco {
  if (!configuracao.confiarNoCloudflare) return { ip: "local" };
  const ip = cabecalhos.get("cf-connecting-ip") ?? "";
  const versao = isIP(ip);
  if (versao === 0 || ip.includes("%")) throw new ErroDaConta("conta_indisponivel");
  if (versao === 4) return { ip };
  // A URL devolve o IPv6 sempre na mesma escrita.
  const [inicio = "", fim] = new URL(`http://[${ip}]`).hostname.slice(1, -1).split("::");
  const antes = inicio.split(":").filter(Boolean);
  const depois = (fim ?? "").split(":").filter(Boolean);
  const grupos = fim === undefined ? antes : [...antes, ...Array<string>(8 - antes.length - depois.length).fill("0"), ...depois];
  if (grupos.slice(0, 5).every((g) => g === "0") && grupos[5] === "ffff") {
    const [alto = 0, baixo = 0] = grupos.slice(6).map((g) => Number.parseInt(g, 16));
    return { ip: [alto >> 8, alto & 255, baixo >> 8, baixo & 255].join(".") };
  }
  return { ip: `${grupos.slice(0, 4).join(":")}::/64`, rede: `${grupos.slice(0, 3).join(":")}::/48` };
}

/** O mesmo limite por IP e, em IPv6, também pelo /48. O /48 vem antes: cheio, ele impede contadores novos. */
export function porEndereco(nome: string, { ip, rede }: Endereco, maximo: number): Limite[] {
  const doIp = { nome: `${nome}:ip:${ip}`, maximo };
  return rede ? [{ nome: `${nome}:rede:${rede}`, maximo: VEZES_NA_REDE * maximo }, doIp] : [doIp];
}
