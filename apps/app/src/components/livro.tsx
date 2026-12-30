import type { ReactNode } from "react";

import type { MateriaDoPlano, Tarefa } from "@/dados/tipos";
import { tam } from "@/lib/capas";
import { ehRevisao } from "@/lib/progresso";
import { quandoEstudou, tempo, type DataISO } from "@/lib/tempo";
import { cn } from "@/lib/utils";

/** "Assunto novo", "Continuação", "Revisão geral" ou "Revisão. Você estudou ontem". */
export function dizerTipo(t: Tarefa, dia: DataISO): string {
  if (t.tipo === "revisao_geral") return "Revisão geral";
  if (t.tipo === "revisao") return t.estudadoEm ? `Revisão. Você estudou ${quandoEstudou(t.estudadoEm, dia)}` : "Revisão";
  return t.continuacao ? "Continuação" : "Assunto novo";
}

type Vestida = Pick<MateriaDoPlano, "capa">;
/** Tarefa: a espessura é o tempo, a capa é a matéria, e a revisão é um livreto claro. */
export const classesDoLivro = (tarefa: Tarefa, materia: Vestida | undefined, feita = false) =>
  cn("livro", materia?.capa, tam(tarefa.minutos), ehRevisao(tarefa) && "livreto", feita && "feito");

/** Classe que diminui a letra conforme o assunto cresce. Editais reais passam de mil letras em um assunto. */
export const tamanho = (assunto: string) => (assunto.length > 240 ? "longo imenso" : assunto.length > 90 ? "longo" : assunto.length > 46 ? "medio" : undefined);

type Props = { tarefa: Tarefa; materia: (Vestida & Pick<MateriaDoPlano, "nome">) | undefined; detalhe?: string; feita?: boolean; children?: ReactNode };

/** Livro deitado com tudo escrito por extenso: assunto, tempo e matéria. */
export function LivroAberto({ tarefa, materia, detalhe, feita = false, children }: Props) {
  return (
    <li className={classesDoLivro(tarefa, materia, feita)}>
      <h3 className={cn("titulo", tamanho(tarefa.assunto))}>{tarefa.assunto}</h3>
      <p className="nota">
        <b>{tempo(tarefa.minutos)}</b>, {materia?.nome}
        {detalhe && `. ${detalhe}`}
        {feita && ". Feita"}
      </p>
      {children}
    </li>
  );
}

/** Só no dia de folga. */
export const Gato = () => (
  <svg className="gato" viewBox="0 0 220 120" aria-hidden="true">
    <path className="g1" d="M20 118c-14-34 6-74 58-80 30-4 52 0 74 8l6-20 16 13 17-9 3 22c14 11 18 27 12 41-5 13-16 20-30 23z" />
    <path className="g2" d="M150 84c5 5 11 5 15 1M177 82c4 4 9 4 13 0M170 92l4 4 4-4M24 112c26 8 62 8 98 2 14-2 14-15 1-15-28 1-54 0-70-8" />
    <path className="g2" d="M72 40c4 9 4 17 0 25M92 37c4 9 4 18 0 27M112 39c3 8 3 16 0 24" />
  </svg>
);
