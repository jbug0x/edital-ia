"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { Aviso } from "@/components/aviso";
import { LinkComRecarga } from "@/components/link-com-recarga";
import { dizerFalha, dizerFalhaAoSalvar, paraEntrar, type Falha } from "@/lib/conta";

type Props = {
  falha: Falha | null;
  /** O que falhou foi guardar uma mudança. */
  aoSalvar?: boolean;
};

/** O caminho para sair da falha, quando há um. */
export function SaidaDaFalha({ falha, aoSalvar = false }: Props) {
  const caminho = usePathname();
  if (falha?.codigo === "sem_sessao") {
    // Em outra aba, o que a pessoa digitou nesta não se perde.
    return aoSalvar ? (
      <LinkComRecarga className="texto-acao" href={paraEntrar(caminho)} target="_blank">
        Entrar em outra aba
      </LinkComRecarga>
    ) : (
      <LinkComRecarga className="texto-acao" href={paraEntrar(caminho)}>
        Entrar de novo
      </LinkComRecarga>
    );
  }
  if (falha?.codigo === "nao_encontrado" || falha?.codigo === "limite_atingido") {
    return (
      <LinkComRecarga className="texto-acao" href="/edital">
        Ver seus editais
      </LinkComRecarga>
    );
  }
  return null;
}

/** O que não deu certo e o que fazer. Aparece na tela mesmo que a pessoa esteja mais embaixo. */
export function AvisoDeFalha({ falha, aoSalvar = false }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (falha) caixa.current?.scrollIntoView({ block: "nearest" });
  }, [falha]);
  if (!falha) return null;
  const { titulo, texto } = (aoSalvar ? dizerFalhaAoSalvar : dizerFalha)(falha);
  return (
    <div ref={caixa}>
      <Aviso tipo="erro" titulo={titulo}>
        <p>{texto}</p>
        <SaidaDaFalha falha={falha} aoSalvar={aoSalvar} />
      </Aviso>
    </div>
  );
}
