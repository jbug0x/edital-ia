import type { Metadata } from "next";

import { TelaCargo } from "@/telas/cargo";

export const metadata: Metadata = { title: "Escolher o cargo" };

export default function Pagina() {
  return <TelaCargo />;
}
