import type { Metadata } from "next";

import { TelaLendo } from "@/telas/lendo";

export const metadata: Metadata = { title: "Leitura do edital" };

export default function Pagina() {
  return <TelaLendo />;
}
