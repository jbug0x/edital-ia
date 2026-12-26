"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import * as progresso from "@/lib/progresso";
import { recusarArquivo } from "@/lib/erros-de-pdf";

import { ContextoDeDados } from "../contexto";
import type { EstadoDosDados, Leitura, Limites } from "../tipos";
import { CENA_COMUM, ehEstado, ESTADOS, preenchido, vazio, type Cena, type Guardado, type NomeDoEstado } from "./estados";
import { Faixa } from "./faixa";
import { lojaDe, type Loja } from "./loja";
import { paginaDoExemplo } from "./pagina";
import { montarPlano } from "./plano";

// No site, vêm da configuração do leitor (LIMITE_MB e LIMITE_PAGINAS).
const LIMITES: Limites = { megabytes: 50, paginas: 300 };

function leituraDe(etapa: Leitura["etapa"], cena: Cena): Leitura {
  if (etapa !== "paginas") return { etapa };
  return { etapa, lidas: cena.escaneado ? 9 : 42, total: cena.edital.totalDePaginas, escaneado: cena.escaneado };
}

function montarEstado(cena: Cena, loja: Loja, guardado: Guardado): EstadoDosDados {
  const { respostas, planoMontado, envio, etapa } = guardado;
  const mudar = (como: (g: Guardado) => Partial<Guardado>) => Promise.resolve(loja.mudar(como));
  const comecar = (): Partial<Guardado> => vazio(cena.edital);
  return {
    situacao: "pronto",
    dados: {
      hoje: cena.hoje,
      limites: LIMITES,
      edital: cena.edital,
      leitura: leituraDe(etapa, cena),
      envio,
      respostas,
      plano: planoMontado ? montarPlano(cena.edital, respostas, cena.variante) : null,
      progresso: guardado.progresso,
      paginaDe: (dado) => paginaDoExemplo(cena.edital, dado, cena.comImagens),
      // Só olha o nome e o tamanho. O arquivo não sobe, não é lido e não é guardado.
      enviar: async (arquivo) => {
        const codigo = recusarArquivo(arquivo, LIMITES);
        if (!codigo) return mudar(comecar);
        await mudar(() => ({ envio: { situacao: "erro", codigo } }));
        return { ok: false };
      },
      responder: (parte) =>
        mudar((g) => ({
          respostas: { ...g.respostas, ...parte },
          // Escolher o cargo faz a leitura buscar as matérias dele.
          ...(parte.cargo ? { etapa: "materias" as const } : {}),
        })),
      montarPlano: () => mudar(() => ({ planoMontado: true })),
      marcar: (id) => mudar((g) => ({ progresso: progresso.marcar(g.progresso, id) })),
      desfazer: (id) => mudar((g) => ({ progresso: progresso.desfazer(g.progresso, id) })),
      fazerAgora: (id) => mudar((g) => ({ progresso: progresso.fazerAgora(g.progresso, id) })),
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
    return montarEstado(nome ? ESTADOS[nome].cena : CENA_COMUM, loja, atual.guardado);
  }, [atual, loja, nome]);

  const usar = (guardado: Guardado, destino: string) => {
    lojaDe(null).mudar(() => guardado);
    router.push(`${destino}?exemplo=meu`);
  };
  return (
    <ContextoDeDados value={estado}>
      <Faixa
        estado={nome}
        aoPreencher={() => usar(preenchido(CENA_COMUM.edital), "/hoje")}
        aoRecomecar={() => usar(vazio(CENA_COMUM.edital), "/enviar")}
      />
      {children}
    </ContextoDeDados>
  );
}
