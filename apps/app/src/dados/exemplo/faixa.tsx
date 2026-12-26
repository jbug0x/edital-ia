import Link from "next/link";
import { usePathname } from "next/navigation";

import { ESTADOS, type NomeDoEstado } from "./estados";

const estados = Object.entries(ESTADOS) as [NomeDoEstado, (typeof ESTADOS)[NomeDoEstado]][];

/** Em toda tela do modo de exemplo: diz que nada aqui é real e leva aos estados desenhados. */
export function Faixa({ estado, aoPreencher, aoRecomecar }: { estado: NomeDoEstado | null; aoPreencher: () => void; aoRecomecar: () => void }) {
  const caminho = usePathname();
  const daTela = estados.filter(([, e]) => (e.telas as readonly string[]).includes(caminho));
  return (
    <div className="faixa" role="region" aria-label="Dados de exemplo">
      <p>
        <strong>Dados de exemplo.</strong> Nada aqui é real, e o plano é fixo: mudar uma resposta não refaz a conta.
      </p>
      <div className="faixa-acoes">
        <button type="button" onClick={aoPreencher}>Preencher e ir para Hoje</button>
        <button type="button" onClick={aoRecomecar}>Apagar e recomeçar</button>
        {estado && <Link href={`${caminho}?exemplo=meu`}>Voltar às minhas respostas</Link>}
      </div>
      {daTela.length > 0 && (
        <details>
          <summary>Outros estados desta tela{estado ? `. Agora: ${ESTADOS[estado].rotulo}` : ""}</summary>
          <ul>
            {daTela.map(([nome, { rotulo }]) => (
              <li key={nome}>
                <Link href={`${caminho}?exemplo=${nome}`} aria-current={nome === estado ? "true" : undefined}>{rotulo}</Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
