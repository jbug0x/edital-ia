"use client";

import { FONTES } from "@/fontes";

import Erro from "./error";
import "./globals.css";

/** Usada quando o próprio layout falha. Substitui a página inteira, por isso tem html e body. */
export default function ErroGlobal({ retry }: { retry: () => void }) {
  return (
    <html lang="pt-BR" className={FONTES}>
      <body>
        <title>Algo deu errado</title>
        <Erro retry={retry} />
      </body>
    </html>
  );
}
