import type { Metadata } from "next";

import { Caderno } from "@/components/tela";
import { avisoLocal } from "@/telas/conta/aviso-local";
import { TelaEsqueci } from "@/telas/conta/pedir-mensagem";

export const metadata: Metadata = { title: "Esqueci a senha" };

export default function Pagina() {
  return (
    <Caderno guarda>
      <TelaEsqueci aviso={avisoLocal()} />
    </Caderno>
  );
}
