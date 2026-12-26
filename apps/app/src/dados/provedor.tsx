"use client";

import { lazy, Suspense, type ReactNode } from "react";

/*
 * Ponto único de troca: aqui entra a implementação que lê do banco.
 * No build, NODE_ENV é "production", e o import some: o exemplo não vai para o pacote.
 */
const Exemplo = process.env.NODE_ENV === "development" ? lazy(() => import("./exemplo/provedor")) : null;

export function ProvedorDeDados({ children }: { children: ReactNode }) {
  if (!Exemplo) return null;
  return (
    <Suspense>
      <Exemplo>{children}</Exemplo>
    </Suspense>
  );
}
