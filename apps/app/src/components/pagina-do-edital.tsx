"use client";

import { useId, useRef } from "react";

import { Trecho } from "@/components/sinais";
import type { PaginaCitada } from "@/dados/tipos";

const ZOOM = { minimo: 0.5, maximo: 3, passo: 0.25 };

/** De onde o dado saiu: o trecho da página, que abre inteira, com zoom. Sem a imagem, só o número e o texto. */
export function PaginaDoEdital({ pagina }: { pagina: PaginaCitada }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const folha = useRef<HTMLDivElement>(null);
  const zoom = useRef(1);
  const idDoTitulo = useId();

  if (!pagina.imagem) {
    return (
      <div className="junto">
        <p className="pequeno suave">No edital, página {pagina.numero}:</p>
        <Trecho>{pagina.trecho}</Trecho>
        <p className="pequeno suave">A imagem foi apagada depois de 7 dias. Abra a página {pagina.numero} no seu PDF.</p>
      </div>
    );
  }

  const ampliar = (sentido: 1 | -1) => {
    zoom.current = Math.min(ZOOM.maximo, Math.max(ZOOM.minimo, zoom.current + sentido * ZOOM.passo));
    folha.current?.style.setProperty("--zoom", String(zoom.current));
  };
  return (
    <div>
      <figure className="papel">
        <figcaption>Página {pagina.numero} do edital</figcaption>
        <div role="img" aria-label={`Trecho marcado: ${pagina.trecho}`}>
          {pagina.imagem.recorte}
        </div>
      </figure>
      <button type="button" className="texto-acao" onClick={() => dialogo.current?.showModal()}>
        Ver a página {pagina.numero} inteira
      </button>
      <dialog ref={dialogo} aria-labelledby={idDoTitulo}>
        <div className="dialogo-topo">
          <h2 id={idDoTitulo}>Página {pagina.numero}</h2>
          <div className="passo-hora">
            <button type="button" aria-label="Diminuir" onClick={() => ampliar(-1)}>
              −
            </button>
            <button type="button" aria-label="Aumentar" onClick={() => ampliar(1)}>
              +
            </button>
            <button type="button" className="botao contorno" onClick={() => dialogo.current?.close()}>
              Fechar
            </button>
          </div>
        </div>
        <div ref={folha} className="rolar" tabIndex={0} role="region" aria-label={`Imagem da página ${pagina.numero}`}>
          {pagina.imagem.inteira}
        </div>
      </dialog>
    </div>
  );
}
