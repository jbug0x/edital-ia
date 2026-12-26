import type { ComponentProps } from "react";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

type Props = ComponentProps<"button"> & {
  asChild?: boolean;
  /** Cheio é a ação principal: um por tela. */
  variante?: "cheio" | "contorno";
  largo?: boolean;
  /** Mostra que está salvando e ignora novo toque. */
  ocupado?: boolean;
};

/** Botão do design: 48 px, com o estilo em estilos/componentes.css. */
export function Button({ className, asChild = false, variante = "cheio", largo = false, ocupado = false, onClick, ...props }: Props) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      {...(asChild ? {} : { type: "button" as const })}
      className={cn("botao", variante === "contorno" && "contorno", largo && "cheio", className)}
      {...(ocupado ? { "aria-busy": true } : {})}
      {...props}
      onClick={ocupado ? (e) => e.preventDefault() : onClick}
    />
  );
}
