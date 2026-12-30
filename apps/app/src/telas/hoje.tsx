"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import { Cabe } from "@/components/cabe";
import { ComDados } from "@/components/com-dados";
import { SaidaDaFalha } from "@/components/falha";
import { classesDoLivro, dizerTipo, Gato, tamanho } from "@/components/livro";
import { Prateleira } from "@/components/prateleira";
import { Selo } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, Dia, EditaisDaConta, Plano, Resultado, Tarefa } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { tam } from "@/lib/capas";
import { dizerFalhaAoSalvar, SEM_INTERNET, type Falha } from "@/lib/conta";
import { useFoco } from "@/lib/ganchos";
import { etapaDe, pdfPendente } from "@/lib/leitura";
import { dizerAbertos } from "@/lib/mudanca";
import { ehRevisao, separarDia, somarMinutos } from "@/lib/progresso";
import { dataInteira, diaEMes, nomeDoDia, porExtenso, somarDias, tempo } from "@/lib/tempo";
import { cn } from "@/lib/utils";
import { SemPlano } from "@/telas/sem-plano";

/** O tempo de o livro sair da pilha (docs/design.md, Movimento). */
const GUARDAR = 240;

export const TelaHoje = () => (
  <ComDados
    titulo="Hoje"
    aba="/hoje"
    esperando={
      <>
        <p role="status">Abrindo seu dia</p>
        <div className="mesa tam-8" aria-hidden="true">
          <div className="espera-agora">
            <i />
            <i />
          </div>
        </div>
      </>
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

/** Quando não há tarefa: o recado no lugar da pilha, na mesma tábua. */
function Fixa({ titulo, alerta = false, prova, folga = false, children }: { titulo: string; alerta?: boolean; prova?: Plano["prova"]; folga?: boolean; children: ReactNode }) {
  return (
    <div className="mesa tam-4">
      <section className="recado" aria-labelledby="agora" role={alerta ? "alert" : undefined}>
        <h2 id="agora">{titulo}</h2>
        {children}
      </section>
      {folga ? <Gato /> : prova && <Aparador prova={prova} />}
    </div>
  );
}

/** A data da prova, segurando os livros na ponta da tábua. */
const Aparador = ({ prova }: { prova: Plano["prova"] }) => (
  <p className="aparador">
    <span>Prova em</span> <b>{diaEMes(prova.data)}</b>
    {prova.estimativa && <Selo />}
  </p>
);

const Topo = ({ dados }: { dados: Dados }) => (
  <>
    <header className="data-de-hoje">
      <Titulo>{porExtenso(dados.hoje)}</Titulo>
    </header>
    {dados.conta && <DoPdf conta={dados.conta} />}
  </>
);

/** Quem já tem um plano e enviou outro edital acha o caminho por aqui. */
function DoPdf({ conta: { lista, envio } }: { conta: EditaisDaConta }) {
  const pdf = pdfPendente(lista);
  const etapa = pdf && etapaDe(pdf);
  if (envio.situacao !== "enviando" && !etapa) return null;
  const [texto, acao, href] =
    envio.situacao === "enviando"
      ? ["O PDF do outro edital ainda está sendo enviado.", "Ver o envio", "/enviar"]
      : [
          etapa === "falhou" ? "Não deu para ler o PDF que você enviou." : etapa === "lida" ? "O PDF que você enviou está lido. Falta passar os dados." : "Estamos lendo o PDF que você enviou.",
          etapa === "falhou" ? "Ver o que fazer" : etapa === "lida" ? "Continuar" : "Ver a leitura",
          `/lendo?edital=${pdf?.id}`,
        ];
  return (
    <Aviso>
      <p>{texto}</p>
      <Link className="texto-acao" href={href}>
        {acao}
      </Link>
    </Aviso>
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
      <Tela aba="/hoje">
        <Topo dados={dados} />
        <Fixa titulo="Hoje é a prova">
          <p>Nada de estudo hoje. Confira documento, local e horário no cartão de convocação.</p>
        </Fixa>
      </Tela>
    );
  }
  if (plano.situacao === "encerrado") {
    return (
      <Tela aba="/hoje">
        <Topo dados={dados} />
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
      <Tela aba="/hoje">
        <Topo dados={dados} />
        <Notas dados={dados} plano={plano} />
        <Fixa titulo="Hoje é folga" folga>
          <p>
            Você marcou {nome} sem estudo.{dito && ` Amanhã: ${dito}.`}
            {!amanha && " Amanhã é a prova."}
          </p>
          <Button asChild variante="contorno">
            <Link href="/plano">Ver a semana</Link>
          </Button>
        </Fixa>
        <SuaSemana dados={dados} plano={plano} />
      </Tela>
    );
  }
  return <DiaDeEstudo key={dados.hoje} dados={dados} plano={plano} dia={dia} amanha={amanha} />;
}

const SuaSemana = ({ dados, plano }: { dados: Dados; plano: Plano }) => (
  <section className="bloco" aria-labelledby="sua-semana">
    <h2 id="sua-semana">Sua semana</h2>
    <Prateleira
      dias={plano.semanas[plano.semanaDeHoje]?.dias ?? []}
      materias={plano.materias}
      feitas={dados.progresso.feitas}
      hoje={dados.hoje}
      prova={plano.prova.data}
      levaPara="/plano"
    />
    <p>
      <Link className="texto-acao" href="/plano">
        Ver o plano até a prova
      </Link>
    </p>
  </section>
);

function DiaDeEstudo({ dados, plano, dia, amanha }: { dados: Dados; plano: Plano; dia: Dia; amanha: Dia | undefined }) {
  const { progresso, hoje } = dados;
  const { faltam, feitas } = separarDia(dia.tarefas, progresso);
  const [agora, ...depois] = faltam;
  const focar = useFoco();
  const [saindo, setSaindo] = useState(false);
  const [mexeu, setMexeu] = useState(false);
  /** O que falhou ao salvar, e por quê. */
  const [falha, setFalha] = useState<{ tipo: "marcar" | "outra"; motivo: Falha } | null>(null);
  const marcando = useRef(false);
  const materiaDa = (t: Tarefa) => plano.materias.find((m) => m.id === t.materia);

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
    setSaindo(true);
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    await new Promise((pronto) => setTimeout(pronto, parado ? 0 : GUARDAR));
    const ok = await gravar(dados.marcar(tarefa.id), "marcar");
    marcando.current = false;
    setSaindo(false);
    if (ok) anunciar(`${tarefa.assunto}, feita. ${depois[0] ? `Agora: ${depois[0].assunto}.` : "Por hoje é só."}`);
  }
  async function desfazer(tarefa: Tarefa) {
    if (await gravar(dados.desfazer(tarefa.id), "outra")) anunciar(`${tarefa.assunto} aberta de novo.`);
  }
  async function fazerAgora(tarefa: Tarefa) {
    if (await gravar(dados.fazerAgora(tarefa.id), "outra")) window.scrollTo({ top: 0 });
  }

  return (
    <Tela aba="/hoje">
      <Topo dados={dados} />
      {agora && <Notas dados={dados} plano={plano} />}
      <div className={cn("mesa", tam(somarMinutos(faltam)))}>
        <div>
          {agora ? (
            // A chave faz a tarefa nova entrar com o movimento.
            <section key={agora.id} className={cn("agora", classesDoLivro(agora, materiaDa(agora)), mexeu && "puxou", saindo && "saindo")} aria-labelledby="agora">
              <p className="rotulo">{ehRevisao(agora) ? "Revise agora" : "Estude agora"}</p>
              <h2 id="agora" tabIndex={-1} className={tamanho(agora.assunto)}>
                <Cabe>{agora.assunto}</Cabe>
              </h2>
              <p className="ficha">
                <b>{tempo(agora.minutos)}</b>{" "}
                <span>
                  {materiaDa(agora)?.nome}. {dizerTipo(agora, hoje)}
                </span>
              </p>
              <button type="button" className="botao marcar" data-ocupado={saindo ? "" : undefined} onClick={() => void marcar(agora)}>
                {falha?.tipo === "marcar" ? "Tentar de novo" : "Marcar como feita"}
              </button>
              {falha && <Falhou motivo={falha.motivo} />}
            </section>
          ) : (
            <section className="recado" aria-labelledby="agora">
              <h2 id="agora" tabIndex={-1}>
                Por hoje é só
              </h2>
              <p>{!amanha ? "Amanhã é a prova." : amanha.tarefas.length ? `Amanhã: ${dizerDia(amanha)}.` : "Amanhã é folga."}</p>
              {falha && <Falhou motivo={falha.motivo} />}
            </section>
          )}
          {depois.length > 0 && (
            <section>
              <h2 className="sr-only">Depois</h2>
              <ul className="depois">
                {depois.map((t) => (
                  <li key={t.id} className={classesDoLivro(t, materiaDa(t))}>
                    <h3 className={cn("titulo", tamanho(t.assunto))}>{t.assunto}</h3>
                    <p className="nota">
                      {tempo(t.minutos)}, {materiaDa(t)?.nome}
                      {ehRevisao(t) ? ". Revisão" : t.continuacao ? ". Continuação" : ""}
                    </p>
                    <button type="button" className="texto-acao" onClick={() => void fazerAgora(t)}>
                      Fazer agora<span className="sr-only">: {t.assunto}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="canto">
          {feitas.length > 0 && (
            <section>
              <h2>
                Feitas, {feitas.length} de {dia.tarefas.length}
              </h2>
              <ul className="lidos">
                {feitas.map((t) => (
                  <li key={t.id} className={cn(classesDoLivro(t, materiaDa(t), true), mexeu && "guardou")}>
                    <span className={cn("titulo", tamanho(t.assunto))}>{t.assunto}</span>
                    <button type="button" className="texto-acao" onClick={() => void desfazer(t)}>
                      Desfazer<span className="sr-only">: {t.assunto}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Aparador prova={plano.prova} />
        </div>
      </div>
      {agora && <p className="suave no-pe">São {tempo(somarMinutos(dia.tarefas))} hoje. O que não der tempo volta para o plano sozinho.</p>}
      <SuaSemana dados={dados} plano={plano} />
    </Tela>
  );
}

const Falhou = ({ motivo }: { motivo: Falha }) => (
  <p role="alert">
    <strong>{dizerFalhaAoSalvar(motivo).titulo}.</strong> {dizerFalhaAoSalvar(motivo).texto} <SaidaDaFalha falha={motivo} aoSalvar />
  </p>
);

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
