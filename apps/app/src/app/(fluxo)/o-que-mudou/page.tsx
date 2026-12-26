import type { Metadata } from "next";

import { TelaMudou } from "@/telas/o-que-mudou";

export const metadata: Metadata = { title: "O que mudou" };

export default function Pagina() {
  return <TelaMudou />;
}
