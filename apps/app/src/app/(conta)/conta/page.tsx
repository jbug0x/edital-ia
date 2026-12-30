import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { obterConta } from "@/servidor/conta/sessao";
import { TelaConta } from "@/telas/conta/conta";

import { LIMITES_DE_SENHA } from "../limites";

export const metadata: Metadata = { title: "Conta" };

export default async function Pagina() {
  const conta = await obterConta();
  if (!conta) redirect("/entrar?volta=/conta");
  return <TelaConta key={conta.id} email={conta.email} limites={LIMITES_DE_SENHA} />;
}
