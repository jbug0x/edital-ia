import Link from "next/link";

import { SeusEditais } from "@/components/seus-editais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { EditaisDaConta } from "@/dados/tipos";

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
  return (
    <Tela larga>
      <Titulo>{titulo}</Titulo>
      <section className="agora fixa" aria-labelledby="agora">
        <h2 id="agora">Você ainda não tem um plano</h2>
        <p>{texto}</p>
        <Button asChild>
          <Link href={href}>{acao}</Link>
        </Button>
        {conta?.aberto && !comLista && (
          <p>
            <Link className="texto-acao" href="/edital">
              Ver seus editais
            </Link>
          </p>
        )}
      </section>
      {comLista && conta?.aberto && <SeusEditais conta={conta} />}
    </Tela>
  );
}
