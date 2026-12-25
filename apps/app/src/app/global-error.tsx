"use client";

import { Conteudo } from "@/components/conteudo";

import Erro from "./error";
import "./globals.css";

/** Usada quando o próprio layout falha. Substitui a página inteira, por isso tem html e body. */
export default function ErroGlobal({ retry }: { retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body>
        <title>Algo deu errado</title>
        <Conteudo>
          <Erro retry={retry} />
        </Conteudo>
      </body>
    </html>
  );
}
