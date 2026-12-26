import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";

import { Tela } from "@/components/tela";
import { examinarConfiguracao } from "@/servidor/conta/configuracao";

/**
 * Telas de conta. Montadas a cada pedido, porque a CSP daqui leva nonce (proxy.ts). Por isso o Next também
 * responde com no-store. Página nova nesta pasta entra na lista de proxy.ts.
 */
export default async function LayoutDaConta({ children }: { children: ReactNode }) {
  await connection();
  if (!examinarConfiguracao().configuracao) notFound();
  return <Tela>{children}</Tela>;
}
