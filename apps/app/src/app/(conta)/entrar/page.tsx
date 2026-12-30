import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Caderno } from "@/components/tela";
import { destinoSeguro } from "@/lib/conta";
import { obterConta } from "@/servidor/conta/sessao";
import { TelaEntrar } from "@/telas/conta/entrar";

export const metadata: Metadata = { title: "Entrar" };

export default async function Pagina({ searchParams }: PageProps<"/entrar">) {
  const destino = destinoSeguro((await searchParams)["volta"]);
  if (await obterConta()) redirect(destino);
  return (
    <Caderno guarda>
      <TelaEntrar destino={destino} />
    </Caderno>
  );
}
