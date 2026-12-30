"use client";

import { lazy, Suspense, type ReactNode } from "react";

import ProvedorDaConta from "./conta/provedor";
import type { PdfDaConta } from "./tipos";

/*
 * Ponto único de escolha: a conta, ou o exemplo fictício para quem não entrou.
 * No build, NODE_ENV é "production", e o import some: o exemplo não vai para o pacote.
 */
const Exemplo = process.env.NODE_ENV === "development" ? lazy(() => import("./exemplo/provedor")) : null;

export function ProvedorDeDados({ daConta, children }: { /** `null`: ninguém entrou. */ daConta: PdfDaConta | null; children: ReactNode }) {
  if (daConta) return <ProvedorDaConta pdf={daConta}>{children}</ProvedorDaConta>;
  if (!Exemplo) return null;
  return (
    <Suspense>
      <Exemplo>{children}</Exemplo>
    </Suspense>
  );
}
