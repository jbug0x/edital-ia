import { capaDe } from "@/lib/capas";
import { cn } from "@/lib/utils";

/** Livros por pilha. Fixo, para a página sair sempre igual. */
const ALTURAS = [11, 17, 7, 14, 9, 18, 6, 13, 16, 8];

/** Pilhas de livros sem título, sobre a tábua. É só desenho: não representa o plano de ninguém. */
export const PilhasSemNome = ({ pilhas, className }: { pilhas: number; className?: string }) => (
  <div className={cn("sem-nome", className)} aria-hidden="true">
    {ALTURAS.slice(0, pilhas).map((n, c) => (
      <div key={c}>
        {Array.from({ length: n }, (_, i) => (
          <i key={i} className={cn("livro", capaDe((i * 5 + c * 2 + Math.floor(i / 4)) % 6), `tam-${1 + ((i * 7 + c * 3 + ((i * c) % 5)) % 4)}`)} />
        ))}
      </div>
    ))}
  </div>
);
