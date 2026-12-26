"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { ComDados } from "@/components/com-dados";
import { dizerAssuntos, dizerPeso, dizerQuestoes } from "@/components/dado-do-edital";
import { Selo, Seta } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import type { Dados, MateriaConferida, Prova } from "@/dados/tipos";
import { dataInteira } from "@/lib/tempo";
import { SemPlano } from "@/telas/sem-plano";

export const TelaEdital = () => (
  <ComDados titulo="Edital" aba="/edital">
    {(dados) => (dados.plano ? <Edital dados={dados} prova={dados.plano.prova} /> : <SemPlano titulo="Edital" />)}
  </ComDados>
);

const Pagina = ({ numero }: { numero: number }) => <span className="suave">(página&nbsp;{numero})</span>;

function Edital({ dados, prova }: { dados: Dados; prova: Prova }) {
  const { edital, respostas } = dados;
  const { materias } = respostas;
  const cargo = edital.cargos.find((c) => c.nome === respostas.cargo);
  const questoes = materias.every((m) => m.questoes !== null) ? materias.reduce((soma, m) => soma + (m.questoes ?? 0), 0) : null;
  const assuntos = materias.reduce((soma, m) => soma + m.assuntos.length, 0);

  const linhas: [string, ReactNode][] = [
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
    ["Banca", <>{edital.banca} <Pagina numero={edital.paginas.banca} /></>],
    [
      "Escolaridade e vagas",
      cargo ? <>{cargo.escolaridade}, {cargo.vagas} vagas <Pagina numero={edital.paginas.cargos} /></> : "não encontrado no edital",
    ],
    ["Mínimo de pontos por matéria", edital.minimoPorMateria ?? "não encontrado no edital"],
  ];
  return (
    <Tela aba="/edital">
      <div className="junto">
        <Titulo>{edital.orgao}</Titulo>
        <p>{respostas.cargo}</p>
      </div>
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
          {materias.map((m) => (
            <li key={m.id}>
              <details>
                <summary>
                  <span>
                    <strong>{m.nome}</strong>
                    <br />
                    <span className="suave pequeno">
                      {dizerQuestoes(m.questoes)}, {dizerPeso(m.peso)}. {dizerAssuntos(m.assuntos.length)}
                    </span>
                  </span>
                  <Seta />
                </summary>
                <div className="dentro">
                  <ul>
                    {m.assuntos.map((a) => (
                      <li key={a}>{a}</li>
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
    </Tela>
  );
}

function deOndeVeio(m: MateriaConferida) {
  const paginas = m.situacao === "incluida" ? "Incluída por você" : `Matéria na página ${m.pagina}, assuntos na página ${m.paginaDosAssuntos}`;
  return [paginas, m.situacao === "corrigida" && "Corrigido por você", m.peso === null && "Sem peso, conta igual às outras matérias"].filter(Boolean).join(". ");
}
