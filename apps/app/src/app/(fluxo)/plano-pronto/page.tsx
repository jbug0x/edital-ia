import type { Metadata } from "next";

import { TelaPlanoPronto } from "@/telas/plano";

export const metadata: Metadata = { title: "Seu plano" };

export default function Pagina() {
  return <TelaPlanoPronto />;
}
