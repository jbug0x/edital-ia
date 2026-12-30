"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { dizerAssuntos, dizerValor } from "@/components/dado-do-edital";
import { Estante } from "@/components/estante";
import { NOME_DO_NIVEL } from "@/components/nivel";
import { PilhaDoDia, Prateleira, PrateleiraVazia } from "@/components/prateleira";
import { Selo, Seta } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { AvisoDoPlano, Dados, MateriaDoPlano, Plano, Semana } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { tamRelativo } from "@/lib/capas";
import { useExigir, useFoco } from "@/lib/ganchos";
import { dataInteira, diaEMes, diasEntre, tempo } from "@/lib/tempo";
import { cn } from "@/lib/utils";
import { SemPlano } from "@/telas/sem-plano";

export const TelaPlano = () => (
  <ComDados
    titulo="Sua semana"
    aba="/plano"
    esperando={
      <>
        <p role="status">Abrindo sua semana</p>
        <PrateleiraVazia />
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
    {(dados) => (dados.plano ? <ASemana dados={dados} plano={dados.plano} /> : <SemPlano titulo="Plano" conta={dados.conta} />)}
  </ComDados>
);

export const TelaPlanoPronto = () => (
  <ComDados titulo="Seu plano">
    {(dados) => <PlanoPronto dados={dados} />}
  </ComDados>
);

type Props = { dados: Dados; plano: Plano };

/** O dia escolhido, que diz também a semana da prateleira. */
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

function ASemana({ dados, plano }: Props) {
  const { prova, mudanca, situacao } = plano;
  const escolha = useDiaEscolhido({ dados, plano });
  const { semana } = escolha;
  const emRevisaoGeral = situacao === "encerrado" || plano.semanas[plano.semanaDeHoje]?.revisaoGeral;
  return (
    <Tela aba="/plano">
      <header className="cabeca">
        <Titulo>
          Semana {semana.numero} de {plano.semanas.length}
        </Titulo>
        <div>
          <p>
            {diaEMes(semana.de)} a {diaEMes(semana.ate)}, {tempo(semana.minutos)}
            {semana.revisaoGeral && ". Revisão geral"}. Prova em <strong>{dataInteira(prova.data)}</strong> {prova.estimativa && <Selo />}
          </p>
        </div>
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
        <Restante dados={dados} plano={plano} escolha={escolha} desde={plano.semanaDeHoje}>
          <p className="acoes">
            <Link className="texto-acao" href="/horas">
              Mudar minhas horas
            </Link>
            <Link className="texto-acao" href="/quanto-ja-sabe">
              Mudar o que já sei
            </Link>
          </p>
        </Restante>
      )}
    </Tela>
  );
}

/** Da semana escolhida até o dia da prova, e para onde vai o tempo. */
function Restante({ dados, plano, escolha, desde, children }: Props & { escolha: Escolha; desde: number; children?: ReactNode }) {
  const focar = useFoco();
  return (
    <>
      {/* Na última semana, a prateleira de cima já é o plano inteiro. */}
      {desde < plano.semanas.length - 1 && (
      <section className="bloco">
        <h2>Até a prova</h2>
        <p className="intro">Aqui os livros estão em pé, e a largura é o tempo de cada matéria na semana.</p>
        <Estante
          plano={plano}
          semanas={plano.semanas.slice(desde)}
          atual={plano.semanas[plano.semanaDeHoje]?.numero}
          aoEscolher={(s) => {
            escolha.escolher(s.de);
            focar(ID_DA_SEMANA);
          }}
        />
      </section>
      )}
      <div className="bloco colunas">
        <TempoPorMateria plano={plano} />
        <div className="pilha-de-blocos">
          <Avisos dados={dados} plano={plano} />
          {children}
        </div>
      </div>
    </>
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
    <Tela passo={{ numero: 4, nome: "plano" }}>
      <header className="cabeca">
        <Titulo>Cabe tudo até {diaEMes(prova.data)}</Titulo>
        <div>
        <p>
          {totalDeAssuntos === 1 ? "É" : "São"} {dizerAssuntos(totalDeAssuntos)} em {tempo(plano.minutos)}
          {diasDeGeral > 0 && `, com revisão geral ${diasDeGeral === 1 ? "no último dia" : `nos últimos ${diasDeGeral} dias`}`}. {prova.estimativa && <Selo />}
        </p>
      <div className="acoes">
        <Button asChild>
          <Link href="/hoje">Começar por hoje</Link>
        </Button>
        <Link className="texto-acao" href="/edital">
          Ver o edital organizado
        </Link>
      </div>
        </div>
      </header>
      <SemanaEDia dados={dados} plano={plano} escolha={escolha} titulo />
      <Restante dados={dados} plano={plano} escolha={escolha} desde={0} />
    </Tela>
  );
}

const ID_DA_SEMANA = "semana-escolhida";

/** A prateleira da semana e, embaixo, as tarefas do dia escolhido. `titulo`: a tela não diz qual é a semana. */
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
    <section id={ID_DA_SEMANA} className={cn("semana-escolhida", titulo && "bloco")} tabIndex={-1} aria-label={`Semana ${semana.numero}`}>
      {titulo && (
        <h2>
          Semana {semana.numero} <span className="quando-e">{diaEMes(semana.de)} a {diaEMes(semana.ate)}</span>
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
        <>
          <Prateleira {...comum} dias={semana.dias} prova={plano.prova.data} dia={dia.data} aoEscolher={escolher} />
          <PilhaDoDia {...comum} dia={dia} />
        </>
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
  // Com muitas matérias, as de menos tempo ficam fechadas.
  const visiveis = materias.length > 10 ? 8 : materias.length;
  if (!materias.length) return null;
  return (
    <section>
      <h2>Onde vai o seu tempo</h2>
      <p className="intro">Mais horas para o que vale mais pontos e você conhece menos.</p>
      <ul className="tempo-materias">
        {materias.slice(0, visiveis).map((m) => (
          <TempoDaMateria key={m.id} m={m} maior={maior} />
        ))}
        {revisaoGeral && (
          <li>
            <div className="linha">
              <strong>
                Revisão geral, {diaEMes(revisaoGeral.de)} a {diaEMes(revisaoGeral.ate)}
              </strong>
              <span className="num">{tempo(revisaoGeral.minutos)}</span>
            </div>
            <i className={cn("comprido geral", tamRelativo(revisaoGeral.minutos, maior))} aria-hidden="true" />
          </li>
        )}
      </ul>
      {visiveis < materias.length && (
        <details className="outras-materias">
          <summary>
            <span>Ver as outras {materias.length - visiveis} matérias</span>
            <Seta />
          </summary>
          <ul className="tempo-materias">
            {materias.slice(visiveis).map((m) => (
              <TempoDaMateria key={m.id} m={m} maior={maior} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

const TempoDaMateria = ({ m, maior }: { m: MateriaDoPlano; maior: number }) => (
  <li>
    <div className="linha">
      <strong>{m.nome}</strong>
      <span className="num">{tempo(m.minutos)}</span>
    </div>
    <p className="suave pequeno">
      {dizerValor(m)}. {NOME_DO_NIVEL[m.nivel]}
    </p>
    <i className={cn("comprido", m.capa, tamRelativo(m.minutos, maior))} aria-hidden="true" />
  </li>
);
