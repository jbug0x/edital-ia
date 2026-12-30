"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { anunciar } from "@/lib/anunciar";
import { recusarArquivo } from "@/lib/erros-de-pdf";
import { porExtenso } from "@/lib/tempo";

import { ContextoDeDados } from "../contexto";
import * as acompanhar from "../plano/acompanhar";
import { montarPlano } from "../plano/tela";
import type { EstadoDosDados, Leitura, Limites } from "../tipos";
import { CENA_COMUM, ehEstado, preenchido, vazio, type Cena, type Guardado, type NomeDoEstado } from "./estados";
import { Faixa } from "./faixa";
import { lojaDe, type Loja } from "./loja";
import { paginaDoExemplo } from "./pagina";

// No site, vêm da configuração do leitor (LIMITE_MB e LIMITE_PAGINAS).
const LIMITES: Limites = { megabytes: 50, paginas: 300, escaneadas: 40, porDia: 5 };

function leituraDe(etapa: Leitura["etapa"], cena: Cena): Leitura {
  if (etapa !== "paginas") return { etapa };
  return { etapa, lidas: cena.escaneado ? 9 : 42, total: cena.edital.totalDePaginas ?? 0, escaneado: cena.escaneado };
}

function montarEstado(loja: Loja, guardado: Guardado): EstadoDosDados {
  const { cena } = loja;
  const { respostas, envio, etapa } = guardado;
  const mudar = (como: (g: Guardado) => Partial<Guardado>) => Promise.resolve(loja.mudar(como));
  const comecar = (g: Guardado) => vazio(cena.edital, g.hoje);
  return {
    situacao: "pronto",
    dados: {
      hoje: guardado.hoje,
      edital: cena.edital,
      respostas,
      plano: montarPlano(guardado),
      progresso: { feitas: guardado.registros.map((r) => r.tarefa.id), naFrente: guardado.naFrente },
      paginaDe: (dado) => paginaDoExemplo(cena.edital, dado, cena.comImagens),
      pdf: {
        limites: LIMITES,
        leitura: leituraDe(etapa, cena),
        envio,
        // Só olha o nome e o tamanho. O arquivo não sobe, não é lido e não é guardado.
        enviar: async (arquivo) => {
          const codigo = recusarArquivo(arquivo, LIMITES);
          if (!codigo) return mudar(comecar);
          await mudar(() => ({ envio: { situacao: "erro", codigo } }));
          return { ok: false };
        },
      },
      responder: (parte) =>
        mudar((g) => ({
          ...acompanhar.responder(g, parte),
          // Escolher o cargo faz a leitura buscar as matérias dele.
          ...(parte.cargo ? { etapa: "materias" as const } : {}),
        })),
      montarPlano: () => mudar(acompanhar.montar),
      marcar: (id) => mudar((g) => acompanhar.marcar(g, [id])),
      desfazer: (id) => mudar((g) => acompanhar.desfazer(g, id)),
      fazerAgora: (id) => mudar((g) => acompanhar.fazerAgora(g, id)),
      marcarAntigas: (ids) => mudar((g) => acompanhar.marcarAntigas(g, ids)),
      tentarDeNovo: loja.abrir,
      exemplo: {
        avisoDoEnvio: "No modo de exemplo, o arquivo não é enviado, lido nem guardado. Ele só mostra o caminho.",
        enviarSemArquivo: () => void loja.mudar(comecar),
        pularLeitura: () => void loja.mudar((g) => ({ etapa: g.respostas.cargo ? "pronta" : "cargos_prontos" })),
      },
    },
  };
}

/** Implementação de exemplo: um edital fictício e as respostas da pessoa no navegador dela. */
export default function ProvedorDeExemplo({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pedido = useSearchParams().get("exemplo");
  // O estado escolhido continua valendo nas telas seguintes, em que o endereço não o repete.
  const [ultimo, setUltimo] = useState(pedido);
  if (pedido !== null && pedido !== ultimo) setUltimo(pedido);
  const nome: NomeDoEstado | null = ehEstado(ultimo) ? ultimo : null;

  const loja = lojaDe(nome);
  const atual = useSyncExternalStore(loja.assinar, loja.ler, () => null);
  const estado = useMemo<EstadoDosDados>(() => {
    if (!atual || atual.situacao === "carregando") return { situacao: "carregando" };
    if (atual.situacao === "erro") return { situacao: "erro", tentarDeNovo: loja.abrir };
    return montarEstado(loja, atual.guardado);
  }, [atual, loja]);

  const usar = (guardado: Guardado, destino: string) => {
    lojaDe(null).mudar(() => guardado);
    router.push(`${destino}?exemplo=meu`);
  };
  const avancar = (dias: number) => {
    loja.mudar((g) => acompanhar.avancar(g, dias), true);
    anunciar(`Hoje no exemplo: ${porExtenso(loja.ler().guardado.hoje)}`);
  };
  return (
    <ContextoDeDados value={estado}>
      <Faixa
        estado={nome}
        hoje={atual?.guardado.hoje ?? null}
        aoAvancar={avancar}
        aoPreencher={() => usar(preenchido(CENA_COMUM.edital), "/hoje")}
        aoRecomecar={() => usar(vazio(CENA_COMUM.edital), "/enviar")}
      />
      {children}
    </ContextoDeDados>
  );
}
