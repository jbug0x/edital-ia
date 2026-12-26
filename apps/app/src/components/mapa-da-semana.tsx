"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { dizerTipo, LinhaDeTarefa } from "@/components/linha-de-tarefa";
import { CapsulaDoMapa, Marca } from "@/components/sinais";
import type { Dia, Materia } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { linhaDoMapa, somarMinutos, soRevisao } from "@/lib/progresso";
import { diaEMes, nomeDoDia, tempo, tempoCurto, type DataISO } from "@/lib/tempo";
import { cn } from "@/lib/utils";

type MateriaDoMapa = Pick<Materia, "id" | "nome"> & { sigla: string };
type Props = {
  dias: Dia[];
  /** Na ordem do edital. */
  materias: MateriaDoMapa[];
  feitas: readonly string[];
  hoje: DataISO | null;
  /** Coluna em destaque. */
  dia: DataISO;
} & ({ aoEscolher: (dia: DataISO) => void } | { levaPara: string });

const vago = (d: Dia) => (d.livre ? "livre" : "folga");

/** Matéria por dia: a cápsula é o tempo, a trilha liga os dias da mesma matéria. */
export function MapaDaSemana({ dias, materias, feitas, hoje, dia, ...acao }: Props) {
  const router = useRouter();
  const naSemana = materias.filter((m) => dias.some((d) => d.tarefas.some((t) => t.materia === m.id)));
  const fora = materias.filter((m) => !naSemana.includes(m));
  const coluna = dias.findIndex((d) => d.data === dia);
  const haFeita = dias.some((d) => d.tarefas.some((t) => feitas.includes(t.id)));

  function escolher(d: Dia) {
    if ("levaPara" in acao) {
      router.push(`${acao.levaPara}?dia=${d.data}`);
      return;
    }
    acao.aoEscolher(d.data);
    const minutos = somarMinutos(d.tarefas);
    const total = minutos ? tempo(minutos) : d.livre ? "sem tarefa" : "folga";
    anunciar(`${nomeDoDia(d.data)}, ${diaEMes(d.data)}${d.data === hoje ? ", hoje" : ""}, ${total}`);
  }

  function rotulo(d: Dia): ReactNode {
    const minutos = somarMinutos(d.tarefas);
    const nome = nomeDoDia(d.data).toLowerCase();
    return (
      <>
        {d.data === hoje && <Marca />}
        <span>{nome.slice(0, 3)}</span> <strong>{d.data.slice(8, 10)}</strong> <span className="tot">{minutos ? tempoCurto(minutos) : vago(d)}</span>
        <span className="sr-only">
          , {nome}
          {d.data === hoje && ", hoje"}
        </span>
      </>
    );
  }

  return (
    <div className="mapa-caixa">
      {/* Os papéis repetem os da tabela porque o display: grid pode tirá-los em alguns navegadores. */}
      <table className="mapa" role="table" data-col={coluna < 0 ? undefined : coluna}>
        <caption className="sr-only">Minutos de estudo por matéria e por dia</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col" className="canto">
              Matéria
            </th>
            {dias.map((d) => (
              <th key={d.data} role="columnheader" scope="col">
                {"levaPara" in acao ? (
                  <Link href={`${acao.levaPara}?dia=${d.data}`}>{rotulo(d)}</Link>
                ) : (
                  <button type="button" aria-pressed={d.data === dia} onClick={() => escolher(d)}>
                    {rotulo(d)}
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {naSemana.map((m) => (
            <tr key={m.id} role="row">
              <th role="rowheader" scope="row">
                <b aria-hidden="true">{m.sigla}</b>
                <span>{m.nome}</span>
              </th>
              {linhaDoMapa(dias, m.id, feitas).map((celula, i) => {
                const d = dias[i] as Dia;
                return (
                  // No mouse, a coluna inteira responde. No teclado, o caminho é o botão do dia.
                  <td key={d.data} role="cell" className={cn(celula.antes && "antes", celula.segue && "segue")} onClick={() => escolher(d)}>
                    {celula.minutos > 0 && <CapsulaDoMapa minutos={celula.minutos} revisao={celula.revisao} feita={celula.feita} />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="legenda">
        <span>
          <span className="capsula">45</span> minutos de estudo
        </span>
        <span>
          <span className="capsula rev">15</span> de revisão
        </span>
        {haFeita && (
          <span>
            <span className="capsula feita">40</span> já feitos
          </span>
        )}
        {hoje && dias.some((d) => d.data === hoje) && (
          <span>
            <Marca /> hoje
          </span>
        )}
      </p>
      {fora.length > 0 && <p className="suave pequeno">Sem tarefa nesta semana: {fora.map((m) => m.nome).join(", ")}.</p>}
    </div>
  );
}

type PainelProps = { dia: Dia; materias: MateriaDoMapa[]; feitas: readonly string[]; hoje: DataISO | null };

/** As tarefas do dia escolhido no mapa. */
export function PainelDoDia({ dia, materias, feitas, hoje }: PainelProps) {
  const { data, tarefas } = dia;
  const ehHoje = data === hoje;
  const nome = nomeDoDia(data);
  return (
    <section className="do-dia" aria-labelledby="dia-titulo">
      <h2 id="dia-titulo">
        {ehHoje ? `Hoje, ${nome.toLowerCase()}` : nome}, {diaEMes(data)}
      </h2>
      {tarefas.length === 0 ? (
        <p>{dia.livre ? "As tarefas deste dia já foram para os próximos." : "Folga. Você marcou este dia sem estudo."}</p>
      ) : (
        <>
          <p className="suave">
            {tarefas.length} {tarefas.length === 1 ? "tarefa" : "tarefas"}, {tempo(somarMinutos(tarefas))}
            {soRevisao(tarefas) && ". Dia só de revisão"}
          </p>
          <ul className="tarefas">
            {tarefas.map((t) => {
              const feita = feitas.includes(t.id);
              const materia = materias.find((m) => m.id === t.materia)?.nome ?? "";
              return <LinhaDeTarefa key={t.id} tarefa={t} feita={feita} detalhe={`${materia}. ${dizerTipo(t, data)}${feita ? ". Feita" : ""}`} />;
            })}
          </ul>
        </>
      )}
      {ehHoje && tarefas.length > 0 && (
        <Link className="botao contorno" href="/hoje">
          Estudar agora
        </Link>
      )}
    </section>
  );
}

/** O contorno do mapa, parado, enquanto a semana não chega. */
export function EsqueletoDoMapa() {
  return (
    <div className="espera" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i}>
          <i />
          <p>
            {Array.from({ length: 7 }, (_, j) => (
              <b key={j} className={(i * 3 + j * 2) % 5 < 2 ? undefined : "nada"} />
            ))}
          </p>
        </div>
      ))}
    </div>
  );
}
