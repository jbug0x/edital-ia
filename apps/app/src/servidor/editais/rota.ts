import "server-only";
import { ContaInexistente, resumirErro } from "@edital/banco";
import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { obterBanco } from "../banco";
import { lerConfiguracao } from "../conta/configuracao";
import { ErroDaConta } from "../conta/erros";
import { exigirVaga } from "../conta/limites";
import { conferirOrigem, conferirOrigemDaLeitura, lerCorpo, responder } from "../conta/rota";
import { obterConta, type Conta } from "../conta/sessao";
import { comEntrega } from "./entrega";
import { ErroDosEditais } from "./erros";
import { LIMITES } from "./limites";

type Opcoes = {
  /** Pedidos por pessoa. */
  limite: "ler" | "gravar" | "calcular" | "acompanhar" | "enviar" | "exportar";
  /** Tamanho máximo do corpo. Sem ele, o corpo é ignorado. */
  corpo?: number;
  /** A resposta sai em partes, e `fn` cuida da entrega (comPartes, em entrega.ts). Sem isto, ela é montada inteira na memória. */
  emPartes?: true;
};
type Contexto = { conta: Conta; id: string; corpo: unknown; pedido: NextRequest; /** Avisa quando a conexão acaba. */ sinal: AbortSignal };
/** Em rota sem [id] no endereço, o Next 16.5 entrega `params` indefinido, embora o tipo dele diga que há um objeto. */
type Parametros = { params: Promise<{ id?: string }> | undefined };

const FALTA_O_DONO = "23503";

/**
 * Rota com dado da pessoa. Confere origem, sessão e limite antes de ler o corpo, para um estranho não ocupar
 * memória. Quem é a dona sai só da sessão: `fn` chega aos dados por comContaLogada.
 */
export function rota(metodo: "leitura" | "escrita", { limite, corpo, emPartes }: Opcoes, fn: (contexto: Contexto) => Promise<NextResponse>) {
  return (pedido: NextRequest, { params }: Parametros): Promise<NextResponse> =>
    responder(async () => {
      const configuracao = lerConfiguracao();
      if (metodo === "escrita") conferirOrigem(pedido, configuracao);
      else conferirOrigemDaLeitura(pedido);
      const conta = await obterConta();
      if (!conta) throw new ErroDaConta("sem_sessao");
      const atender = async () => {
        const { janelaS, conta: maximo } = LIMITES[limite];
        await exigirVaga(obterBanco(), [{ nome: `editais:${limite}:${conta.id}`, maximo }], janelaS);
        // O mesmo UUID em maiúsculas é o mesmo edital. Daqui para dentro há uma forma só, a do banco.
        const id = ((await params)?.id ?? "").toLowerCase();
        // Id que nem é UUID responde como os outros que a pessoa não tem.
        if (id && !z.guid().safeParse(id).success) throw new ErroDosEditais("nao_encontrado");
        try {
          return await fn({ conta, id, pedido, sinal: pedido.signal, corpo: corpo === undefined ? undefined : await lerCorpo(pedido, corpo) });
        } catch (erro) {
          // Outro aparelho excluiu a conta ou o edital no meio do pedido.
          if (erro instanceof ContaInexistente) throw new ErroDaConta("sem_sessao");
          if (resumirErro(erro) === FALTA_O_DONO) throw new ErroDosEditais("nao_encontrado");
          throw erro;
        }
      };
      return emPartes ? atender() : comEntrega(conta.id, pedido, atender);
    });
}
