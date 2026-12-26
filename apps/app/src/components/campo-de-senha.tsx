"use client";

import { useState } from "react";

import { dizerTamanho, tamanhoErrado, type LimitesDeSenha } from "@/lib/senha";

type Props = {
  id: string;
  rotulo: string;
  erro?: string | undefined;
  /** Só para senha nova: mostra a dica e conta os caracteres. */
  limites?: LimitesDeSenha;
};

export function CampoDeSenha({ id, rotulo, erro, limites }: Props) {
  const [visivel, setVisivel] = useState(false);
  const [digitada, setDigitada] = useState("");
  const descricao = [erro && `${id}-erro`, limites && `${id}-dica`].filter(Boolean).join(" ");
  return (
    <div className="campo" data-erro={erro ? "" : undefined}>
      <label htmlFor={id}>{rotulo}</label>
      {limites && (
        <p className="dica" id={`${id}-dica`}>
          Pelo menos {limites.minimo} caracteres. Uma frase só sua, com espaços, é fácil de lembrar.
        </p>
      )}
      <div className="campo-senha">
        <input
          id={id}
          name={id}
          type={visivel ? "text" : "password"}
          autoComplete={limites ? "new-password" : "current-password"}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={erro ? true : undefined}
          aria-describedby={descricao || undefined}
          onChange={limites && ((e) => setDigitada(e.target.value))}
        />
        <button type="button" className="botao contorno" aria-controls={id} onClick={() => setVisivel(!visivel)}>
          <span>
            {visivel ? "Ocultar" : "Mostrar"}
            <span className="sr-only"> {rotulo.toLowerCase()}</span>
          </span>
        </button>
      </div>
      {limites && digitada && <p className="dica num">{dizerTamanho(digitada, limites)}</p>}
      {/* A cada letra seria falar demais: o leitor de tela ouve só quando o tamanho passa a servir. */}
      {limites && (
        <p className="sr-only" role="status">
          {digitada && !tamanhoErrado(digitada, limites) ? "Tamanho suficiente" : ""}
        </p>
      )}
      {erro && (
        <p className="erro-campo" id={`${id}-erro`}>
          {erro}
        </p>
      )}
    </div>
  );
}
