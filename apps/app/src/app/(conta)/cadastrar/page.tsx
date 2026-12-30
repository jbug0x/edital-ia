import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Caderno } from "@/components/tela";
import { obterConta } from "@/servidor/conta/sessao";
import { avisoLocal } from "@/telas/conta/aviso-local";
import { TelaCadastrar } from "@/telas/conta/pedir-mensagem";

import { LIMITES_DE_SENHA } from "../limites";

export const metadata: Metadata = { title: "Criar conta" };

export default async function Pagina() {
  if (await obterConta()) redirect("/hoje");
  return (
    <Caderno guarda>
      <TelaCadastrar limites={LIMITES_DE_SENHA} aviso={avisoLocal()} />
    </Caderno>
  );
}
