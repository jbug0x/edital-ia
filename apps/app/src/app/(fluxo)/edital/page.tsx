import type { Metadata } from "next";

import { TelaEdital } from "@/telas/edital";

export const metadata: Metadata = { title: "Edital" };

export default function Pagina() {
  return <TelaEdital />;
}
