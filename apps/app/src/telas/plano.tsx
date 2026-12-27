"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { dizerAssuntos, dizerValor } from "@/components/dado-do-edital";
import { EsqueletoDoMapa, MapaDaSemana, PainelDoDia } from "@/components/mapa-da-semana";
import { NOME_DO_NIVEL } from "@/components/nivel";
import { Selo, Seta } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { AvisoDoPlano, Dados, Plano, Semana } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { useExigir, useFoco } from "@/lib/ganchos";
import { dataInteira, diaEMes, diasEntre, tempo } from "@/lib/tempo";
import { SemPlano } from "@/telas/sem-plano";

export const TelaPlano = () => (
  <ComDados
    titulo="Sua semana"
    aba="/plano"
    larga
    esperando={
      <>
        <p role="status">Abrindo sua semana</p>
        <EsqueletoDoMapa />
      </>
    }
    falhou={(tentarDeNovo, oQueFazer) => (
      <Aviso tipo="erro" titulo="Não deu para abrir sua semana">
        <p>Seu plano está salvo. {oQueFazer}</p>
        <Button variante="contorno" onClick={tentarDeNovo}>
          Tentar de novo
        </Button>
      </Aviso>
    )}
  >
    {(dados) => (dados.plano ? <SemanaNoMapa dados={dados} plano={dados.plano} /> : <SemPlano titulo="Plano" conta={dados.conta} />)}
  </ComDados>
);

export const TelaPlanoPronto = () => (
  <ComDados titulo="Seu plano" larga>
    {(dados) => <PlanoPronto dados={dados} />}
  </ComDados>
);

type Props = { dados: Dados; plano: Plano };

/** O dia escolhido, que diz também a semana do mapa. */
function useDiaEscolhido({ dados, plano }: Props) {
  const { semanas, semanaDeHoje } = plano;
  const pedido = useSearchParams().get("dia");
  const [escolhido, escolher] = useState<string | null>(null);
  const procurar = (data: string | null) => semanas.find((s) => s.dias.some((d) => d.data === data));
  const [data, semana] = [escolhido, pedido, dados.hoje].map((d) => [d, procurar(d)] as const).find(([, s]) => s) ?? [null, semanas[semanaDeHoje] as Semana];
  const dia = semana?.dias.find((d) => d.data === data) ?? semana?.dias[0];
  return { semana: semana as Semana, dia, escolher };
}
type Escolha = ReturnType<typeof useDiaEscolhido>;

function SemanaNoMapa({ dados, plano }: Props) {
  const { prova, mudanca, situacao } = plano;
  const escolha = useDiaEscolhido({ dados, plano });
  const { semana } = escolha;
  const emRevisaoGeral = situacao === "encerrado" || plano.semanas[plano.semanaDeHoje]?.revisaoGeral;
  return (
    <Tela aba="/plano" larga>
      <header className="hoje-topo">
        <Titulo>
          Semana {semana.numero} de {plano.semanas.length}
        </Titulo>
        <p className="suave">
          {diaEMes(semana.de)} a {diaEMes(semana.ate)}, {tempo(semana.minutos)}
          {semana.revisaoGeral && ". Revisão geral"}. Prova em <strong>{dataInteira(prova.data)}</strong> {prova.estimativa && <Selo />}
        </p>
      </header>
      {plano.falta && !dados.respostas.soOMaisImportante && (
        <Aviso tipo="atencao">
          <p>Não cabe tudo até {diaEMes(prova.data)}.</p>
          <Link className="texto-acao" href="/nao-cabe">
            Ver o que dá para fazer
          </Link>
        </Aviso>
      )}
      {mudanca && (
        <Aviso>
          <p>O plano foi refeito hoje.</p>
          <Link className="texto-acao" href="/o-que-mudou">
            Ver o que mudou
          </Link>
        </Aviso>
      )}
      <SemanaEDia dados={dados} plano={plano} escolha={escolha} />
      {/* Na revisão geral, quase tudo já passou: só a semana interessa. */}
      {!emRevisaoGeral && (
        <div className="duas">
          <div className="pilha">
            <ProximasSemanas plano={plano} escolher={escolha.escolher} />
            <Avisos dados={dados} plano={plano} />
          </div>
          <div className="pilha">
            <TempoPorMateria plano={plano} />
            <p className="acoes">
              <Link className="texto-acao" href="/horas">
                Mudar minhas horas
              </Link>
              <Link className="texto-acao" href="/quanto-ja-sabe">
                Mudar o que já sei
              </Link>
            </p>
          </div>
        </div>
      )}
    </Tela>
  );
}

