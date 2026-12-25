"use client";

import { Button } from "@/components/ui/button";

export default function Erro({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      <h1 className="text-3xl font-bold tracking-tight text-balance">Algo deu errado</h1>
      <p className="mt-4 text-lg leading-relaxed text-pretty">
        Não foi possível abrir esta página. Tente de novo. Se o erro continuar, volte mais tarde.
      </p>
      <Button className="mt-8" onClick={retry}>
        Tentar de novo
      </Button>
    </div>
  );
}
