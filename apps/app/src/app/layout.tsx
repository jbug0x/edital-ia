import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NOME_DO_APP } from "@edital/config";

import { Conteudo } from "@/components/conteudo";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: NOME_DO_APP, template: `%s | ${NOME_DO_APP}` },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <a
          href="#conteudo"
          className="sr-only rounded-md bg-primary text-primary-foreground focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:px-4 focus:py-3"
        >
          Pular para o conteúdo
        </a>
        <Conteudo>{children}</Conteudo>
      </body>
    </html>
  );
}
