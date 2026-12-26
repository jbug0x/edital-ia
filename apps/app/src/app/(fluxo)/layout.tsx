import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { exemploLigado } from "@/dados/modo-exemplo";
import { ProvedorDeDados } from "@/dados/provedor";

/** Enquanto não há dados de verdade, estas rotas só existem no modo de exemplo. */
export default function LayoutDoFluxo({ children }: { children: ReactNode }) {
  if (!exemploLigado()) notFound();
  return <ProvedorDeDados>{children}</ProvedorDeDados>;
}
