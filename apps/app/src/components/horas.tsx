"use client";

import { tempo } from "@/lib/tempo";

const PASSO = 30;
const MAXIMO = 720;

type Props = { id: string; dia: string; minutos: number; aoMudar: (minutos: number) => void };

/** Menos e mais, de 30 em 30 minutos, de folga a 12 horas. */
export function HorasDoDia({ id, dia, minutos, aoMudar }: Props) {
  const mexer = (quanto: number) => aoMudar(Math.min(MAXIMO, Math.max(0, minutos + quanto)));
  return (
    <li className="linha">
      <span id={`dia-${id}`}>{dia}</span>
      <div className="passo-hora" role="group" aria-labelledby={`dia-${id}`}>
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
