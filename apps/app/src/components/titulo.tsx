"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";

let ultimoCaminho: string | null = null;

/** O h1 da tela. Ao trocar de tela, recebe o foco; ao abrir o site, não, para não pular o começo da página. */
export function Titulo({ children }: { children: ReactNode }) {
  const caminho = usePathname();
  useEffect(() => {
    if (ultimoCaminho !== null && ultimoCaminho !== caminho) document.getElementById("titulo")?.focus({ preventScroll: true });
    ultimoCaminho = caminho;
  }, [caminho]);
  return (
    <h1 id="titulo" tabIndex={-1}>
      {children}
    </h1>
  );
}
