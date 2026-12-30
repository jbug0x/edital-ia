import type { Metadata } from "next";

import { Caderno } from "@/components/tela";
import { TelaRedefinir } from "@/telas/conta/abrir-link";

import { LIMITES_DE_SENHA } from "../limites";

export const metadata: Metadata = { title: "Nova senha" };

export default function Pagina() {
  return (
    <Caderno guarda>
      <TelaRedefinir limites={LIMITES_DE_SENHA} />
    </Caderno>
  );
}
