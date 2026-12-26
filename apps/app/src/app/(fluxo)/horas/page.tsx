import type { Metadata } from "next";

import { TelaHoras } from "@/telas/horas";

export const metadata: Metadata = { title: "Seu tempo" };

export default function Pagina() {
  return <TelaHoras />;
}
