"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { SaidaDaFalha } from "@/components/falha";
import { dizerTipo, LinhaDeTarefa, LinhaFeita } from "@/components/linha-de-tarefa";
import { MapaDaSemana } from "@/components/mapa-da-semana";
import { Bolha, Capsula, Selo } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, Dia, Plano, Resultado, Tarefa } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { dizerFalhaAoSalvar, SEM_INTERNET, type Falha } from "@/lib/conta";
import { useFoco } from "@/lib/ganchos";
import { dizerAbertos } from "@/lib/mudanca";
import { ehRevisao, separarDia, somarMinutos } from "@/lib/progresso";
import { dataInteira, diaEMes, nomeDoDia, porExtenso, somarDias, tempo } from "@/lib/tempo";
import { cn } from "@/lib/utils";
import { SemPlano } from "@/telas/sem-plano";

/** O tempo de a bolha encher (docs/design.md, Movimento). */
const ENCHER = 240;

export const TelaHoje = () => (
  <ComDados
    titulo="Hoje"
    aba="/hoje"
    larga
    esperando={
      <div className="agora">
        <p role="status">Abrindo seu dia</p>
        <div className="espera-agora" aria-hidden="true">
          <i />
          <i />
          <b />
        </div>
      </div>
    }
    falhou={(tentarDeNovo, oQueFazer) => (
      <Fixa titulo="Não deu para abrir seu dia" alerta>
        <p>Seu plano e seu progresso estão salvos. {oQueFazer}</p>
        <Button onClick={tentarDeNovo}>Tentar de novo</Button>
      </Fixa>
    )}
  >
    {(dados) => (dados.plano ? <Hoje dados={dados} plano={dados.plano} /> : <SemPlano titulo="Hoje" conta={dados.conta} />)}
  </ComDados>
);

/** Mesmo lugar da tarefa de agora, quando não há tarefa. */
function Fixa({ titulo, alerta = false, children }: { titulo: string; alerta?: boolean; children: ReactNode }) {
  return (
    <section className="agora fixa" aria-labelledby="agora" role={alerta ? "alert" : undefined}>
      <h2 id="agora">{titulo}</h2>
      {children}
    </section>
  );
}

function Topo({ dados, plano }: { dados: Dados; plano: Plano }) {
  const { data, estimativa } = plano.prova;
  return (
    <header className="hoje-topo">
      <Titulo>{porExtenso(dados.hoje)}</Titulo>
      {data > dados.hoje && (
        <p className="suave">
          Prova em {diaEMes(data)} {estimativa && <Selo />}
        </p>
      )}
    </header>
  );
}

/** "1h30, começando por uma revisão curta". `null` em folga. */
function dizerDia(dia: Dia | undefined): string | null {
  const primeira = dia?.tarefas[0];
  if (!dia || !primeira) return null;
  return `${tempo(somarMinutos(dia.tarefas))}${primeira.tipo === "revisao" ? ", começando por uma revisão curta" : ""}`;
}

