"use client";

import Link from "next/link";

import { classesDoLivro, dizerTipo, Gato, LivroAberto } from "@/components/livro";
import type { Dia, MateriaDoPlano } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { tam } from "@/lib/capas";
import { dizerDiaCurto } from "@/lib/mudanca";
import { ehRevisao, somarMinutos, soRevisao } from "@/lib/progresso";
import { diaEMes, nomeDoDia, tempo, tempoCurto, type DataISO } from "@/lib/tempo";
import { cn } from "@/lib/utils";

type Comum = { materias: MateriaDoPlano[]; feitas: readonly string[]; hoje: DataISO | null };
type Props = Comum & {
  dias: Dia[];
  /** De que dia veio cada tarefa que mudou de lugar, pelo id. */
  vieram?: ReadonlyMap<string, DataISO>;
  /** O dia da prova, quando ela vem logo depois do último dia. */
  prova?: DataISO | undefined;
} & ({ dia: DataISO; aoEscolher: (dia: DataISO) => void } | { levaPara: string });

const vago = (d: Dia) => (d.livre ? "livre" : "folga");

/** A semana: uma pilha por dia, na mesma escala. No celular as pilhas perdem o texto, e quem lê toca no dia. */
export function Prateleira({ dias, materias, feitas, hoje, vieram, prova, ...acao }: Props) {
  const maior = Math.max(...dias.map((d) => somarMinutos(d.tarefas)));
  // Um gato basta, mesmo com o fim de semana inteiro de folga.
  const doGato = dias.findIndex((d) => !d.tarefas.length && !d.livre);
  return (
    <div className="prateleira-caixa">
      <ol className={cn("prateleira", tam(maior))}>
        {dias.map((d, i) => {
          const escolhido = "dia" in acao && acao.dia === d.data;
          return (
            // No mouse, a pilha inteira responde. No teclado, o caminho é o botão do dia.
            <li key={d.data} className={cn("dia", d.data === hoje && "hoje", escolhido && "escolhido")} onClick={"aoEscolher" in acao ? () => acao.aoEscolher(d.data) : undefined}>
              <BeiraDoDia d={d} hoje={hoje} acao={acao} />
              {d.tarefas.length > 0 ? (
                <ul>
                  {d.tarefas.map((t) => {
                    const materia = materias.find((m) => m.id === t.materia);
                    const feita = feitas.includes(t.id);
                    const era = vieram?.get(t.id);
                    return (
                      <li key={t.id} className={cn(classesDoLivro(t, materia, feita), era && "veio")}>
                        {ehRevisao(t) && (
                          <span className="sigla" aria-hidden="true">
                            {materia?.sigla}
                          </span>
                        )}
                        <span className="titulo">{t.assunto}</span>
                        <span className="nota">
                          <span className="sr-only">, </span>
                          {tempo(t.minutos)}, {materia?.nome}
                          <span className="sr-only">
                            {ehRevisao(t) && ", revisão"}
                            {feita && ", feita"}
                          </span>
                        </span>
                        {era && <span className="etiqueta">era {dizerDiaCurto(era, hoje ?? "")}</span>}
                      </li>
                    );
                  })}
                </ul>
              ) : i === doGato ? (
                <Gato />
              ) : (
                <div className="vazio" />
              )}
            </li>
          );
        })}
        {prova && dias.length < 7 && (
          <li className="dia da-prova">
            <p>
              Prova <b>{diaEMes(prova)}</b>
            </p>
          </li>
        )}
      </ol>
    </div>
  );
}

function BeiraDoDia({ d, hoje, acao }: { d: Dia; hoje: DataISO | null; acao: { dia: DataISO; aoEscolher: (dia: DataISO) => void } | { levaPara: string } }) {
  const minutos = somarMinutos(d.tarefas);
  const nome = nomeDoDia(d.data).toLowerCase();
  const ehHoje = d.data === hoje;
  const total = minutos ? tempoCurto(minutos) : vago(d);
  const dentro = (
    <>
      <span>{nome.slice(0, 3)}</span> <b>{d.data.slice(8, 10)}</b> <span className="total">{ehHoje ? "hoje" : total}</span>
      <span className="sr-only">
        , {nome}
        {ehHoje && `, ${total}`}
      </span>
    </>
  );
  if ("levaPara" in acao) {
    return (
      <Link className="beira" href={`${acao.levaPara}?dia=${d.data}`}>
        {dentro}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className="beira"
      aria-pressed={d.data === acao.dia}
      onClick={(e) => {
        e.stopPropagation();
        acao.aoEscolher(d.data);
        anunciar(`${nomeDoDia(d.data)}, ${diaEMes(d.data)}${ehHoje ? ", hoje" : ""}, ${minutos ? tempo(minutos) : d.livre ? "sem tarefa" : "folga"}`);
      }}
    >
      {dentro}
    </button>
  );
}

/** O dia escolhido na prateleira, com cada livro escrito por inteiro. */
export function PilhaDoDia({ dia, materias, feitas, hoje }: Comum & { dia: Dia }) {
  const { data, tarefas } = dia;
  const ehHoje = data === hoje;
  const nome = nomeDoDia(data);
  return (
    <section className="do-dia" aria-labelledby="dia-titulo">
      <div>
        <h2 id="dia-titulo">
          {ehHoje ? `Hoje, ${nome.toLowerCase()}` : nome}, {diaEMes(data)}
        </h2>
        {tarefas.length === 0 ? (
          <p>{dia.livre ? "As tarefas deste dia já foram para os próximos." : "Folga. Você marcou este dia sem estudo."}</p>
        ) : (
          <p>
            {tarefas.length} {tarefas.length === 1 ? "tarefa" : "tarefas"}, {tempo(somarMinutos(tarefas))}
            {soRevisao(tarefas) && ". Dia só de revisão"}
          </p>
        )}
        {ehHoje && tarefas.length > 0 && (
          <Link className="botao contorno" href="/hoje">
            Estudar agora
          </Link>
        )}
      </div>
      {tarefas.length > 0 && (
        <ul className="pilha">
          {tarefas.map((t) => (
            <LivroAberto key={t.id} tarefa={t} materia={materias.find((m) => m.id === t.materia)} detalhe={dizerTipo(t, data)} feita={feitas.includes(t.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** A tábua com o contorno dos livros, parado, enquanto a semana não chega. */
export const PrateleiraVazia = () => (
  <div className="prateleira-caixa" aria-hidden="true">
    <div className="prateleira espera tam-12">
      {[4, 6, 3, 8, 5, 7, 4].map((n, i) => (
        <div key={i} className="dia">
          <span className="beira" />
          <i className={`tam-${n}`} />
        </div>
      ))}
    </div>
  </div>
);
