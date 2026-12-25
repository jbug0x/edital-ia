import type { Metadata } from "next";

import { NOME_DO_APP } from "@edital/config";

const DESCRICAO =
  "Transforma o PDF do edital do seu concurso em um plano de estudo até o dia da prova.";

export const metadata: Metadata = { description: DESCRICAO };

export default function Inicio() {
  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight text-primary sm:text-5xl">{NOME_DO_APP}</h1>
      <p className="mt-5 text-xl leading-relaxed text-pretty">{DESCRICAO}</p>
    </>
  );
}
