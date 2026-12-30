import type { Metadata } from "next";
import { connection } from "next/server";

import { NOME_DO_APP } from "@edital/config";

import { LinkComRecarga } from "@/components/link-com-recarga";
import { Palco } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import { exemploLigado } from "@/dados/modo-exemplo";
import { examinarConfiguracao } from "@/servidor/conta/configuracao";
import { envioParaAsTelas } from "@/servidor/editais/pasta";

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
    <Palco entrar={contasLigadas}>
      <Titulo>{NOME_DO_APP}</Titulo>
      <p className="frase">{DESCRICAO}</p>
      <p className="suave">
        {contasLigadas && envioParaAsTelas().ligado
          ? "O site ainda está em construção. Ele já lê o PDF, mas ainda não separa as matérias e as datas."
          : "O site ainda está em construção e não lê o PDF."}{" "}
        {contasLigadas ? "Por enquanto, você cria uma conta e digita os dados do edital." : "Por enquanto, não dá para enviar um edital."}
      </p>
      {contasLigadas && (
        <Button asChild>
          <LinkComRecarga href="/cadastrar">Criar conta</LinkComRecarga>
        </Button>
      )}
    </Palco>
  );
}
