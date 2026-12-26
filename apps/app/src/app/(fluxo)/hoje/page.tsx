import type { Metadata } from "next";

import { TelaHoje } from "@/telas/hoje";

export const metadata: Metadata = { title: "Hoje" };

export default function Pagina() {
  return <TelaHoje />;
}
