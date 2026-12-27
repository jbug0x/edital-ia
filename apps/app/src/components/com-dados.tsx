"use client";

import type { ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import type { Aba } from "@/components/abas";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import { useEstadoDosDados } from "@/dados/contexto";
import type { Dados } from "@/dados/tipos";
import { dizerComoAbrir } from "@/lib/conta";

type Props = {
  /** O título enquanto os dados não chegam. */
  titulo: string;
  aba?: Aba;
  larga?: boolean;
  /** Texto e contorno da espera. */
  esperando?: ReactNode;
  /** Troca a mensagem comum quando a tela tem a sua. `oQueFazer` depende do motivo. */
  falhou?: (tentarDeNovo: () => void, oQueFazer: string) => ReactNode;
  children: (dados: Dados) => ReactNode;
};

/** Espera, falha ou a tela pronta. Toda tela que lê dados passa por aqui. */
export function ComDados({ titulo, aba, larga = false, esperando, falhou, children }: Props) {
  const estado = useEstadoDosDados();
  if (estado.situacao === "pronto") return children(estado.dados);
  const { situacao } = estado;
  return (
    <Tela aba={aba} larga={larga}>
      <Titulo>{titulo}</Titulo>
      {situacao === "carregando" ? (
        <div className="espera-tela pilha" aria-busy="true">
          {esperando ?? <p role="status">Abrindo</p>}
        </div>
      ) : falhou ? (
        falhou(estado.tentarDeNovo, dizerComoAbrir(estado.falha))
      ) : (
        <Aviso tipo="erro" titulo="Não deu para abrir esta tela">
          <p>O que você já salvou continua guardado. {dizerComoAbrir(estado.falha)}</p>
          <Button variante="contorno" onClick={estado.tentarDeNovo}>
            Tentar de novo
          </Button>
        </Aviso>
      )}
    </Tela>
  );
}
