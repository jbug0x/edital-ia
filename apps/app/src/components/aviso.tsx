import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type Props = {
  children: ReactNode;
  /** Neutro informa; atenção é dado que falta ou estimado; erro interrompe o leitor de tela. */
  tipo?: "neutro" | "atencao" | "erro";
  titulo?: string;
  id?: string;
  className?: string;
};

export function Aviso({ children, tipo = "neutro", titulo, id, className }: Props) {
  return (
    <div id={id} tabIndex={id ? -1 : undefined} role={tipo === "erro" ? "alert" : undefined} className={cn("aviso", tipo !== "atencao" && tipo, className)}>
      {titulo && <h2>{titulo}</h2>}
      {children}
    </div>
  );
}

export const FalhaAoSalvar = () => (
  <Aviso tipo="erro" titulo="Não deu para salvar">
    <p>Confira a internet e tente de novo.</p>
  </Aviso>
);
