import type { Metadata } from "next";

import { TelaQuantoJaSabe } from "@/telas/quanto-ja-sabe";

export const metadata: Metadata = { title: "O que você já sabe" };

export default function Pagina() {
  return <TelaQuantoJaSabe />;
}
