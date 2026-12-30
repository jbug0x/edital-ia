import type { Metadata } from "next";

import { idDoEndereco } from "@/lib/leitura";
import { TelaLendo } from "@/telas/lendo";

export const metadata: Metadata = { title: "Leitura do edital" };

export default async function Pagina({ searchParams }: PageProps<"/lendo">) {
  return <TelaLendo edital={idDoEndereco((await searchParams)["edital"])} />;
}
