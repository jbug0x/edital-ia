"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { lerCampo } from "@/components/campo";
import type { Prova } from "@/dados/tipos";
import { lerData } from "@/lib/data-da-prova";
import type { DataISO } from "@/lib/tempo";

const CAMPOS = [
  ["dia", "Dia", 2],
  ["mes", "Mês", 2],
  ["ano", "Ano", 4],
] as const;

type Props = {
  legenda: string;
  inicial: DataISO | null;
  estimativa: boolean;
  hoje: DataISO;
  aoUsar: (prova: Prova) => void;
};

/** Dia, mês e ano em três campos, e a caixa "É uma estimativa minha". */
export function CampoData({ legenda, inicial, estimativa, hoje, aoUsar }: Props) {
  const [erro, setErro] = useState<string>();
  const [ano, mes, dia] = (inicial ?? "--").split("-");
  const valores = { dia, mes, ano };

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const f = evento.currentTarget;
    const lida = lerData({ dia: lerCampo(f, "dia"), mes: lerCampo(f, "mes"), ano: lerCampo(f, "ano") }, hoje);
    if ("erro" in lida) {
      setErro(lida.erro);
      f.querySelector<HTMLInputElement>("#data-dia")?.focus();
      return;
    }
    aoUsar({ data: lida.data, estimativa: lerCampo(f, "estimativa") === "on" });
  }

  return (
    <form onSubmit={enviar} noValidate className="pilha-de-blocos">
      <fieldset className="campo" data-erro={erro ? "" : undefined}>
        <legend>{legenda}</legend>
        <p className="dica" id="data-dica">
          Por exemplo, 25 4 2027
        </p>
        <div className="data-campos">
          {CAMPOS.map(([nome, rotulo, tamanho]) => (
            <div key={nome}>
              <label htmlFor={`data-${nome}`}>{rotulo}</label>
              <input
                id={`data-${nome}`}
                name={nome}
                defaultValue={valores[nome]}
                inputMode="numeric"
                maxLength={tamanho}
                autoComplete="off"
                data-ano={nome === "ano" ? "" : undefined}
                aria-describedby={erro ? "data-dica data-erro" : "data-dica"}
                aria-invalid={erro ? true : undefined}
              />
            </div>
          ))}
        </div>
        {erro && (
          <p className="erro-campo" id="data-erro">
            {erro}
          </p>
        )}
      </fieldset>
      <label className="escolha">
        <input type="checkbox" name="estimativa" defaultChecked={estimativa} />
        <span>
          É uma estimativa minha
          <br />
          <span className="suave pequeno">Fica marcada assim no plano, até sair a data oficial.</span>
        </span>
      </label>
      <Button type="submit">Usar esta data</Button>
    </form>
  );
}
