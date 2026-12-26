import type { Metadata } from "next";

import { TelaConfirmar } from "@/telas/conta/abrir-link";

export const metadata: Metadata = { title: "Confirmar e-mail" };

export default function Pagina() {
  return <TelaConfirmar />;
}
