"use client";

import { useState } from "react";

import { Seta } from "@/components/sinais";
import type { Plano, Semana } from "@/dados/tipos";
import { tam } from "@/lib/capas";
import { useFoco } from "@/lib/ganchos";
import { minutosPorMateria } from "@/lib/progresso";
import { diaEMes, tempo } from "@/lib/tempo";
import { cn } from "@/lib/utils";

/** Até aqui, todas de uma vez. Com mais, aparecem as primeiras e um botão. */
const TODAS = 16;
const PRIMEIRAS = 10;

/** Que parte da prateleira o livro ocupa decide o que cabe escrito em pé. */
const LARGO = 0.115;
const ESTREITO = 0.055;

type Props = {
  plano: Plano;
  semanas: Semana[];
  /** A semana de hoje, para a marca. */
  atual?: number | undefined;
  /** Leva à semana. Sem ele, a estante é só para ver. */
  aoEscolher?: (semana: Semana) => void;
};

/** Até a prova: uma prateleira por semana, com os livros em pé. A largura de cada um é o tempo da matéria. */
export function Estante({ plano, semanas, atual, aoEscolher }: Props) {
  const [todas, setTodas] = useState(false);
  const focar = useFoco();
  const cabem = todas || semanas.length <= TODAS;
  const maior = Math.max(...semanas.map((s) => s.minutos));
  const { data } = plano.prova;
  return (
    <div className="estante-caixa">
      <ol className={cn("estante", tam(maior))}>
        {(cabem ? semanas : semanas.slice(0, PRIMEIRAS)).map((s) => (
          <SemanaEmPe key={s.numero} s={s} plano={plano} atual={s.numero === atual} aoEscolher={aoEscolher} />
        ))}
      </ol>
      {!cabem && (
        <button
          type="button"
          className="botao contorno"
          onClick={() => {
            setTodas(true);
            focar(`semana-${(semanas[PRIMEIRAS] as Semana).numero}`);
          }}
        >
          Mostrar todas as {semanas.length} semanas
        </button>
      )}
      <p className="fim-prova">
        <span>Prova</span> <b>{diaEMes(data)}</b>
      </p>
    </div>
  );
}

function SemanaEmPe({ s, plano, atual, aoEscolher }: { s: Semana; plano: Plano; atual: boolean; aoEscolher: Props["aoEscolher"] }) {
  const daSemana = minutosPorMateria(s.dias, plano.materias);
  const maior = Math.max(...plano.semanas.map((x) => x.minutos));
  const novos = s.dias.flatMap((d) => d.tarefas).filter((t) => t.tipo === "estudo" && !t.continuacao);
  const nome = `Semana ${s.numero}`;
  return (
    <li className={cn("semana", atual && "atual")}>
      <h3>
        {aoEscolher ? (
          <button type="button" id={`semana-${s.numero}`} onClick={() => aoEscolher(s)}>
            <span className="sr-only">Ver a </span>
            {nome}
          </button>
        ) : (
          <span>{nome}</span>
        )}
      </h3>
      <p className="quando">
        {diaEMes(s.de)} a {diaEMes(s.ate)}, {tempo(s.minutos)}
        {s.revisaoGeral && ", revisão geral"}
      </p>
      <ul className={cn("em-pe", tam(s.minutos))}>
        {daSemana.length === 0 && <li className="sr-only">Folga</li>}
        {daSemana.map(({ materia, minutos }) => (
          <li key={materia.id} className={cn("lombada", materia.capa, tam(minutos), s.revisaoGeral && "livreto")}>
            {minutos / maior >= LARGO && (
              <span className="nome-inteiro" aria-hidden="true">
                {materia.nome}
              </span>
            )}
            {minutos / maior >= ESTREITO && (
              <span className={minutos / maior >= LARGO ? "sigla-no-celular" : "so-sigla"} aria-hidden="true">
                {materia.sigla}
              </span>
            )}
            <span className="sr-only">
              {materia.nome}, {tempo(minutos)}
            </span>
          </li>
        ))}
      </ul>
      {novos.length > 0 && (
        <details>
          <summary>
            <span>
              {novos.length} <span className="so-largo">{novos.length === 1 ? "assunto" : "assuntos"}</span> {novos.length === 1 ? "novo" : "novos"}
            </span>
            <span className="sr-only"> na semana {s.numero}</span>
            <Seta />
          </summary>
          <ul>
            {novos.map((t) => (
              <li key={t.id}>{t.assunto}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}
