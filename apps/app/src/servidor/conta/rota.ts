import "server-only";
import { resumirErro } from "@edital/banco";
import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { lerConfiguracao, type ConfiguracaoDeConta } from "./configuracao";
import { ErroDaConta, ErroDeRota, type ErroDeCampo } from "./erros";

/** Sobra para e-mail, token e senha no tamanho máximo. */
const CORPO_MAXIMO = 4_096;
/** Para o corpo inteiro. O maior, de 256 KB, chega a tempo com 140 kbps de envio; o maior edital das fichas, com 30. */
export const PRAZO_DO_CORPO = 15_000;

export async function lerCorpo(pedido: Request, maximo = CORPO_MAXIMO): Promise<unknown> {
  // Um formulário de outro site não consegue enviar este tipo sem que o navegador pergunte antes.
  if (pedido.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    throw new ErroDaConta("formato_recusado");
  }
  const partes: Uint8Array[] = [];
  let total = 0;
  let atrasou = false;
  const leitor = pedido.body?.getReader();
  const desistir = () => void leitor?.cancel().catch(() => undefined);
  const prazo = setTimeout(() => {
    atrasou = true;
    desistir();
  }, PRAZO_DO_CORPO);
  // Conta o que chega de fato: Content-Length pode faltar ou mentir.
  try {
    for (let lido = await leitor?.read(); lido?.value && total <= maximo; lido = await leitor?.read()) {
      total += lido.value.byteLength;
      if (total <= maximo) partes.push(lido.value);
    }
  } catch {
    // Só quem pede interrompe o envio. Não é falha nossa e não vai para o log.
    throw new ErroDaConta("interrompido");
  } finally {
    clearTimeout(prazo);
  }
  if (atrasou) throw new ErroDaConta("interrompido");
  if (total > maximo) {
    desistir();
    throw new ErroDaConta("corpo_grande");
  }
  try {
    return JSON.parse(Buffer.concat(partes).toString("utf8"));
  } catch {
    throw new ErroDaConta("dados_invalidos");
  }
}

function validar<Formato extends z.ZodType>(formato: Formato, corpo: unknown): z.output<Formato> {
  const lido = formato.safeParse(corpo);
  if (lido.success) return lido.data;
  const campos: Record<string, ErroDeCampo> = {};
  // A mensagem é um dos nossos códigos. As do próprio Zod, como campo a mais, não têm caminho.
  for (const { path, message } of lido.error.issues) {
    const campo = path[0];
    if (typeof campo === "string") campos[campo] ??= message as ErroDeCampo;
  }
  throw new ErroDaConta("dados_invalidos", { campos });
}

/** Toda ação que muda dados exige Origin igual ao endereço configurado. O cabeçalho Host nunca é usado. */
export function conferirOrigem(pedido: Request, configuracao: ConfiguracaoDeConta): void {
  if (pedido.headers.get("origin") !== configuracao.origem) throw new ErroDaConta("origem_recusada");
}

/**
 * Outro site não abre uma leitura em nome da pessoa: o cookie iria junto na navegação. Navegador antigo não manda este
 * cabeçalho, e nele a leitura segue.
 */
export function conferirOrigemDaLeitura(pedido: Request): void {
  if (!["same-origin", "none", null].includes(pedido.headers.get("sec-fetch-site"))) throw new ErroDaConta("origem_recusada");
}

function responderErro(erro: unknown): NextResponse {
  let conhecido: ErroDeRota;
  if (erro instanceof ErroDeRota) conhecido = erro;
  else {
    console.error(`Falha em rota da API (${resumirErro(erro)})`);
    conhecido = new ErroDaConta("erro_interno");
  }
  const { esperarS, ...extra } = conhecido.extra;
  return NextResponse.json(
    { erro: conhecido.codigo, ...extra },
    { status: conhecido.status, ...(esperarS && { headers: { "Retry-After": String(esperarS) } }) },
  );
}

/** Traduz os erros e impede que a resposta fique guardada em cache. Envolve toda rota com dado de alguém. */
export async function responder(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  let resposta: NextResponse;
  try {
    resposta = await fn();
  } catch (erro) {
    resposta = responderErro(erro);
  }
  resposta.headers.set("Cache-Control", "no-store");
  return resposta;
}

export type Contexto<Dados> = { pedido: NextRequest; dados: Dados; configuracao: ConfiguracaoDeConta };

/** Monta o POST de uma rota: confere a origem, limita e valida o corpo, e traduz os erros. */
export function acao<Formato extends z.ZodType>(
  formato: Formato | null,
  fn: (contexto: Contexto<z.output<Formato>>) => Promise<NextResponse>,
) {
  return (pedido: NextRequest): Promise<NextResponse> =>
    responder(async () => {
      const configuracao = lerConfiguracao();
      conferirOrigem(pedido, configuracao);
      const dados = (formato ? validar(formato, await lerCorpo(pedido)) : undefined) as z.output<Formato>;
      return fn({ pedido, dados, configuracao });
    });
}

export const vazia = (status: 202 | 204) => new NextResponse(null, { status });
