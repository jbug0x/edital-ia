"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { AvisoDeFalha } from "@/components/falha";
import { classesDoLivro, tamanho } from "@/components/livro";
import { Prateleira } from "@/components/prateleira";
import { Seta } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, Mudanca, Plano, Tarefa } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { useExigir, useSalvar } from "@/lib/ganchos";
import { dizerDiaCurto, explicarMudanca } from "@/lib/mudanca";
import { diaEMes, dataInteira, nomeDoDia, somarDias, tempo, type DataISO } from "@/lib/tempo";
import { cn } from "@/lib/utils";

const TITULO = "O plano foi refeito";
/** Um dia aberto empurra quase tudo até a prova. Por extenso, só o que está perto. */
const DE_PERTO = 10;

export const TelaMudou = () => (
  <ComDados titulo={TITULO} aba="/hoje">
    {(dados) => <Mudou dados={dados} />}
  </ComDados>
);

function Mudou({ dados }: { dados: Dados }) {
  const { plano } = dados;
  const mudanca = plano?.mudanca;
  useExigir(Boolean(mudanca), "/hoje");
  if (!plano || !mudanca) return null;
  return <Resumo dados={dados} plano={plano} mudanca={mudanca} />;
}

function Resumo({ dados, plano, mudanca }: { dados: Dados; plano: Plano; mudanca: Mudanca }) {
  const { hoje } = dados;
  const nomeDa = (t: Tarefa) => plano.materias.find((m) => m.id === t.materia)?.nome ?? "";
  // Até uma semana à frente, para caber na cabeça. O resto está no plano.
  const perto = mudanca.deDia.filter((x) => x.para <= somarDias(hoje, 7)).slice(0, DE_PERTO);
  const longe = mudanca.deDia.length - perto.length;
  return (
    <Tela aba="/hoje">
      <header className="cabeca">
        <Titulo>{TITULO}</Titulo>
        <div>
          <p>
            {explicarMudanca(mudanca, hoje)} {!mudanca.prova && `A prova continua em ${diaEMes(plano.prova.data)}. `}O que você já fez está salvo.
          </p>
          <div className="acoes">
            <Button asChild>
              <Link href="/hoje">Ir para hoje</Link>
            </Button>
            <Link className="texto-acao" href="/plano">
              Ver a semana refeita
            </Link>
            <Link className="texto-acao" href="/horas">
              Mudar minhas horas
            </Link>
          </div>
        </div>
      </header>
      {plano.falta && (
        <Aviso tipo="atencao">
          <p>Não cabe tudo até {diaEMes(plano.prova.data)}.</p>
          <Link className="texto-acao" href="/nao-cabe">
            Ver o que dá para fazer
          </Link>
        </Aviso>
      )}
      <section>
        <h2 className="sr-only">A semana refeita</h2>
        <Prateleira
          dias={plano.semanas[plano.semanaDeHoje]?.dias ?? []}
          materias={plano.materias}
          feitas={dados.progresso.feitas}
          hoje={hoje}
          vieram={new Map(mudanca.deDia.map((x) => [x.tarefa.id, x.de]))}
          prova={plano.prova.data}
          levaPara="/plano"
        />
      </section>
      <div className={cn("bloco", mudanca.diasAbertos.length > 0 && "colunas")}>
        <div className="secoes">
          {(mudanca.prova || mudanca.minutos) && (
            <section>
              <h2>No total</h2>
              <ul className="linhas">
                {mudanca.prova && <DePara nome="Data da prova" de={dataInteira(mudanca.prova.de)} para={dataInteira(mudanca.prova.para)} />}
                {mudanca.minutos && <DePara nome="Tempo até a prova" de={tempo(mudanca.minutos.de)} para={tempo(mudanca.minutos.para)} />}
              </ul>
            </section>
          )}
          {mudanca.deDia.length > 0 && (
            <section>
              <h2>O que mudou de dia</h2>
              {perto.length > 0 && (
                <ul className="pilha mudancas">
                  {perto.map(({ tarefa, de, para }) => (
                    <li key={tarefa.id} className={classesDoLivro(tarefa, plano.materias.find((m) => m.id === tarefa.materia))}>
                      <div className="texto">
                        <h3 className={cn("titulo", tamanho(tarefa.assunto))}>{nomeCurto(tarefa, nomeDa(tarefa))}</h3>
                        <p className="nota">
                          {tempo(tarefa.minutos)}, {nomeDa(tarefa)}
                        </p>
                      </div>
                      <p className="fita">
                        <DeAPara de={dizerDiaCurto(de, hoje)} para={dizerDiaCurto(para, hoje)} />
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              {longe > 0 && (
                <p className="suave">
                  {perto.length ? "As tarefas seguintes também mudaram de dia." : "Só mudaram tarefas mais para a frente."} Estão na estante do plano.
                </p>
              )}
            </section>
          )}
          {mudanca.tempoPorMateria.length > 0 && (
            <section>
              <h2>Tempo de cada matéria</h2>
              <ul className="linhas">
                {mudanca.tempoPorMateria.map((m) => (
                  <DePara key={m.materia} nome={m.materia} de={tempo(m.de)} para={tempo(m.para)} />
                ))}
              </ul>
            </section>
          )}
          <Assuntos titulo="Foram para o fim, se sobrar tempo" lista={mudanca.foramParaOFim} />
          <Assuntos titulo="Voltaram para o plano" lista={mudanca.voltaram} />
          <Assuntos titulo="Assuntos novos" lista={mudanca.novos} />
          <Assuntos titulo="Assuntos retirados" lista={mudanca.retirados} />
        </div>
        {mudanca.diasAbertos.length > 0 && <FezENaoMarcou dados={dados} dias={mudanca.diasAbertos} nomeDa={nomeDa} />}
      </div>
    </Tela>
  );
}

const nomeCurto = (t: Tarefa, materia: string) => {
  if (t.tipo === "revisao_geral") return `Revisão geral de ${materia}`;
  return `${t.assunto}${t.tipo === "revisao" ? ", revisão" : t.continuacao ? ", continuação" : ""}`;
};

/** O riscado é o dia ou o tempo de antes. */
const DeAPara = ({ de, para }: { de: string; para: string }) => (
  <>
    <span className="sr-only">era </span>
    <s>{de}</s> <span className="sr-only">, agora </span>
    <strong>{para}</strong>
  </>
);

const DePara = ({ nome, de, para }: { nome: ReactNode; de: string; para: string }) => (
  <li className="de-para">
    <span>{nome}</span>
    <span>
      <DeAPara de={de} para={para} />
    </span>
  </li>
);

/** Fechada, para uma lista longa não esconder o resto. */
function Assuntos({ titulo, lista }: { titulo: string; lista: { materia: string; assunto: string }[] }) {
  if (!lista.length) return null;
  return (
    <section>
      <h2>{titulo}</h2>
      <ul className="linhas">
        <li>
          <details open={lista.length <= 5}>
            <summary>
              <span>Ver quais</span>
              <Seta />
            </summary>
            <ul className="dentro">
              {lista.map((x, i) => (
                <li key={i}>
                  {x.assunto} <span className="suave">({x.materia})</span>
                </li>
              ))}
            </ul>
          </details>
        </li>
      </ul>
    </section>
  );
}

function FezENaoMarcou({ dados, dias, nomeDa }: { dados: Dados; dias: { data: DataISO; tarefas: Tarefa[] }[]; nomeDa: (t: Tarefa) => string }) {
  const router = useRouter();
  const { falha, salvar } = useSalvar();
  const [nenhuma, setNenhuma] = useState(false);
  async function marcar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const ids = new FormData(evento.currentTarget).getAll("fiz").map(String);
    setNenhuma(!ids.length);
    if (!ids.length || !(await salvar(dados.marcarAntigas(ids)))) return;
    router.push("/hoje");
    anunciar(`${ids.length === 1 ? "1 marcada como feita" : `${ids.length} marcadas como feitas`}. O plano foi ajustado.`);
  }
  const formulario = (
    <form onSubmit={(e) => void marcar(e)} className="fez">
      {dias.map(({ data, tarefas }) => (
        <fieldset key={data}>
          <legend>
            Tarefas de {nomeDoDia(data).toLowerCase()}, {diaEMes(data)}
          </legend>
          <div className="escolhas">
            {tarefas.map((t) => (
              <label key={t.id} className="escolha">
                <input type="checkbox" name="fiz" value={t.id} onChange={() => setNenhuma(false)} />
                <span>
                  {t.assunto}
                  <br />
                  <span className="suave pequeno">
                    {nomeDa(t)}, {tempo(t.minutos)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {nenhuma && (
        <p className="erro-campo" role="alert">
          Toque nas que você fez.
        </p>
      )}
      <AvisoDeFalha falha={falha} aoSalvar />
      <Button type="submit" variante="contorno">
        Marcar as que fiz
      </Button>
    </form>
  );
  return (
    <section>
      <h2>Fez alguma e não marcou?</h2>
      {dias.length === 1 ? (
        formulario
      ) : (
        // Depois de vários dias, a lista é longa: fica fechada, para não esconder o resto.
        <ul className="linhas">
          <li>
            <details>
              <summary>
                <span>Ver as tarefas dos dias abertos</span>
                <Seta />
              </summary>
              <div className="dentro">{formulario}</div>
            </details>
          </li>
        </ul>
      )}
    </section>
  );
}
