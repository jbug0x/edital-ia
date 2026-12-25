import type { ReactNode } from "react";

/** Área principal da página, igual no layout e na tela de erro global. */
export function Conteudo({ children }: { children: ReactNode }) {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="mx-auto max-w-2xl px-6 pt-24 pb-16 outline-none sm:pt-40"
    >
      {children}
    </main>
  );
}
