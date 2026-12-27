"use client";

import Link from "next/link";
import { useContext } from "react";

import { Marca } from "@/components/sinais";
import { ContextoDaConta } from "@/dados/contexto";

const ABAS = [
  ["/hoje", "Hoje"],
  ["/plano", "Plano"],
  ["/edital", "Edital"],
] as const;
export type Aba = (typeof ABAS)[number][0] | "/conta";

/** A navegação. Conta só aparece para quem entrou: no exemplo, não há conta. */
export function Abas({ atual }: { atual: Aba }) {
  const naConta = useContext(ContextoDaConta) || atual === "/conta";
  return (
    <nav className="nav-app" aria-label="Principal">
      <ul>
        {[...ABAS, ...(naConta ? [["/conta", "Conta"] as const] : [])].map(([href, nome]) => (
          <li key={href}>
            <Link href={href} aria-current={atual === href ? "page" : undefined}>
              {atual === href && <Marca />}
              <span>{nome}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Antes de haver plano não há navegação, e a pessoa ainda precisa poder sair da conta. */
export const LinkDaConta = () =>
  useContext(ContextoDaConta) ? (
    <Link className="texto-acao" href="/conta">
      Conta
    </Link>
  ) : null;