function PlanoPronto({ dados }: { dados: Dados }) {
  const { plano } = dados;
  const cabe = plano !== null && !plano.falta;
  useExigir(cabe, plano ? "/nao-cabe" : "/quanto-ja-sabe");
  return cabe ? <CabeTudo dados={dados} plano={plano} /> : null;
}

function CabeTudo({ dados, plano }: Props) {
  const { prova, revisaoGeral, totalDeAssuntos } = plano;
  const escolha = useDiaEscolhido({ dados, plano });
  const diasDeGeral = revisaoGeral ? diasEntre(revisaoGeral.de, revisaoGeral.ate) + 1 : 0;
  return (
    <Tela passo={{ numero: 4, nome: "plano" }} larga>
      <div className="junto">
        <Titulo>Cabe tudo até {diaEMes(prova.data)}</Titulo>
        <p>
          {totalDeAssuntos === 1 ? "É" : "São"} {dizerAssuntos(totalDeAssuntos)} em {tempo(plano.minutos)}
          {diasDeGeral > 0 && `, com revisão geral ${diasDeGeral === 1 ? "no último dia" : `nos últimos ${diasDeGeral} dias`}`}. {prova.estimativa && <Selo />}
        </p>
      </div>
      <div className="acoes">
        <Button asChild>
          <Link href="/hoje">Começar por hoje</Link>
        </Button>
        <Link className="texto-acao" href="/edital">
          Ver o edital organizado
        </Link>
      </div>
      <SemanaEDia dados={dados} plano={plano} escolha={escolha} titulo />
      <div className="duas">
        <div className="pilha">
          <ProximasSemanas plano={plano} escolher={escolha.escolher} />
          <Avisos dados={dados} plano={plano} />
        </div>
        <TempoPorMateria plano={plano} />
      </div>
    </Tela>
  );
}

const ID_DO_MAPA = "semana-no-mapa";

/** O mapa e, ao lado ou embaixo, as tarefas do dia escolhido. `titulo`: a tela não diz qual é a semana. */
function SemanaEDia({ dados, plano, escolha: { semana, dia, escolher }, titulo = false }: Props & { escolha: Escolha; titulo?: boolean }) {
  const comum = { materias: plano.materias, feitas: dados.progresso.feitas, hoje: dados.hoje };
  const irPara = (posicao: number) => {
    const nova = plano.semanas[posicao];
    if (!nova) return;
    escolher((nova.dias.find((d) => d.data === dados.hoje) ?? nova.dias[0])?.data ?? null);
    anunciar(`Semana ${nova.numero}, ${diaEMes(nova.de)} a ${diaEMes(nova.ate)}, ${tempo(nova.minutos)}`);
  };
  const posicao = semana.numero - 1;
  return (
    <section id={ID_DO_MAPA} tabIndex={-1} aria-label={`Semana ${semana.numero}`}>
      {titulo && (
        <h2>
          Semana {semana.numero} <span className="suave">{diaEMes(semana.de)} a {diaEMes(semana.ate)}</span>
        </h2>
      )}
      {plano.semanas.length > 1 && (
        <div className="semana-nav" role="group" aria-label="Trocar de semana">
          {/* Nas pontas o botão continua no lugar, para o foco do teclado não se perder. */}
          <button type="button" className="texto-acao" aria-disabled={posicao === 0 || undefined} onClick={() => irPara(posicao - 1)}>
            Semana anterior
          </button>
          <button type="button" className="texto-acao" aria-disabled={posicao === plano.semanas.length - 1 || undefined} onClick={() => irPara(posicao + 1)}>
            Próxima semana
          </button>
        </div>
      )}
      {dia && (
        <div className="semana-grade">
          <MapaDaSemana {...comum} dias={semana.dias} dia={dia.data} aoEscolher={escolher} />
          <PainelDoDia {...comum} dia={dia} />
        </div>
      )}
    </section>
  );
}

/** Quantas aparecem antes de "Mostrar todas". */
const PRIMEIRAS = 6;

