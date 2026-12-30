import type { MateriaConferida } from "@/dados/tipos";
import { capaDe, tam } from "@/lib/capas";
import { cn } from "@/lib/utils";

const PASSOS = ["Edital", "Conferir", "Seu tempo", "Plano"];

/** Os quatro passos, um livro cada. O de agora está para fora, e os que faltam são só o contorno. O topo diz o mesmo em texto. */
export const PassosEmPilha = ({ atual }: { atual: number }) => (
  <ol className="passos-em-pilha" aria-hidden="true">
    {PASSOS.map((nome, i) => (
      <li key={nome} className={cn(i + 1 === atual && "este", i + 1 > atual && "falta")}>
        <b>{i + 1}</b> {nome}
      </li>
    ))}
  </ol>
);

/** As matérias do edital, na ordem em que vieram. A espessura é a quantidade de assuntos. A lista ao lado diz tudo em texto. */
export const MateriasEmPilha = ({ materias }: { materias: MateriaConferida[] }) => (
  <div className={cn("materias-em-pilha", tam(materias.reduce((n, m) => n + m.assuntos.length, 0) * 15))} aria-hidden="true">
    <ul>
      {materias.map((m, i) => (
        <li key={m.id} className={cn("livro", capaDe(i), tam(m.assuntos.length * 15))}>
          <span className="titulo">{m.nome}</span>
        </li>
      ))}
    </ul>
  </div>
);
