"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { AvisoDeFalha } from "@/components/falha";
import { HorasDoDia, HorasEmPilha } from "@/components/horas";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { useExigir, useFoco, useSalvar, useVisto } from "@/lib/ganchos";
import { NOME_DO_DIA, tempo, type DiaDaSemana } from "@/lib/tempo";

const TITULO = "Quanto tempo você tem em cada dia?";
const ORDEM: DiaDaSemana[] = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"];

export const TelaHoras = () => <ComDados titulo={TITULO} caderno>{(dados) => <Horas dados={dados} />}</ComDados>;

function Horas({ dados }: { dados: Dados }) {
  const { respostas, responder, plano } = dados;
  const router = useRouter();
  const focar = useFoco();
  const { falha, ocupado, salvar } = useSalvar();
  const { visto, rever } = useVisto(respostas);
  // Vem de "Não cabe": já mostra as horas que resolvem, para a pessoa ajustar antes de aceitar.
  const mais = useSearchParams().get("mais");
  const sugestao = plano?.falta?.sugestoes.find((s) => String(s.aMaisPorSemana) === mais);
  const [minutos, setMinutos] = useState(sugestao?.minutosPorDia ?? respostas.minutosPorDia);
  const [tentou, setTentou] = useState(false);
  useExigir(respostas.prova !== null, "/conferir");
  const total = ORDEM.reduce((soma, dia) => soma + minutos[dia], 0);

  async function continuar() {
    if (!total) {
      setTentou(true);
      focar("mais-seg");
      return;
    }
    if (await salvar(responder({ minutosPorDia: minutos }, visto))) router.push(plano ? "/plano" : "/quanto-ja-sabe");
    else rever();
  }
  return (
    <Caderno
      passo={{ numero: 3, nome: "seu tempo" }}
      aba={plano ? "/plano" : undefined}
      cor="rosa"
      pe={<HorasEmPilha minutos={ORDEM.map((d) => minutos[d])} />}
      abertura={
        <>
          <Titulo>{TITULO}</Titulo>
          <p>Conte só o que dá para cumprir numa semana comum. Dia com zero vira folga.</p>
        </>
      }
    >
      {sugestao && (
        <Aviso>
          <p>Já somamos {tempo(sugestao.aMaisPorSemana)} por semana. Ajuste cada dia como preferir.</p>
        </Aviso>
      )}
      <ul className="linhas horas">
        {ORDEM.map((dia) => (
          <HorasDoDia key={dia} id={dia} dia={NOME_DO_DIA[dia]} minutos={minutos[dia]} aoMudar={(m) => setMinutos({ ...minutos, [dia]: m })} />
        ))}
      </ul>
      <button
        type="button"
        className="texto-acao"
        onClick={() => {
          const { seg } = minutos;
          setMinutos({ ...minutos, ter: seg, qua: seg, qui: seg, sex: seg });
          anunciar("Terça a sexta iguais a segunda.");
        }}
      >
        Repetir segunda até sexta
      </button>
      {tentou && !total && (
        <p className="erro-campo" role="alert">
          Ponha tempo em pelo menos um dia.
        </p>
      )}
      <AvisoDeFalha falha={falha} aoSalvar />
      {falha?.codigo === "versao_antiga" && (
        <button type="button" className="texto-acao" onClick={() => setMinutos(respostas.minutosPorDia)}>
          Usar as horas do outro aparelho
        </button>
      )}
      <div className="fixo linha">
        <p>
          <strong className="grande">{total ? tempo(total) : "0h"}</strong>
          <br />
          <span className="suave pequeno">por semana</span>
        </p>
        <Button ocupado={ocupado} onClick={() => void continuar()}>{plano ? "Refazer o plano" : "Continuar"}</Button>
      </div>
    </Caderno>
  );
}