function ProximasSemanas({ plano, escolher }: { plano: Plano; escolher: (dia: string) => void }) {
  const [todas, setTodas] = useState(false);
  const focar = useFoco();
  const proximas = plano.semanas.slice(plano.semanaDeHoje + 1);
  if (!proximas.length) return null;
  const nomeDa = (id: string) => plano.materias.find((m) => m.id === id)?.nome ?? "";
  return (
    <section>
      <h2>Próximas semanas</h2>
      <ul className="linhas">
        {(todas ? proximas : proximas.slice(0, PRIMEIRAS)).map((s) => {
          const novos = s.dias.flatMap((d) => d.tarefas).filter((t) => t.tipo === "estudo" && !t.continuacao);
          const daSemana = plano.materias.filter((m) => s.dias.some((d) => d.tarefas.some((t) => t.materia === m.id))).map((m) => m.nome);
          return (
            <li key={s.numero}>
              <details>
                <summary id={`semana-${s.numero}`}>
                  <span>
                    <strong>Semana {s.numero}</strong> <span className="suave num">{diaEMes(s.de)} a {diaEMes(s.ate)}, {tempo(s.minutos)}</span>
                    <span className="pequeno suave duas-linhas">{s.revisaoGeral ? "Revisão geral" : daSemana.join(", ") || "Folga"}</span>
                  </span>
                  <Seta />
                </summary>
                <div className="dentro">
                  {s.revisaoGeral ? (
                    <p>Volta às matérias, sem assunto novo.</p>
                  ) : novos.length ? (
                    <>
                      <p className="suave pequeno">Assuntos novos, além das revisões:</p>
                      <ul>
                        {novos.map((t) => (
                          <li key={t.id}>
                            {t.assunto} <span className="suave">({nomeDa(t.materia)})</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p>Sem assunto novo.</p>
                  )}
                  <button
                    type="button"
                    className="texto-acao"
                    onClick={() => {
                      escolher(s.de);
                      focar(ID_DO_MAPA);
                    }}
                  >
                    Ver o mapa desta semana<span className="sr-only">: semana {s.numero}</span>
                  </button>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
      {!todas && proximas.length > PRIMEIRAS && (
        <button
          type="button"
          className="texto-acao"
          onClick={() => {
            setTodas(true);
            focar(`semana-${(proximas[PRIMEIRAS] as Semana).numero}`);
          }}
        >
          Mostrar todas as {proximas.length} semanas
        </button>
      )}
    </section>
  );
}

const RESOLVER: Record<NonNullable<AvisoDoPlano["resolver"]>, string> = { conferir: "/conferir", horas: "/horas" };
const dizerAcao = (a: AvisoDoPlano) => (a.resolver === "horas" ? "Mudar minhas horas" : a.sobre === "peso" ? "Informar o peso" : "Informar");

/** O que o plano precisou supor. */
function Avisos({ dados, plano }: Props) {
  const aceitou = plano.falta !== null && dados.respostas.soOMaisImportante;
  const itens: { texto: string; acao: ReactNode }[] = plano.avisos.map((a) => ({
    texto: a.texto,
    acao: a.resolver && <Link className="texto-acao" href={RESOLVER[a.resolver]}>{dizerAcao(a)}</Link>,
  }));
  if (aceitou) {
    itens.unshift({
      texto: `Você ficou com o mais importante: ${plano.falta?.assuntosQueCabem} dos ${dizerAssuntos(plano.totalDeAssuntos)}.`,
      acao: <Link className="texto-acao" href="/nao-cabe">Ver o que ficou para o fim</Link>,
    });
  }
  return itens.map(({ texto, acao }) => (
    <Aviso key={texto} tipo="atencao">
      <p>{texto}</p>
      {acao}
    </Aviso>
  ));
}

function TempoPorMateria({ plano }: { plano: Plano }) {
  const materias = plano.materias.filter((m) => m.minutos > 0).sort((a, b) => b.minutos - a.minutos);
  const { revisaoGeral } = plano;
  const maior = Math.max(revisaoGeral?.minutos ?? 0, ...materias.map((m) => m.minutos));
  if (!materias.length) return null;
  return (
    <section>
      <h2>Onde vai o seu tempo</h2>
      <p className="suave pequeno">Mais horas para o que vale mais pontos e você conhece menos.</p>
      <ul className="tempo-materias">
        {materias.map((m) => (
          <li key={m.id}>
            <div className="linha">
              <strong>{m.nome}</strong>
              <span className="num">{tempo(m.minutos)}</span>
            </div>
            <p className="suave pequeno">
              {dizerValor(m)}. {NOME_DO_NIVEL[m.nivel]}
            </p>
            <progress className="barra fina" aria-hidden="true" value={m.minutos} max={maior} />
          </li>
        ))}
        {revisaoGeral && (
          <li>
            <div className="linha">
              <strong>
                Revisão geral, {diaEMes(revisaoGeral.de)} a {diaEMes(revisaoGeral.ate)}
              </strong>
              <span className="num">{tempo(revisaoGeral.minutos)}</span>
            </div>
            <progress className="barra fina" aria-hidden="true" value={revisaoGeral.minutos} max={maior} />
          </li>
        )}
      </ul>
    </section>
  );
}
