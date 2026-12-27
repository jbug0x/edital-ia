"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { lerCampo } from "@/components/campo";
import { ComDados } from "@/components/com-dados";
import { AvisoDeFalha } from "@/components/falha";
import { CampoNivel, NIVEIS } from "@/components/nivel";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, Respostas } from "@/dados/tipos";
import { useExigir, useSalvar, useVisto } from "@/lib/ganchos";

const TITULO = "Quanto você já sabe de cada matéria?";

export const TelaQuantoJaSabe = () => <ComDados titulo={TITULO}>{(dados) => <QuantoJaSabe dados={dados} />}</ComDados>;

function QuantoJaSabe({ dados }: { dados: Dados }) {
  const { respostas, responder, montarPlano, plano } = dados;
  const router = useRouter();
  const { falha, ocupado, salvar } = useSalvar();
  const { visto, rever } = useVisto(respostas);
  /** Muda para o formulário recomeçar com o que está guardado. */
  const [vez, setVez] = useState(0);
  useExigir(Object.values(respostas.minutosPorDia).some(Boolean), "/horas");

  async function montar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const niveis: Respostas["niveis"] = {};
    for (const { id } of respostas.materias) {
      const nivel = NIVEIS.find((n) => n === lerCampo(evento.currentTarget, id));
      if (nivel) niveis[id] = nivel;
    }
    if (!(await salvar(responder({ niveis }, visto)))) return rever();
    if (await salvar(montarPlano())) router.push(plano ? "/plano" : "/plano-pronto");
  }
  return (
    <Tela passo={{ numero: 3, nome: "o que já sabe" }} aba={plano ? "/plano" : undefined}>
      <div className="junto">
        <Titulo>{TITULO}</Titulo>
        <p>
          Vai mais tempo para o que você conhece menos. Não há resposta certa, e dá para mudar depois. O que ficar em branco conta como “nunca
          estudei”.
        </p>
      </div>
      <form key={vez} onSubmit={(e) => void montar(e)} className="pilha">
        <div className="dominios">
          {respostas.materias.map((m) => (
            <CampoNivel key={m.id} materia={m.id} nome={m.nome} inicial={respostas.niveis[m.id]} />
          ))}
        </div>
        <AvisoDeFalha falha={falha} aoSalvar />
        {falha?.codigo === "versao_antiga" && (
          <button type="button" className="texto-acao" onClick={() => setVez(vez + 1)}>
            Usar as respostas do outro aparelho
          </button>
        )}
        <Button type="submit" largo ocupado={ocupado}>
          {plano ? "Refazer o plano" : "Montar meu plano"}
        </Button>
      </form>
    </Tela>
  );
}
