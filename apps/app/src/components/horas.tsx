"use client";

import { tam } from "@/lib/capas";
import { tempo } from "@/lib/tempo";
import { cn } from "@/lib/utils";

const PASSO = 30;
const MAXIMO = 720;

type Props = { id: string; dia: string; minutos: number; aoMudar: (minutos: number) => void };

/** Menos e mais, de 30 em 30 minutos, de folga a 12 horas. */
export function HorasDoDia({ id, dia, minutos, aoMudar }: Props) {
  const mexer = (quanto: number) => aoMudar(Math.min(MAXIMO, Math.max(0, minutos + quanto)));
  return (
    <li className="linha">
      <span id={`dia-${id}`}>{dia}</span>
      <div className="mais-menos" role="group" aria-labelledby={`dia-${id}`}>
        <button type="button" aria-label={`Tirar 30 minutos de ${dia}`} onClick={() => mexer(-PASSO)}>
          −
        </button>
        <output>{minutos ? tempo(minutos) : "Folga"}</output>
        <button type="button" id={`mais-${id}`} aria-label={`Pôr 30 minutos em ${dia}`} onClick={() => mexer(PASSO)}>
          +
        </button>
      </div>
    </li>
  );
}

/** A semana crescendo enquanto a pessoa escolhe: um livro por hora, e um fino para a meia hora. Os números estão na lista ao lado. */
export const HorasEmPilha = ({ minutos }: { minutos: number[] }) => (
  <div aria-hidden="true">
    <div className="horas-em-pilha">
      {minutos.map((m, dia) => (
        <div key={dia}>
          {m % 60 > 0 && <i className={cn("livro", tam(m % 60))} />}
          {Array.from({ length: Math.floor(m / 60) }, (_, i) => (
            <i key={i} className={cn("livro", tam(60))} />
          ))}
        </div>
      ))}
    </div>
    <p className="dias-da-pilha">
      {["seg", "ter", "qua", "qui", "sex", "sáb", "dom"].map((d) => (
        <span key={d}>{d}</span>
      ))}
    </p>
  </div>
);