function Hoje({ dados, plano }: { dados: Dados; plano: Plano }) {
  const dias = plano.semanas.flatMap((s) => s.dias);
  const dia = dias.find((d) => d.data === dados.hoje);
  if (plano.prova.data === dados.hoje) {
    return (
      <Tela aba="/hoje" larga>
        <Topo dados={dados} plano={plano} />
        <Fixa titulo="Hoje é a prova">
          <p>Nada de estudo hoje. Confira documento, local e horário no cartão de convocação.</p>
        </Fixa>
      </Tela>
    );
  }
  if (plano.situacao === "encerrado") {
    return (
      <Tela aba="/hoje" larga>
        <Topo dados={dados} plano={plano} />
        <Fixa titulo="A prova já passou">
          <p>Ela foi em {dataInteira(plano.prova.data)}, e este plano terminou. O que você fez continua salvo.</p>
          <Button asChild variante="contorno">
            <Link href="/conferir">A data mudou? Corrigir</Link>
          </Button>
        </Fixa>
      </Tela>
    );
  }
  const amanha = dias.find((d) => d.data === somarDias(dados.hoje, 1));
  if (!dia?.tarefas.length) {
    const nome = nomeDoDia(dados.hoje).toLowerCase();
    const dito = dizerDia(amanha);
    return (
      <Tela aba="/hoje" larga>
        <Topo dados={dados} plano={plano} />
        <Notas dados={dados} plano={plano} />
        <Fixa titulo="Hoje é folga">
          <p>
            Você marcou {nome} sem estudo.{dito && ` Amanhã: ${dito}.`}
            {!amanha && " Amanhã é a prova."}
          </p>
          <Button asChild variante="contorno">
            <Link href="/plano">Ver a semana</Link>
          </Button>
        </Fixa>
      </Tela>
    );
  }
  return <DiaDeEstudo key={dados.hoje} dados={dados} plano={plano} dia={dia} amanha={amanha} />;
}

const tamanho = (assunto: string) => (assunto.length > 90 ? "longo" : assunto.length > 45 ? "medio" : undefined);

