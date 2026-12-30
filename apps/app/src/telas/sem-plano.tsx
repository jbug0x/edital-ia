import Link from "next/link";

import { SeusEditais } from "@/components/seus-editais";
import { PilhasSemNome } from "@/components/pilhas-sem-nome";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { EditaisDaConta } from "@/dados/tipos";
import { cn } from "@/lib/utils";

type Props = {
  titulo: string;
  conta: EditaisDaConta | undefined;
  /** Mostra os editais da conta. */
  comLista?: boolean;
};

const DO_PDF = { texto: "Envie o edital do seu concurso para montar o seu.", acao: "Enviar edital", href: "/enviar" };
const DIGITANDO = { texto: "Passe os dados do edital do seu concurso para cá e monte o seu.", acao: "Digitar os dados do edital", href: "/enviar" };
const PELA_METADE = { texto: "Você já começou um edital. Continue de onde parou para montar o plano.", acao: "Continuar", href: "/conferir" };

/** Quem abre Hoje, Plano ou Edital antes de montar o plano. Sem navegação, que só aparece depois. */
export function SemPlano({ titulo, conta, comLista = false }: Props) {
  const { texto, acao, href } = !conta ? DO_PDF : conta.aberto ? PELA_METADE : DIGITANDO;
  const lista = comLista && conta?.aberto ? conta : null;
  return (
    <Tela>
      <div className="data-de-hoje">
        <Titulo>{titulo}</Titulo>
      </div>
      <div className={cn("palco", "sem-plano", lista && "com-lista")}>
        <section aria-labelledby="agora">
          <h2 id="agora">Você ainda não tem um plano</h2>
          <p className="frase">{texto}</p>
          <div className="acoes">
            <Button asChild>
              <Link href={href}>{acao}</Link>
            </Button>
            {conta?.aberto && !comLista && (
              <Link className="texto-acao" href="/edital">
                Ver seus editais
              </Link>
            )}
          </div>
        </section>
        {lista ? <SeusEditais conta={lista} /> : <PilhasSemNome pilhas={10} />}
      </div>
    </Tela>
  );
}
