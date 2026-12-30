import Link from "next/link";
import type { ReactNode } from "react";

import { NOME_DO_APP } from "@edital/config";

import { Abas, LinkDaConta, type Aba } from "@/components/abas";
import { LinkComRecarga } from "@/components/link-com-recarga";
import { PilhasSemNome } from "@/components/pilhas-sem-nome";
import { PassosEmPilha } from "@/components/passos-em-pilha";
import { cn } from "@/lib/utils";

export type Passo = { numero: 1 | 2 | 3 | 4; nome: string };
type Props = {
  children: ReactNode;
  /** Mostra a navegação. Só depois de haver plano. */
  aba?: Aba | undefined;
  /** Onde a pessoa está na montagem do plano. */
  passo?: Passo | undefined;
  /** Mostra "Já tenho conta", quando as contas estão ligadas. */
  entrar?: boolean;
};

/** Topo e área principal, iguais em toda página. */
export function Tela({ children, aba, passo, entrar = false }: Props) {
  return (
    <>
      <header className="topo">
        <Link className="nome-app" href={aba ? "/hoje" : "/"}>
          {NOME_DO_APP}
        </Link>
        {aba && <Abas atual={aba} />}
        {passo && !aba && (
          <p className="topo-nota">
            Passo {passo.numero} de 4, {passo.nome}
          </p>
        )}
        {!aba && !passo && <LinkDaConta />}
        {entrar && (
          <LinkComRecarga className="texto-acao" href="/entrar">
            Já tenho conta
          </LinkComRecarga>
        )}
      </header>
      <main id="conteudo" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}

type PropsDoCaderno = Omit<Props, "entrar"> & {
  /** O título e o que o explica. Com `guarda`, pode vir junto do conteúdo. */
  abertura?: ReactNode;
  /** A cor da página do título. Cada passo tem a sua. */
  cor?: "azul" | "lilas" | "rosa" | "amarela" | "laranja" | undefined;
  /** Na página da esquerda, pilhas sem nome. O título vai para a página do formulário. */
  guarda?: boolean;
  /** No pé da página do título, na tela grande. Na montagem do plano, são os passos. */
  pe?: ReactNode;
  /** Duas páginas de conteúdo, com o título em cima. */
  dupla?: boolean;
};

const COR_DO_PASSO = { 1: "azul", 2: "lilas", 3: "rosa", 4: "amarela" } as const;

/** Telas de responder e de ler com calma: um livro aberto. O título de um lado, o formulário no papel, do outro. */
export function Caderno({ children, abertura, cor, guarda = false, pe, dupla = false, ...tela }: PropsDoCaderno) {
  const pagina = cor ?? (tela.passo ? COR_DO_PASSO[tela.passo.numero] : "azul");
  return (
    <Tela {...tela}>
      <div className={cn("caderno", dupla && "dupla", guarda ? "com-guarda" : `verso-${pagina}`)}>
        <div className="verso">
          {guarda ? <PilhasSemNome pilhas={5} /> : <div className="abertura">{abertura}</div>}
          {pe ?? (tela.passo && !tela.aba && !dupla && <PassosEmPilha atual={tela.passo.numero} />)}
        </div>
        <div className="folha-clara frente">
          {guarda ? (
            <div className="corpo">
              {abertura && <div className="abertura">{abertura}</div>}
              {children}
            </div>
          ) : dupla ? (
            children
          ) : (
            <div className="corpo">{children}</div>
          )}
        </div>
      </div>
    </Tela>
  );
}

/** Uma frase grande e, embaixo, a estante sem nome nenhum: em construção, erro e página não encontrada. */
export const Palco = ({ children, ...tela }: Props) => (
  <Tela {...tela}>
    <div className="palco">
      <div>{children}</div>
      <PilhasSemNome pilhas={10} />
    </div>
  </Tela>
);
