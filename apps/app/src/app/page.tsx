import type { Metadata } from "next";
import { connection } from "next/server";

import { NOME_DO_APP } from "@edital/config";

import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { exemploLigado } from "@/dados/modo-exemplo";
import { examinarConfiguracao } from "@/servidor/conta/configuracao";

const DESCRICAO = "Transforma o PDF do edital do seu concurso em um plano de estudo até o dia da prova.";

export const metadata: Metadata = { description: DESCRICAO };

export default async function Inicio() {
  // A configuração das contas só existe com o servidor no ar, e não no build.
  await connection();
  const contasLigadas = Boolean(examinarConfiguracao().configuracao);
  // A condição do build vem primeiro para o exemplo, que é fictício, ficar fora do pacote de produção.
  if (process.env.NODE_ENV === "development" && exemploLigado()) {
    const { InicioCompleto } = await import("@/telas/inicio");
    return <InicioCompleto entrar={contasLigadas} />;
  }
  return (
    <Tela larga entrar={contasLigadas}>
      <section className="abre">
        <div className="abre-texto">
          <Titulo>{NOME_DO_APP}</Titulo>
          <p className="lead">{DESCRICAO}</p>
          <p className="suave">O site ainda está em construção. Por enquanto, não dá para enviar um edital.</p>
        </div>
      </section>
    </Tela>
  );
}