function DiaDeEstudo({ dados, plano, dia, amanha }: { dados: Dados; plano: Plano; dia: Dia; amanha: Dia | undefined }) {
  const { progresso, hoje } = dados;
  const { faltam, feitas } = separarDia(dia.tarefas, progresso);
  const [agora, ...depois] = faltam;
  const focar = useFoco();
  const [enchendo, setEnchendo] = useState(false);
  const [mexeu, setMexeu] = useState(false);
  /** O que falhou ao salvar, e por quê. */
  const [falha, setFalha] = useState<{ tipo: "marcar" | "outra"; motivo: Falha } | null>(null);
  const marcando = useRef(false);
  const nomeDa = (t: Tarefa) => plano.materias.find((m) => m.id === t.materia)?.nome ?? "";

  async function gravar(gravacao: Promise<Resultado>, tipo: "marcar" | "outra") {
    const { ok, falha: motivo = SEM_INTERNET } = await gravacao;
    setFalha(ok ? null : { tipo, motivo });
    if (ok) {
      setMexeu(true);
      focar("agora");
    }
    return ok;
  }
  async function marcar(tarefa: Tarefa) {
    if (marcando.current) return; // toque duplo não marca duas
    marcando.current = true;
    setEnchendo(true);
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    await new Promise((pronto) => setTimeout(pronto, parado ? 0 : ENCHER));
    const ok = await gravar(dados.marcar(tarefa.id), "marcar");
    marcando.current = false;
    setEnchendo(false);
    if (ok) anunciar(`${tarefa.assunto}, feita. ${depois[0] ? `Agora: ${depois[0].assunto}.` : "Por hoje é só."}`);
  }
  async function desfazer(tarefa: Tarefa) {
    if (await gravar(dados.desfazer(tarefa.id), "outra")) anunciar(`${tarefa.assunto} aberta de novo.`);
  }
  async function fazerAgora(tarefa: Tarefa) {
    if (await gravar(dados.fazerAgora(tarefa.id), "outra")) window.scrollTo({ top: 0 });
  }

  return (
    <Tela aba="/hoje" larga>
      <Topo dados={dados} plano={plano} />
      {agora && <Notas dados={dados} plano={plano} />}
      <div className="hoje-grade">
        <section className={cn("agora", mexeu && "entrou")} aria-labelledby="agora">
          {/* A chave faz a tarefa nova entrar com o movimento. */}
          <div className="tarefa" key={agora?.id ?? "fim"}>
            <p className="rotulo-agora">{!agora ? "Tudo feito" : ehRevisao(agora) ? "Revise agora" : "Estude agora"}</p>
            <h2 id="agora" tabIndex={-1} className={agora && tamanho(agora.assunto)}>
              {agora ? agora.assunto : "Por hoje é só"}
            </h2>
            {agora ? (
              <div className="meta">
                <Capsula minutos={agora.minutos} revisao={ehRevisao(agora)} />
                <span>
                  <strong>{nomeDa(agora)}</strong>
                  <br />
                  {dizerTipo(agora, hoje)}
                </span>
              </div>
            ) : (
              <p>{!amanha ? "Amanhã é a prova." : amanha.tarefas.length ? `Amanhã: ${dizerDia(amanha)}.` : "Amanhã é folga."}</p>
            )}
          </div>
          {falha && (
            <p role="alert" className="falhou">
              <strong>{dizerFalhaAoSalvar(falha.motivo).titulo}.</strong> {dizerFalhaAoSalvar(falha.motivo).texto} <SaidaDaFalha falha={falha.motivo} aoSalvar />
            </p>
          )}
          {agora && (
            <button type="button" className="botao marcar" onClick={() => void marcar(agora)}>
              <Bolha cheia={enchendo} />
              <span>{falha?.tipo === "marcar" ? "Tentar de novo" : "Marcar como feita"}</span>
            </button>
          )}
        </section>
        <div className="pilha resto-dia">
          {depois.length > 0 && (
            <section>
              <h2>Depois</h2>
              <ul className="tarefas">
                {depois.map((t) => (
                  <LinhaDeTarefa key={t.id} tarefa={t} detalhe={`${nomeDa(t)}${ehRevisao(t) ? ". Revisão" : t.continuacao ? ". Continuação" : ""}`}>
                    <button type="button" className="texto-acao" onClick={() => void fazerAgora(t)}>
                      Fazer agora<span className="sr-only">: {t.assunto}</span>
                    </button>
                  </LinhaDeTarefa>
                ))}
              </ul>
            </section>
          )}
          {feitas.length > 0 && (
            <section>
              <h2>
                Feitas, {feitas.length} de {dia.tarefas.length}
              </h2>
              <ul className="tarefas feitas">
                {feitas.map((t) => (
                  <LinhaFeita key={t.id} tarefa={t} aoDesfazer={() => void desfazer(t)} />
                ))}
              </ul>
            </section>
          )}
          {agora && <p className="suave pequeno">São {tempo(somarMinutos(dia.tarefas))} hoje. O que não der tempo volta para o plano sozinho.</p>}
        </div>
        <section className="semana-ao-lado" aria-labelledby="sua-semana">
          <h2 id="sua-semana">Sua semana</h2>
          <MapaDaSemana dias={plano.semanas[plano.semanaDeHoje]?.dias ?? []} materias={plano.materias} feitas={progresso.feitas} hoje={hoje} dia={hoje} levaPara="/plano" />
        </section>
      </div>
    </Tela>
  );
}

/** O que a pessoa precisa saber antes de estudar: o plano mudou, ou a data é dela. */
function Notas({ dados, plano }: { dados: Dados; plano: Plano }) {
  const { mudanca, prova } = plano;
  return (
    <>
      {mudanca && (
        <Aviso>
          <p>
            {mudanca.diasAbertos.length ? `${dizerAbertos(mudanca.diasAbertos, dados.hoje)}, e o plano já foi refeito.` : "O plano foi refeito com as suas respostas."}
            {!mudanca.prova && ` A prova continua em ${diaEMes(prova.data)}.`}
          </p>
          <Link className="texto-acao" href="/o-que-mudou">
            Ver o que mudou
          </Link>
        </Aviso>
      )}
      {prova.estimativa && (
        <Aviso tipo="atencao">
          <p>A data da prova é uma estimativa sua. Quando sair a oficial, troque aqui e o plano se ajusta.</p>
          <Link className="texto-acao" href="/conferir">
            Já saiu a data oficial?
          </Link>
        </Aviso>
      )}
    </>
  );
}
