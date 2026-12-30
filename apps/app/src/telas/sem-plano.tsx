import Link from "next/link";

import { SeusEditais } from "@/components/seus-editais";
import { PilhasSemNome } from "@/components/pilhas-sem-nome";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { EditaisDaConta } from "@/dados/tipos";
import { etapaDe, estaLendo, pdfPendente } from "@/lib/leitura";
import { cn } from "@/lib/utils";

type Props = {
  titulo: string;
  conta: EditaisDaConta | undefined;
  /** Mostra os editais da conta. */
  comLista?: boolean;
};

const SEM_NADA = "Você ainda não tem um plano";
const DO_PDF = { texto: "Envie o edital do seu concurso para montar o seu.", acao: "Enviar edital", href: "/enviar" };
const DIGITANDO = { texto: "Passe os dados do edital do seu concurso para cá e monte o seu.", acao: "Digitar os dados do edital", href: "/enviar" };
const ESCOLHER = { texto: "Envie o PDF ou digite os dados do edital do seu concurso.", acao: "Começar", href: "/enviar" };
const PELA_METADE = { texto: "Você já começou um edital. Continue de onde parou para montar o plano.", acao: "Continuar", href: "/conferir" };

/** O próximo passo. A leitura que está andando vem antes do edital pela metade. */
function proximoPasso(conta: EditaisDaConta): { titulo?: string; texto: string; acao: string; href: string } {
  const pdf = pdfPendente(conta.lista);
  const href = `/lendo?edital=${pdf?.id}`;
  if (pdf && estaLendo(pdf)) return { titulo: "Estamos lendo seu PDF", texto: "Pode fechar o site e voltar depois. A leitura continua.", acao: "Ver a leitura", href };
  if (conta.aberto) return PELA_METADE;
  if (pdf && etapaDe(pdf) === "falhou") return { titulo: "Não deu para ler seu PDF", texto: "Veja o que aconteceu e o que dá para fazer.", acao: "Ver o que fazer", href };
  if (pdf) return { titulo: "Seu PDF está lido", texto: "Falta você passar os dados dele para montar o plano.", acao: "Continuar", href };
  return conta.pdf.ligado ? ESCOLHER : DIGITANDO;
}

/** Quem abre Hoje, Plano ou Edital antes de montar o plano. Sem navegação, que só aparece depois. */
export function SemPlano({ titulo, conta, comLista = false }: Props) {
  const { titulo: oQueHouve = SEM_NADA, texto, acao, href } = conta ? proximoPasso(conta) : { ...DO_PDF, titulo: undefined };
  const temLista = Boolean(conta?.lista.length);
  const lista = comLista && temLista ? conta : null;
  return (
    <Tela>
      <div className="data-de-hoje">
        <Titulo>{titulo}</Titulo>
      </div>
      <div className={cn("palco", "sem-plano", lista && "com-lista")}>
        <section aria-labelledby="agora">
          <h2 id="agora">{oQueHouve}</h2>
          <p className="frase">{texto}</p>
          <div className="acoes">
            <Button asChild>
              <Link href={href}>{acao}</Link>
            </Button>
            {temLista && !comLista && (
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
