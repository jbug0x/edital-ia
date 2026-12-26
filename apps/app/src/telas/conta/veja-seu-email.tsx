"use client";

import type { ReactNode } from "react";

import { Titulo } from "@/components/titulo";
import { useOutraTela } from "@/lib/ganchos";

const TITULO = "Veja seu e-mail";

/** A mesma tela para o cadastro e para "esqueci a senha", com ou sem conta: ela não pode dizer se o e-mail existe. */
export function VejaSeuEmail({ email, aviso, aoVoltar }: { email: string; aviso: ReactNode; aoVoltar: () => void }) {
  useOutraTela(TITULO);
  return (
    <>
      <div className="junto">
        <Titulo>{TITULO}</Titulo>
        <p>
          O próximo passo vai em uma mensagem para <strong className="quebra">{email}</strong>. Abra o link que está nela.
        </p>
      </div>
      {aviso}
      <section>
        <h2>Não chegou?</h2>
        <p>Espere alguns minutos, olhe no spam e confira se o endereço acima está certo.</p>
        <button type="button" className="texto-acao" onClick={aoVoltar}>
          Corrigir o e-mail ou pedir de novo
        </button>
      </section>
    </>
  );
}
