import type { Metadata } from "next";

import { TelaPlano } from "@/telas/plano";

export const metadata: Metadata = { title: "Plano" };

export default function Pagina() {
  return <TelaPlano />;
}
