"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { ComDados } from "@/components/com-dados";
import { dizerAssuntos, dizerQuestoes, dizerValor } from "@/components/dado-do-edital";
import { MateriasEmPilha } from "@/components/passos-em-pilha";
import { SeusEditais } from "@/components/seus-editais";
import { Selo, Seta } from "@/components/sinais";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import type { Dados, MateriaConferida, Prova } from "@/dados/tipos";
import { capaDe } from "@/lib/capas";
import { dataInteira } from "@/lib/tempo";
import { cn } from "@/lib/utils";
import { SemPlano } from "@/telas/sem-plano";

export const TelaEdital = () => (
  <ComDados titulo="Edital" aba="/edital" caderno>
    {(dados) => (dados.plano ? <Edital dados={dados} prova={dados.plano.prova} /> : <SemPlano titulo="Edital" conta={dados.conta} comLista />)}
  </ComDados>
);

const Pagina = ({ numero }: { numero: number | null }) => numero !== null && <span className="suave">(página&nbsp;{numero})</span>;

function Edital({ dados, prova }: { dados: Dados; prova: Prova }) {
  const { edital, respostas } = dados;
  const { materias } = respostas;
  // Sem PDF, ninguém procurou: o que falta não é "não encontrado", e a linha não aparece.
  const digitado = edital.totalDePaginas === null;
  const cargo = edital.cargos.find((c) => c.nome === respostas.cargo);
  const questoes = materias.every((m) => m.questoes !== null) ? materias.reduce((soma, m) => soma + (m.questoes ?? 0), 0) : null;
  const assuntos = materias.reduce((soma, m) => soma + m.assuntos.length, 0);

  const doEdital: [string, ReactNode][] = [
    [
      "Data da prova",
      <>
        {dataInteira(prova.data)}
        {prova.estimativa ? (
          <>
            {" "}
            <Selo />
          </>
        ) : (
          <>
            , {prova.data === edital.prova ? "confirmada" : "informada"} por você {prova.data === edital.prova && <Pagina numero={edital.paginas.data} />}
          </>
        )}
      </>,
    ],
    ["Banca", <>{edital.banca ?? "não encontrada no edital"} <Pagina numero={edital.paginas.banca} /></>],
    [
      "Escolaridade e vagas",
      cargo ? <>{cargo.escolaridade}, {cargo.vagas} vagas <Pagina numero={edital.paginas.cargos} /></> : "não encontrado no edital",
    ],
    ["Mínimo de pontos por matéria", edital.minimoPorMateria ?? "não encontrado no edital"],
  ];
  const linhas = digitado ? doEdital.slice(0, 1) : doEdital;
  return (
    <Caderno
      aba="/edital"
      cor="azul"
      pe={<MateriasEmPilha materias={materias} />}
      abertura={
        <>
          <Titulo>{edital.orgao ?? respostas.cargo}</Titulo>
          {edital.orgao && <p>{respostas.cargo}</p>}
        </>
      }
    >
      <dl className="linhas">
        {linhas.map(([nome, valor]) => (
          <div key={nome}>
            <dt>{nome}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2>Matérias e assuntos</h2>
        <p className="suave pequeno">
          {materias.length} {materias.length === 1 ? "matéria" : "matérias"}, {dizerQuestoes(questoes)}, {dizerAssuntos(assuntos)}
        </p>
        <ul className="linhas">
          {materias.map((m, i) => (
            <li key={m.id}>
              <details>
                <summary>
                  <span className="com-capa">
                    <i className={cn("amostra", capaDe(i))} aria-hidden="true" />
                    <span>
                      <strong>{m.nome}</strong>
                      <br />
                      <span className="suave pequeno">
                        {dizerValor(m)}. {dizerAssuntos(m.assuntos.length)}
                      </span>
                    </span>
                  </span>
                  <Seta />
                </summary>
                <div className="dentro">
                  <ul>
                    {m.assuntos.map((a) => (
                      <li key={a.id}>{a.nome}</li>
                    ))}
                  </ul>
                  <p className="suave pequeno">{deOndeVeio(m)}</p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </section>
      <p>
        <Link className="texto-acao" href="/conferir">
          Corrigir algum dado
        </Link>
      </p>
      {dados.conta && <SeusEditais conta={dados.conta} />}
    </Caderno>
  );
}

function deOndeVeio(m: MateriaConferida) {
  const paginas = m.situacao === "incluida" ? "Incluída por você" : `Matéria na página ${m.pagina}, assuntos na página ${m.paginaDosAssuntos}`;
  return [paginas, m.situacao === "corrigida" && "Corrigido por você", m.peso === null && "Sem peso, conta igual às outras matérias"].filter(Boolean).join(". ");
}
