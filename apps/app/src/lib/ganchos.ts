"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import type { Resultado } from "@/dados/tipos";

/** Leva o foco a um elemento que só existe depois da próxima atualização da tela. */
export function useFoco() {
  const [alvo, setAlvo] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (alvo) document.getElementById(alvo.id)?.focus();
  }, [alvo]);
  return useCallback((id: string) => setAlvo({ id }), []);
}

/** Guarda se a última gravação falhou, para a tela avisar. */
export function useSalvar() {
  const [falhou, setFalhou] = useState(false);
  const salvar = useCallback(async (gravacao: Promise<Resultado>) => {
    const { ok } = await gravacao;
    setFalhou(!ok);
    return ok;
  }, []);
  return { falhou, salvar };
}

/** Manda para o passo que falta quando a pessoa abre um endereço fora de hora. */
export function useExigir(pode: boolean, destino: string) {
  const router = useRouter();
  useEffect(() => {
    if (!pode) router.replace(destino);
  }, [pode, destino, router]);
}
