"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { dizerPeso, dizerQuestoes } from "@/components/dado-do-edital";
import { EsqueletoDoMapa, MapaDaSemana, PainelDoDia } from "@/components/mapa-da-semana";
import { NOME_DO_NIVEL } from "@/components/nivel";
import { Selo } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, Plano } from "@/dados/tipos";
import { avisoDePeso } from "@/lib/conferencia";
import { useExigir } from "@/lib/ganchos";
import { somarMinutos } from "@/lib/progresso";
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
    falhou={(tentarDeNovo) => (
      <Aviso tipo="erro" titulo="Não deu para abrir sua semana">
        <p>Seu plano está salvo. Confira a internet e tente de novo.</p>
        <Button variante="contorno" onClick={tentarDeNovo}>
          Tentar de novo
        </Button>
      </Aviso>
    )}
  >
    {(dados) => (dados.plano ? <SemanaNoMapa dados={dados} plano={dados.plano} /> : <SemPlano titulo="Plano" />)}
  </ComDados>
);

export const TelaPlanoPronto = () => (
  <ComDados titulo="Seu plano" larga>
    {(dados) => <PlanoPronto dados={dados} />}
  </ComDados>
);

type Props = { dados: Dados; plano: Plano };

function SemanaNoMapa({ dados, plano }: Props) {
  const { semana, prova } = plano;
  const refeita = plano.refeitoPor !== null;
  const minutos = somarMinutos(semana.dias.flatMap((d) => d.tarefas));
  return (
    <Tela aba="/plano" larga>
      <header className="hoje-topo">
        <Titulo>
          Semana {semana.numero} de {plano.totalDeSemanas}
        </Titulo>
        <p className="suave">
          {diaEMes(semana.de)} a {diaEMes(semana.ate)}
          {refeita ? ". Refeita hoje" : `, ${tempo(minutos)}`}
          {semana.revisaoGeral && ". Revisão geral"}. Prova em <strong>{dataInteira(prova.data)}</strong> {prova.estimativa && <Selo />}
        </p>
      </header>
      {plano.falta && (
        <Aviso tipo="atencao">
          <p>Não cabe tudo até {diaEMes(prova.data)}.</p>
          <Link className="texto-acao" href="/nao-cabe">
            Ver o que dá para fazer
          </Link>
        </Aviso>
      )}
      <Semana dados={dados} plano={plano} />
      {/* Na revisão geral, quase tudo já passou: só a semana interessa. */}
      {!semana.revisaoGeral && (
        <div className="duas">
          <div className="pilha">
            <SemanasSeguintes plano={plano} />
            <AvisoDePeso plano={plano} />
          </div>
          <div className="pilha">
            <TempoPorMateria plano={plano} />
            <p>
              <Link className="texto-acao" href="/horas">
                Mudar minhas horas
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
  if (!cabe) return null;
  const { prova, revisaoGeral, gratisAte } = plano;
  return (
    <Tela passo={{ numero: 4, nome: "plano" }} larga>
      <div className="junto">
        <Titulo>Cabe tudo até {diaEMes(prova.data)}</Titulo>
        <p>
          São {plano.totalDeAssuntos} assuntos em {tempo(plano.minutos)}, com revisão geral nos últimos {diasEntre(revisaoGeral.de, revisaoGeral.ate) + 1} dias.
          {gratisAte && " A primeira semana é grátis."} {prova.estimativa && <Selo />}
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
      <Semana dados={dados} plano={plano} />
      <div className="duas">
        <div className="pilha">
          <SemanasSeguintes plano={plano} />
          <AvisoDePeso plano={plano} />
        </div>
        <TempoPorMateria plano={plano} />
      </div>
    </Tela>
  );
}

/** O mapa e, ao lado ou embaixo, as tarefas do dia escolhido. */
function Semana({ dados, plano }: Props) {
  const { dias } = plano.semana;
  const pedido = useSearchParams().get("dia");
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const dia = [escolhido, pedido, dados.hoje].map((data) => dias.find((d) => d.data === data)).find((d) => d !== undefined) ?? dias[0];
  if (!dia) return null;
  const comum = { materias: plano.materias, feitas: dados.progresso.feitas, hoje: dados.hoje };
  return (
    <div className="semana-grade">
      <MapaDaSemana {...comum} dias={dias} dia={dia.data} aoEscolher={setEscolhido} />
      <PainelDoDia {...comum} dia={dia} />
    </div>
  );
}

function SemanasSeguintes({ plano }: { plano: Plano }) {
  if (!plano.gratisAte) return null;
  const { semana, revisaoGeral } = plano;
  const restante = plano.minutos - somarMinutos(semana.dias.flatMap((d) => d.tarefas));
  return (
    <section className="junto">
      <h2>
        Semanas {semana.numero + 1} a {plano.totalDeSemanas}
      </h2>
      <p>
        Já estão calculadas: {tempo(restante)} de estudo, com revisão geral de {diaEMes(revisaoGeral.de)} a {diaEMes(revisaoGeral.ate)}. Abrem com a assinatura.
      </p>
    </section>
  );
}

function AvisoDePeso({ plano }: { plano: Plano }) {
  const aviso = avisoDePeso(plano.materias);
  if (!aviso) return null;
  const nenhum = plano.materias.every((m) => m.peso === null);
  return (
    <Aviso tipo="atencao">
      <p>{aviso}</p>
      {!nenhum && (
        <Link className="texto-acao" href="/conferir">
          Informar o peso
        </Link>
      )}
    </Aviso>
  );
}

function TempoPorMateria({ plano }: { plano: Plano }) {
  const materias = plano.materias.filter((m) => m.minutos > 0).sort((a, b) => b.minutos - a.minutos);
  const maior = Math.max(plano.revisaoGeral.minutos, ...materias.map((m) => m.minutos));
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
              {dizerQuestoes(m.questoes)}, {dizerPeso(m.peso)}. {NOME_DO_NIVEL[m.nivel]}
            </p>
            <progress className="barra fina" aria-hidden="true" value={m.minutos} max={maior} />
          </li>
        ))}
        <li>
          <div className="linha">
            <strong>
              Revisão geral, {diaEMes(plano.revisaoGeral.de)} a {diaEMes(plano.revisaoGeral.ate)}
            </strong>
            <span className="num">{tempo(plano.revisaoGeral.minutos)}</span>
          </div>
          <progress className="barra fina" aria-hidden="true" value={plano.revisaoGeral.minutos} max={maior} />
        </li>
      </ul>
    </section>
  );
}
