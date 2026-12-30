"use client";

import { useLayoutEffect, useRef } from "react";

/** Passa disto e o texto quebra em linhas, em vez de encolher. */
const MAXIMO = 46;
const LARGURA = { menor: 54, maior: 150 };

/** A letra estica ou aperta até o texto ocupar a linha inteira. */
function ajustar(el: HTMLElement) {
  el.style.fontSize = "";
  el.style.fontStretch = "";
  // No celular o CSS deixa quebrar, e não há o que ajustar.
  if (getComputedStyle(el).whiteSpace !== "nowrap") return;
  const passa = () => el.scrollWidth > el.clientWidth;
  el.style.fontStretch = `${LARGURA.menor}%`;
  let corpo = parseFloat(getComputedStyle(el).fontSize);
  while (passa() && corpo > 20) el.style.fontSize = `${(corpo *= 0.94)}px`;
  let { menor, maior } = LARGURA;
  for (let i = 0; i < 6; i++) {
    const meio = (menor + maior) / 2;
    el.style.fontStretch = `${meio}%`;
    if (passa()) maior = meio;
    else menor = meio;
  }
  el.style.fontStretch = `${menor}%`;
}

/** Um título curto que ocupa a lombada de ponta a ponta. Sem JavaScript, fica no tamanho do CSS. */
export function Cabe({ children }: { children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const curto = children.length <= MAXIMO;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !curto) return;
    let largura = 0;
    const conferir = () => {
      if (el.clientWidth === largura) return;
      largura = el.clientWidth;
      ajustar(el);
    };
    const observador = new ResizeObserver(conferir);
    observador.observe(el);
    void document.fonts.ready.then(() => el.isConnected && ajustar(el));
    return () => observador.disconnect();
  }, [children, curto]);
  return (
    <span ref={ref} className={curto ? "cabe" : undefined}>
      {children}
    </span>
  );
}
