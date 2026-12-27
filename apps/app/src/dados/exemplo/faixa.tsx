import Link from "next/link";
import { usePathname } from "next/navigation";

import { porExtenso, type DataISO } from "@/lib/tempo";

import { ESTADOS, type NomeDoEstado } from "./estados";

const estados = Object.entries(ESTADOS) as [NomeDoEstado, (typeof ESTADOS)[NomeDoEstado]][];

type Props = {
  estado: NomeDoEstado | null;
  hoje: DataISO | null;
  aoAvancar: (dias: number) => void;
  aoPreencher: () => void;
  aoRecomecar: () => void;
};

/** Em toda tela do modo de exemplo, uma linha: diz que nada aqui é real. Aberta, passa os dias e leva aos estados. */
export function Faixa({ estado, hoje, aoAvancar, aoPreencher, aoRecomecar }: Props) {
  const caminho = usePathname();
  const daTela = estados.filter(([, e]) => (e.telas as readonly string[]).includes(caminho));
  return (
    <div className="faixa" role="region" aria-label="Dados de exemplo">
      {/* O navegador abre sozinho, até antes de o React chegar: a diferença no "open" é esperada. */}
      <details suppressHydrationWarning>
        <summary>
          <span>
            <strong>Dados de exemplo.</strong> Nada aqui é real
          </span>
        </summary>
        <p>O plano é calculado com as suas respostas, e o dia só passa quando você avança.</p>
        {hoje && (
          <div className="faixa-acoes">
            <strong>{porExtenso(hoje)}</strong>
            <button type="button" onClick={() => aoAvancar(1)}>Avançar um dia</button>
            <button type="button" onClick={() => aoAvancar(7)}>Avançar uma semana</button>
          </div>
        )}
        <div className="faixa-acoes">
          <button type="button" onClick={aoPreencher}>Preencher e ir para Hoje</button>
          <button type="button" onClick={aoRecomecar}>Apagar e recomeçar</button>
          {estado && <Link href={`${caminho}?exemplo=meu`}>Voltar às minhas respostas</Link>}
        </div>
        {daTela.length > 0 && (
          <>
            <p>Outros estados desta tela{estado ? `. Agora: ${ESTADOS[estado].rotulo}` : ""}</p>
            <ul>
              {daTela.map(([nome, { rotulo }]) => (
                <li key={nome}>
                  <Link href={`${caminho}?exemplo=${nome}`} aria-current={nome === estado ? "true" : undefined}>{rotulo}</Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
    </div>
  );
}
