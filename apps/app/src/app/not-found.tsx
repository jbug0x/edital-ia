import type { Metadata } from "next";
import Link from "next/link";

import { Palco } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NaoEncontrada() {
  return (
    <Palco>
      <Titulo>Página não encontrada</Titulo>
      <p className="frase">O endereço pode estar errado ou a página não existe mais.</p>
      <Button asChild>
        <Link href="/">Voltar ao início</Link>
      </Button>
    </Palco>
  );
}
