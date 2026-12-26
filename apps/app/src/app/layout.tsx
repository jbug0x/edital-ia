import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NOME_DO_APP } from "@edital/config";

import { gabarito } from "@/fontes";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: NOME_DO_APP, template: `%s | ${NOME_DO_APP}` },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={gabarito.variable}>
      <body>
        <a className="pular" href="#conteudo">
          Pular para o conteúdo
        </a>
        {children}
        {/* Região única para dizer ao leitor de tela o que mudou (lib/anunciar.ts). */}
        <div id="aviso-vivo" className="sr-only" role="status" />
      </body>
    </html>
  );
}
