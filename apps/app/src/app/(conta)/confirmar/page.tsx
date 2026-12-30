import type { Metadata } from "next";

import { Caderno } from "@/components/tela";
import { TelaConfirmar } from "@/telas/conta/abrir-link";

export const metadata: Metadata = { title: "Confirmar e-mail" };

export default function Pagina() {
  return (
    <Caderno guarda>
      <TelaConfirmar />
    </Caderno>
  );
}
