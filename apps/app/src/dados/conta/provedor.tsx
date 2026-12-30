"use client";

import { Fragment, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { ouvirAbas } from "@/lib/aviso-entre-abas";
import { paraEntrar } from "@/lib/conta";

import { ContextoDaConta, ContextoDeDados } from "../contexto";
import type { EstadoDosDados, PdfDaConta } from "../tipos";
import { lerEdital, lerRespostas } from "./formato";
import { comMarcas, criarLoja, INICIO, type EstadoDaLoja, type Loja } from "./loja";

/** Só o id do edital aberto por último. O resto fica na conta. */
const CHAVE = "edital:aberto";
const memoria = {
  ler() {
    try {
      return localStorage.getItem(CHAVE);
    } catch {
      return null; // sem permissão: abre o mais novo
    }
  },
  guardar(id: string) {
    try {
      localStorage.setItem(CHAVE, id);
    } catch {
      // Navegação privada ou sem espaço.
    }
  },
};

const novaLoja = () =>
  criarLoja({
    // Carrega a página inteira, para o que era da conta não ficar na memória.
    aoSair: () => location.replace(paraEntrar(location.pathname)),
    memoria,
    fuso: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
  });

type Lido = Pick<Extract<EstadoDosDados, { situacao: "pronto" }>["dados"], "edital" | "respostas">;
function montarEstado(loja: Loja, estado: EstadoDaLoja, lido: Lido, pdf: PdfDaConta): EstadoDosDados {
  if (estado.situacao === "carregando") return { situacao: "carregando" };
  if (estado.situacao === "erro") return { situacao: "erro", tentarDeNovo: loja.tentarDeNovo, ...(estado.falha && { falha: estado.falha }) };
  const { aberto, lista, marcas, naFrente, envio } = estado;
  const id = aberto?.id ?? "";
  return {
    situacao: "pronto",
    dados: {
      ...lido,
      hoje: aberto?.hoje ?? "",
      plano: aberto?.plano ?? null,
      progresso: { feitas: comMarcas(aberto?.feitas ?? [], marcas), naFrente },
      // Quem digita não tem página de origem. A imagem da página vem com a leitura do PDF.
      paginaDe: () => null,
      responder: (parte, visto = lido.respostas) => loja.responder(id, parte, visto),
      montarPlano: loja.montarPlano,
      marcar: loja.marcar,
      desfazer: loja.desfazer,
      fazerAgora: loja.fazerAgora,
      marcarAntigas: loja.marcarAntigas,
      tentarDeNovo: loja.tentarDeNovo,
      conta: {
        lista,
        aberto: aberto?.id ?? null,
        abrir: loja.abrir,
        apagar: loja.apagar,
        criar: loja.criar,
        preencher: loja.preencher,
        renomear: (cargo, orgao) => loja.renomear(id, cargo, orgao),
        pdf,
        envio,
        enviar: (arquivo) => loja.enviar(arquivo, pdf.limites),
        cancelarEnvio: loja.cancelarEnvio,
        acompanhar: loja.acompanhar,
      },
    },
  };
}

/** Os editais de quem está logado, pelas rotas da API. */
export default function ProvedorDaConta({ pdf, children }: { pdf: PdfDaConta; children: ReactNode }) {
  const [loja] = useState(novaLoja);
  const estado = useSyncExternalStore(loja.assinar, loja.ler, () => INICIO);
  useEffect(() => {
    loja.comecar();
    const aoVoltar = () => document.visibilityState === "visible" && loja.atualizar();
    document.addEventListener("visibilitychange", aoVoltar);
    const parar = ouvirAbas({ saiu: loja.sair, entrou: loja.conferirConta });
    return () => {
      parar();
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [loja]);

  // Fechar a página no meio perde o envio: o navegador pergunta antes.
  const enviando = estado.envio.situacao === "enviando";
  useEffect(() => {
    if (!enviando) return;
    const perguntar = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", perguntar);
    return () => removeEventListener("beforeunload", perguntar);
  }, [enviando]);

  const guardados = estado.aberto?.dados ?? null;
  const lido = useMemo<Lido>(() => ({ edital: lerEdital(guardados), respostas: lerRespostas(guardados) }), [guardados]);
  const dados = useMemo(() => montarEstado(loja, estado, lido, pdf), [loja, estado, lido, pdf]);
  return (
    <ContextoDaConta value>
      <ContextoDeDados value={dados}>
        {/* Ao trocar de edital, nada do que estava digitado para o outro continua na tela. */}
        <Fragment key={estado.aberto?.id}>{children}</Fragment>
      </ContextoDeDados>
    </ContextoDaConta>
  );
}
