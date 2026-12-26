import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { tempo } from "@/lib/tempo";

/* Os sinais da marca. Cada um tem um trabalho só (docs/design.md). */

/** Resposta da pessoa. É desenho: o significado vai em texto, ao lado. */
export function Bolha({ children, cheia = false, mini = false }: { children?: ReactNode; cheia?: boolean; mini?: boolean }) {
  return (
    <span className={cn("bolha", cheia && "cheia", mini && "mini")} aria-hidden="true">
      <span>{children}</span>
    </span>
  );
}

type Situacao = { revisao?: boolean; feita?: boolean };
const classes = ({ revisao, feita }: Situacao) => cn("capsula", revisao && "rev", feita && "feita");

/** Tempo, por extenso: "45 min". */
export function Capsula({ minutos, ...situacao }: Situacao & { minutos: number }) {
  return <span className={cn(classes(situacao), "solta")}>{tempo(minutos)}</span>;
}

/** Tempo no mapa: só os minutos, com o resto para o leitor de tela. */
export function CapsulaDoMapa({ minutos, ...situacao }: Situacao & { minutos: number }) {
  return (
    <span className={classes(situacao)}>
      {minutos}
      <span className="sr-only">
        {" minutos"}
        {situacao.revisao && ", revisão"}
        {situacao.feita && ", feita"}
      </span>
    </span>
  );
}

/** Você está aqui: hoje, aba atual, etapa atual. */
export const Marca = () => <span className="marca-aqui" aria-hidden="true" />;

/** Palavras do edital, copiadas. Nunca em texto nosso. */
export const Trecho = ({ children }: { children: string }) => (
  <blockquote className="trecho">
    <mark>{children}</mark>
  </blockquote>
);

export const Seta = () => (
  <svg className="seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

/** Símbolo provisório: feito agora, próximo depois. As cores vêm dos tokens, por isso muda com o tema. */
export const Simbolo = () => (
  <svg viewBox="0 0 32 32" aria-hidden="true">
    <path d="M10 22 22 10" className="stroke-tinta" strokeWidth="3" />
    <circle cx="22.5" cy="9.5" r="6" className="fill-background stroke-tinta" strokeWidth="3" />
    <circle cx="9.5" cy="22.5" r="7.5" className="fill-primary" />
  </svg>
);

/** Data que a pessoa estimou. Aparece em toda tela onde a data aparece. */
export const Selo = () => <span className="selo">estimativa sua</span>;
