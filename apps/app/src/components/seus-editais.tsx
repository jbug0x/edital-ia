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
import { etapaDe, nomeDoPdf, type EtapaNaLista } from "@/lib/leitura";
import { dataInteira } from "@/lib/tempo";

const nomeDo = (e: EditalNaLista) => (etapaDe(e) ? nomeDoPdf(e) : [e.cargo, e.orgao].filter(Boolean).join(", ") || "Edital sem nome");

/** O PDF de que ninguém passou os dados ainda: em que pé está e o próximo passo. */
const DO_PDF: Record<EtapaNaLista, { situacao: string; acao: string; tela: "/lendo" | "/cargo"; apagar: [string, string, string] }> = {
  fila: { situacao: "Na fila para ser lido", acao: "Ver a leitura", tela: "/lendo", apagar: ["Cancelar", "Cancelar a leitura? O PDF é apagado.", "Sim, cancelar"] },
  lendo: { situacao: "Sendo lido agora", acao: "Ver a leitura", tela: "/lendo", apagar: ["Cancelar", "Cancelar a leitura? O PDF é apagado.", "Sim, cancelar"] },
  lida: { situacao: "Lido. Falta passar os dados", acao: "Digitar os dados", tela: "/cargo", apagar: ["Apagar", "Apagar este edital? O texto que lemos some, sem volta.", "Apagar para sempre"] },
  falhou: { situacao: "Não deu para ler", acao: "Ver o que fazer", tela: "/lendo", apagar: ["Apagar", "Apagar este edital da sua lista?", "Apagar"] },
};
const COMUM = ["Apagar", "Apagar este edital? O plano e o que você marcou como feito somem, sem volta.", "Apagar para sempre"] as const;

/** O que está escrito embaixo do nome. */
function dizerSituacao(e: EditalNaLista, aberto: string | null) {
  const etapa = etapaDe(e);
  if (etapa) return DO_PDF[etapa].situacao;
  return [e.prova ? `Prova em ${dataInteira(e.prova)}` : "Sem data da prova", !e.inicio && "Plano ainda não montado", e.id === aberto && "Aberto agora"].filter(Boolean).join(". ");
}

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
    anunciar(`${nomeDo(e)}, ${etapaDe(e) === "fila" || etapaDe(e) === "lendo" ? "leitura cancelada" : "apagado"}.`);
    // Apagar o que estava aberto troca a tela inteira: espera ela aparecer.
    setTimeout(() => document.getElementById("titulo")?.focus());
  }
  return (
    <section>
      <h2>Seus editais</h2>
      <AvisoDeFalha falha={falha} aoSalvar />
      <ul className="linhas">
        {conta.lista.map((e) => {
          const etapa = etapaDe(e);
          const doPdf = etapa && DO_PDF[etapa];
          const [apagarOu, pergunta, confirmar] = doPdf ? doPdf.apagar : COMUM;
          return (
            <li key={e.id} className="junto">
              <p className="quebra">
                <strong>{nomeDo(e)}</strong>
                <br />
                <span className="suave pequeno">
                  {dizerSituacao(e, conta.aberto)}
                </span>
              </p>
              {apagando === e.id ? (
                <Aviso tipo="atencao" id="confirmar-apagar">
                  <p>{pergunta}</p>
                  <div className="acoes">
                    <Button variante="contorno" ocupado={ocupado} onClick={() => void apagar(e)}>
                      {confirmar}
                    </Button>
                    <button
                      type="button"
                      className="texto-acao"
                      onClick={() => {
                        setApagando(null);
                        focar(`apagar-${e.id}`);
                      }}
                    >
                      Não {apagarOu.toLowerCase()}
                    </button>
                  </div>
                </Aviso>
              ) : (
                <div className="acoes">
                  {doPdf && (
                    <Link className="texto-acao" href={`${doPdf.tela}?edital=${e.id}`}>
                      {doPdf.acao}<span className="sr-only"> {nomeDo(e)}</span>
                    </Link>
                  )}
                  {!doPdf && e.id !== conta.aberto && (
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
                    {apagarOu}<span className="sr-only"> {nomeDo(e)}</span>
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p>
        <Link className="texto-acao" href="/enviar">
          Começar outro edital
        </Link>
      </p>
    </section>
  );
}
