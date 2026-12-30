"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Aviso } from "@/components/aviso";
import { Campo, lerCampo } from "@/components/campo";
import { AvisoDeFalha } from "@/components/falha";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { EditaisDaConta, Resultado } from "@/dados/tipos";
import { useFoco, useSalvar } from "@/lib/ganchos";
import { LIMITES } from "@/lib/limites";
import { limparTexto } from "@/lib/texto";

const PASSO = { numero: 1, nome: "edital" } as const;

type Props = {
  cargo?: string | null;
  orgao?: string | null;
  rotulo: string;
  gravar: (cargo: string, orgao: string | null) => Promise<Resultado>;
};

function FormularioDoCargo({ cargo, orgao, rotulo, gravar }: Props) {
  const router = useRouter();
  const focar = useFoco();
  const { falha, ocupado, salvar } = useSalvar();
  const [erro, setErro] = useState<string>();

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const [novoCargo, novoOrgao] = ["cargo", "orgao"].map((nome) => limparTexto(lerCampo(evento.currentTarget, nome))) as [string, string];
    setErro(novoCargo ? undefined : "Escreva o nome do cargo.");
    if (!novoCargo) return focar("cargo");
    if (await salvar(gravar(novoCargo, novoOrgao || null))) router.push("/conferir");
  }
  return (
    <form onSubmit={(e) => void enviar(e)} noValidate className="pilha-de-blocos">
      <Campo id="cargo" rotulo="Nome do cargo" maxLength={LIMITES.letras} defaultValue={cargo ?? ""} erro={erro} />
      <Campo id="orgao" rotulo="Órgão do concurso, se quiser" maxLength={LIMITES.letras} defaultValue={orgao ?? ""} />
      <AvisoDeFalha falha={falha} aoSalvar />
      <Button type="submit" ocupado={ocupado}>
        {rotulo}
      </Button>
    </form>
  );
}

/** Enquanto o site não tira os dados do PDF, a pessoa digita o que está no edital. */
export const DigitarEdital = ({ conta, gravar }: { conta: EditaisDaConta } & Pick<Props, "gravar">) => (
  <Caderno
    passo={PASSO}
    abertura={
      <>
        <Titulo>Digite os dados do edital</Titulo>
        <p>Com o edital aberto ao lado, comece pelo cargo. Depois vêm a data da prova e as matérias.</p>
      </>
    }
  >
    <Aviso>
      <p>{conta.pdf.ligado ? "O site ainda não separa os dados do PDF." : "O site ainda não lê o PDF."} Por enquanto, quem passa os dados do edital para cá é você.</p>
    </Aviso>
    <FormularioDoCargo rotulo="Continuar" gravar={gravar} />
  </Caderno>
);

export const CorrigirCargo = ({ conta, cargo, orgao }: { conta: EditaisDaConta } & Pick<Props, "cargo" | "orgao">) => (
  <Caderno passo={PASSO} abertura={<Titulo>Corrija o cargo ou o órgão</Titulo>}>
    <FormularioDoCargo cargo={cargo ?? null} orgao={orgao ?? null} rotulo="Salvar" gravar={conta.renomear} />
  </Caderno>
);
