import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { exemploLigado } from "@/dados/modo-exemplo";
import { ProvedorDeDados } from "@/dados/provedor";
import { CABECALHO_DO_CAMINHO, paraEntrar } from "@/lib/conta";
import { examinarConfiguracao } from "@/servidor/conta/configuracao";
import { obterConta } from "@/servidor/conta/sessao";
import { envioParaAsTelas } from "@/servidor/editais/pasta";

/**
 * Quem entrou usa os dados da conta. Quem não entrou vê o exemplo fictício, se estiver ligado, ou vai entrar.
 * Nada da pessoa sai daqui: as telas pedem à API, que confere a sessão a cada pedido.
 */
export default async function LayoutDoFluxo({ children }: { children: ReactNode }) {
  await connection();
  const contasLigadas = Boolean(examinarConfiguracao().configuracao);
  if (contasLigadas && (await obterConta())) return <ProvedorDeDados daConta={envioParaAsTelas()}>{children}</ProvedorDeDados>;
  if (exemploLigado()) return <ProvedorDeDados daConta={null}>{children}</ProvedorDeDados>;
  if (!contasLigadas) notFound();
  redirect(paraEntrar((await headers()).get(CABECALHO_DO_CAMINHO) ?? undefined));
}
