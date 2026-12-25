import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NaoEncontrada() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-balance">Página não encontrada</h1>
      <p className="mt-4 text-lg leading-relaxed text-pretty">
        O endereço pode estar errado ou a página não existe mais.
      </p>
      <Button asChild className="mt-8">
        <Link href="/">Voltar ao início</Link>
      </Button>
    </>
  );
}
