"use client";

import { createContext, useContext } from "react";

import type { EstadoDosDados } from "./tipos";

export const ContextoDeDados = createContext<EstadoDosDados | null>(null);

export function useEstadoDosDados(): EstadoDosDados {
  const estado = useContext(ContextoDeDados);
  if (!estado) throw new Error("A tela precisa estar dentro de <ProvedorDeDados>");
  return estado;
}
