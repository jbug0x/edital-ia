"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { NOME_DO_APP } from "@edital/config";

import type { Respostas, Resultado } from "@/dados/tipos";
import { lerToken, SEM_INTERNET, type Falha } from "@/lib/conta";

/** Leva o foco a um elemento que só existe depois da próxima atualização da tela. */
export function useFoco() {
  const [alvo, setAlvo] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (alvo) document.getElementById(alvo.id)?.focus();
  }, [alvo]);
  return useCallback((id: string) => setAlvo({ id }), []);
}

/** Guarda por que a última gravação falhou, para a tela avisar, e se há alguma a caminho. */
export function useSalvar() {
  const [falha, setFalha] = useState<Falha | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const salvar = useCallback(async (gravacao: Promise<Resultado>) => {
    setOcupado(true);
    const { ok, falha: nova } = await gravacao;
    setOcupado(false);
    setFalha(ok ? null : (nova ?? SEM_INTERNET));
    return ok;
  }, []);
  return { falha, ocupado, salvar };
}

/**
 * As respostas que estavam na tela quando a pessoa começou a mexer. Se elas mudarem no meio, em outro aparelho, a
 * gravação é recusada com um aviso. Depois do aviso, `rever` aceita as de agora, e salvar de novo vale.
 */
export function useVisto(respostas: Respostas) {
  const [visto, setVisto] = useState<Respostas | null>(respostas);
  if (!visto) setVisto(respostas);
  return { visto: visto ?? respostas, rever: useCallback(() => setVisto(null), []) };
}

/** Manda para o passo que falta quando a pessoa abre um endereço fora de hora. */
export function useExigir(pode: boolean, destino: string) {
  const router = useRouter();
  useEffect(() => {
    if (!pode) router.replace(destino);
  }, [pode, destino, router]);
}

/** Para uma etapa que troca a tela sem trocar o endereço: o foco vai para o h1, e a aba muda de nome. */
export function useOutraTela(titulo: string) {
  useEffect(() => {
    const anterior = document.title;
    document.title = `${titulo} | ${NOME_DO_APP}`;
    document.getElementById("titulo")?.focus();
    return () => void (document.title = anterior);
  }, [titulo]);
}

/**
 * Tira o token do endereço assim que a página abre e o guarda só na memória. undefined: ainda não leu.
 * null: não há token que sirva. `vez` muda quando outro link é aberto na mesma aba, que não recarrega a página.
 */
export function useTokenDoLink() {
  const [lido, setLido] = useState<{ token: string | null; vez: number }>();
  useEffect(() => {
    const ler = () => {
      const token = lerToken(location.hash);
      if (location.hash) history.replaceState(null, "", location.pathname);
      // Sem token agora, fica o que já foi lido: no desenvolvimento, o React roda o efeito duas vezes.
      setLido((antes) => (token || !antes ? { token, vez: (antes?.vez ?? 0) + 1 } : antes));
    };
    ler();
    addEventListener("hashchange", ler);
    return () => removeEventListener("hashchange", ler);
  }, []);
  return lido;
}
