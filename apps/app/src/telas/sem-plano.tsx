import Link from "next/link";

import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";

/** Quem abre Hoje, Plano ou Edital antes de montar o plano. Sem navegação, que só aparece depois. */
export const SemPlano = ({ titulo }: { titulo: string }) => (
  <Tela larga>
    <Titulo>{titulo}</Titulo>
    <section className="agora fixa" aria-labelledby="agora">
      <h2 id="agora">Você ainda não tem um plano</h2>
      <p>Envie o edital do seu concurso para montar o seu.</p>
      <Button asChild>
        <Link href="/enviar">Enviar edital</Link>
      </Button>
    </section>
  </Tela>
);
