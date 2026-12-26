import type { Metadata } from "next";

import { TelaEnviar } from "@/telas/enviar";

export const metadata: Metadata = { title: "Enviar o edital" };

export default function Pagina() {
  return <TelaEnviar />;
}
