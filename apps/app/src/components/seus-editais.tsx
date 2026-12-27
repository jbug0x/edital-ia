"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Aviso } from "@/components/aviso";
import { AvisoDeFalha } from "@/components/falha";
import { Button } from "@/components/ui/button";
import type { EditaisDaConta, EditalNaLista, Resultado } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { useFoco, useSalvar } from "@/lib/ganchos";
import { dataInteira } from "@/lib/tempo";

const nomeDo = (e: EditalNaLista) => [e.cargo, e.orgao].filter(Boolean).join(", ") || "Edital sem nome";

/** Os editais da conta: abrir outro, começar um novo e apagar. */
export function SeusEditais({ conta }: { conta: EditaisDaConta }) {
  const router = useRouter();
  const focar = useFoco();
  const { falha, ocupado, salvar } = useSalvar();
  const [apagando, setApagando] = useState<string | null>(null);

  async function abrir(e: EditalNaLista) {
    if (await salvar(conta.abrir(e.id))) router.push(e.inicio ? "/hoje" : "/conferir");
  }
  async function apagar(e: EditalNaLista) {
    const resultado: Promise<Resultado> = conta.apagar(e.id);
    if (!(await salvar(resultado))) return;
    setApagando(null);
    anunciar(`${nomeDo(e)}, apagado.`);
    // Apagar o que estava aberto troca a tela inteira: espera ela aparecer.
    setTimeout(() => document.getElementById("titulo")?.focus());
  }
  return (
    <section className="pilha">
      <h2>Seus editais</h2>
      <AvisoDeFalha falha={falha} aoSalvar />
      <ul className="linhas">
        {conta.lista.map((e) => (
          <li key={e.id} className="junto">
            <p className="quebra">
              <strong>{nomeDo(e)}</strong>
              <br />
              <span className="suave pequeno">
                {[e.prova ? `Prova em ${dataInteira(e.prova)}` : "Sem data da prova", !e.inicio && "Plano ainda não montado", e.id === conta.aberto && "Aberto agora"]
                  .filter(Boolean)
                  .join(". ")}
              </span>
            </p>
            {apagando === e.id ? (
              <Aviso tipo="atencao" id="confirmar-apagar">
                <p>Apagar este edital? O plano e o que você marcou como feito somem, sem volta.</p>
                <div className="acoes">
                  <Button variante="contorno" ocupado={ocupado} onClick={() => void apagar(e)}>
                    Apagar para sempre
                  </Button>
                  <button
                    type="button"
                    className="texto-acao"
                    onClick={() => {
                      setApagando(null);
                      focar(`apagar-${e.id}`);
                    }}
                  >
                    Não apagar
                  </button>
                </div>
              </Aviso>
            ) : (
              <div className="acoes">
                {e.id !== conta.aberto && (
                  <button type="button" className="texto-acao" onClick={() => void abrir(e)}>
                    Abrir<span className="sr-only"> {nomeDo(e)}</span>
                  </button>
                )}
                <button
                  type="button"
                  id={`apagar-${e.id}`}
                  className="texto-acao"
                  onClick={() => {
                    setApagando(e.id);
                    focar("confirmar-apagar");
                  }}
                >
                  Apagar<span className="sr-only"> {nomeDo(e)}</span>
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p>
        <Link className="texto-acao" href="/enviar">
          Começar outro edital
        </Link>
      </p>
    </section>
  );
}
