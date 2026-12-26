"use client";

import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";

export default function Erro({ retry }: { retry: () => void }) {
  return (
    <Tela>
      <div role="alert" className="pilha">
        <Titulo>Algo deu errado</Titulo>
        <p>Não foi possível abrir esta página. Tente de novo. Se o erro continuar, volte mais tarde.</p>
        <Button onClick={retry}>Tentar de novo</Button>
      </div>
    </Tela>
  );
}
