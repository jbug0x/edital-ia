import type { Metadata } from "next";

import { TelaNaoCabe } from "@/telas/nao-cabe";

export const metadata: Metadata = { title: "Não cabe tudo" };

export default function Pagina() {
  return <TelaNaoCabe />;
}
