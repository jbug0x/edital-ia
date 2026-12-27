import Link from "next/link";
import type { ReactNode } from "react";

import { NOME_DO_APP } from "@edital/config";

import { Abas, LinkDaConta, type Aba } from "@/components/abas";
import { LinkComRecarga } from "@/components/link-com-recarga";
import { Simbolo } from "@/components/sinais";
import { cn } from "@/lib/utils";

type Props = {
  children: ReactNode;
  /** Mostra a navegação. Só depois de haver plano. */
  aba?: Aba | undefined;
  /** Onde a pessoa está na montagem do plano. */
  passo?: { numero: 1 | 2 | 3 | 4; nome: string } | undefined;
  /** Início, Conferir, Hoje e Plano usam a largura toda. */
  larga?: boolean;
  /** Mostra "Já tenho conta", quando as contas estão ligadas. */
  entrar?: boolean;
};

/** Topo e área principal, iguais em toda página. */
export function Tela({ children, aba, passo, larga = false, entrar = false }: Props) {
  return (
    <>
      <header className="topo">
        <Link className="nome-app" href={aba ? "/hoje" : "/"}>
          <Simbolo />
          <span>{NOME_DO_APP}</span>
        </Link>
        {aba && <Abas atual={aba} />}
        {passo && !aba && (
          <p className="topo-nota">
            Passo {passo.numero} de 4<br />
            {passo.nome}
          </p>
        )}
        {!aba && !passo && <LinkDaConta />}
        {entrar && (
          <LinkComRecarga className="texto-acao" href="/entrar">
            Já tenho conta
          </LinkComRecarga>
        )}
      </header>
      <main id="conteudo" tabIndex={-1} className={cn(larga && "largo")}>
        {children}
      </main>
    </>
  );
}
