import type { Metadata } from "next";

import { idDoEndereco } from "@/lib/leitura";
import { TelaCargo } from "@/telas/cargo";

export const metadata: Metadata = { title: "Escolher o cargo" };

export default async function Pagina({ searchParams }: PageProps<"/cargo">) {
  const { edital } = await searchParams;
  return <TelaCargo edital={edital === "novo" ? edital : idDoEndereco(edital)} />;
}
