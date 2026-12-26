import type { ReactNode } from "react";

import { Bolha, Capsula } from "@/components/sinais";
import type { Tarefa } from "@/dados/tipos";
import { ehRevisao } from "@/lib/progresso";
import { quandoEstudou, tempo, type DataISO } from "@/lib/tempo";

/** "Assunto novo", "Continuação", "Revisão geral" ou "Revisão. Você estudou ontem". */
export function dizerTipo(t: Tarefa, dia: DataISO): string {
  if (t.tipo === "revisao_geral") return "Revisão geral";
  if (t.tipo === "revisao") return t.estudadoEm ? `Revisão. Você estudou ${quandoEstudou(t.estudadoEm, dia)}` : "Revisão";
  return t.continuacao ? "Continuação" : "Assunto novo";
}

type Props = { tarefa: Tarefa; detalhe: string; feita?: boolean; children?: ReactNode };

export function LinhaDeTarefa({ tarefa, detalhe, feita = false, children }: Props) {
  return (
    <li>
      <div>
        <strong>{tarefa.assunto}</strong>
        <p className="suave pequeno">{detalhe}</p>
        {children}
      </div>
      <Capsula minutos={tarefa.minutos} revisao={ehRevisao(tarefa)} feita={feita} />
    </li>
  );
}

export function LinhaFeita({ tarefa, aoDesfazer }: { tarefa: Tarefa; aoDesfazer: () => void }) {
  return (
    <li>
      <Bolha cheia mini />
      <div>
        <p>
          {tarefa.assunto}, {tempo(tarefa.minutos)}
        </p>
      </div>
      <button type="button" className="texto-acao" onClick={aoDesfazer}>
        Desfazer<span className="sr-only">: {tarefa.assunto}</span>
      </button>
    </li>
  );
}
