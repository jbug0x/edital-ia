"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Aviso } from "@/components/aviso";
import { Campo, lerCampo } from "@/components/campo";
import { CampoData } from "@/components/campo-data";
import { ComDados } from "@/components/com-dados";
import { DadoDoEdital } from "@/components/dado-do-edital";
import { AvisoDeFalha } from "@/components/falha";
import { PaginaDoEdital } from "@/components/pagina-do-edital";
import { Bolha, Selo } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, MateriaConferida, Nivel, Prova, Respostas } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { avisoDePeso, lerPeso, semPesoAResponder } from "@/lib/conferencia";
import { useExigir, useFoco, useSalvar } from "@/lib/ganchos";
import { LIMITES } from "@/lib/limites";
import { dataInteira } from "@/lib/tempo";

const TITULO = "Confira o que lemos";
const DIGITADO = "Data da prova e matérias";
const NOVA = "nova";
/** `visto`: as respostas quando ela foi aberta. `materia`: nula na que ainda não existe. */
type Aberta = { id: string; visto: Respostas | null; materia: MateriaConferida | null };
const idDaPergunta = (id: string) => `falta-${id}`;

export const TelaConferir = () => (
  <ComDados titulo="Seu edital" larga>
    {(dados) => <Conferir dados={dados} />}
  </ComDados>
);

function Conferir({ dados }: { dados: Dados }) {
  const { edital, respostas, responder, paginaDe, plano } = dados;
  const { materias, prova, cargo } = respostas;
  const router = useRouter();
  const focar = useFoco();
  const { falha, ocupado, salvar } = useSalvar();
  // Sem PDF, quem digita tudo é a pessoa.
  const digitado = edital.totalDePaginas === null;
  /** A pessoa tocou em "Mudar": a data volta a ser pergunta, sem apagar a resposta. */
  const [revendoData, setRevendoData] = useState(false);
  const [aberta, setAberta] = useState<Aberta | null>(null);
  // Depois de um aviso de conflito, salvar de novo parte do que está guardado agora.
  if (aberta && !aberta.visto) setAberta({ ...aberta, visto: respostas });
  const [tirada, setTirada] = useState<{ posicao: number; materia: MateriaConferida; nivel: Nivel | undefined } | null>(null);
  const [mostrarResumo, setMostrarResumo] = useState(false);
  useExigir(cargo !== null, "/cargo");

  const faltaData = !prova || revendoData;
  const semPeso = semPesoAResponder(materias);
  // A que está aberta fica na lista, mesmo que outro aparelho a mude ou tire: o que foi digitado não some.
  const certas = materias.filter((m) => !semPeso.includes(m) || m.id === aberta?.id);
  const sumiu = aberta?.materia && !materias.some((m) => m.id === aberta.id) ? [aberta.materia] : [];
  const totalDeAssuntos = materias.reduce((n, m) => n + m.assuntos.length, 0);
  const quantasFaltam = semPeso.length + (faltaData ? 1 : 0);
  const semImagem = [edital.prova && "prova", ...materias.map((m) => m.id)].some((d) => d && paginaDe(d)?.imagem === null);
  const aviso = avisoDePeso(certas.filter((m) => m.situacao !== "incluida"));

  /** Grava, diz o que mudou e leva o foco à pergunta seguinte. */
  async function responderPergunta(parte: Partial<Respostas>, dito: string, dataRespondida = !faltaData): Promise<boolean> {
    if (!(await salvar(responder(parte)))) return false;
    const proxima = dataRespondida ? semPesoAResponder(parte.materias ?? materias)[0]?.id : "prova";
    if (!proxima) setMostrarResumo(false);
    focar(proxima ? idDaPergunta(proxima) : "perguntas");
    anunciar(dito);
    return true;
  }
  async function usarData(nova: Prova) {
    // Se não salvar, a pergunta e a data digitada continuam na tela.
    setRevendoData(true);
    if (await responderPergunta({ prova: nova }, "Data confirmada.", true)) setRevendoData(false);
  }
  const trocar = (id: string, parte: Partial<MateriaConferida>) => materias.map((m) => (m.id === id ? { ...m, ...parte } : m));

  async function salvarMateria(id: string, valor: Partial<MateriaConferida> & Pick<MateriaConferida, "nome" | "questoes" | "peso" | "pesoDispensado" | "assuntos">) {
    const visto = aberta?.visto ?? respostas;
    const antiga = aberta?.materia ?? null;
    const idFinal = antiga ? id : `incluida-${crypto.randomUUID()}`;
    const pronta: MateriaConferida = antiga
      ? { ...antiga, ...valor, situacao: antiga.situacao === "incluida" ? "incluida" : "corrigida" }
      : { ...valor, id: idFinal, pagina: null, paginaDosAssuntos: null, situacao: "incluida" };
    const jaEstava = visto.materias.some((m) => m.id === id);
    const proximas = jaEstava ? visto.materias.map((m) => (m.id === id ? pronta : m)) : [...visto.materias, pronta];
    if (!(await salvar(responder({ materias: proximas }, visto)))) {
      setAberta((atual) => atual && { ...atual, visto: null });
      return;
    }
    setAberta(null);
    focar(`abrir-${idFinal}`);
    anunciar(`${valor.nome} salva.`);
  }
  async function tirar(id: string) {
    if (id === NOVA) {
      setAberta(null);
      focar("adicionar");
      return;
    }
    const posicao = materias.findIndex((m) => m.id === id);
    const materia = materias[posicao];
    if (!materia) return setAberta(null); // outro aparelho já tirou
    if (!(await salvar(responder({ materias: materias.filter((m) => m.id !== id) })))) return;
    setAberta(null);
    setTirada({ posicao, materia, nivel: respostas.niveis[id] });
    focar("devolver");
    anunciar(`${materia.nome} saiu da lista.`);
  }
  async function devolver() {
    if (!tirada) return;
    const { posicao, materia, nivel } = tirada;
    const niveis = { ...respostas.niveis, ...(nivel && { [materia.id]: nivel }) };
    if (!(await salvar(responder({ materias: materias.toSpliced(posicao, 0, materia), niveis })))) return;
    setTirada(null);
    focar(`abrir-${tirada.materia.id}`);
  }
  const abrir = (id: string, materia: MateriaConferida | null) => setAberta(aberta?.id === id ? null : { id, visto: respostas, materia });
  function continuar() {
    if (quantasFaltam || !materias.length) {
      setMostrarResumo(true);
      focar("resumo");
      return;
    }
    router.push(plano ? "/plano" : "/horas");
  }

  return (
    <Tela larga passo={{ numero: 2, nome: "conferir" }} aba={plano ? "/edital" : undefined}>
      <div className="junto">
        <Titulo>{digitado ? DIGITADO : TITULO}</Titulo>
        <p>
          {[cargo, edital.orgao].filter(Boolean).join(", ")}.
          {dados.conta && (
            <>
              {" "}
              <Link className="texto-acao" href="/cargo">
                Corrigir<span className="sr-only"> o cargo ou o órgão</span>
              </Link>
            </>
          )}
        </p>
      </div>
      {semImagem && (
        <Aviso>
          <p>Passaram mais de 7 dias, e apagamos as imagens das páginas. Os dados e os números das páginas continuam aqui.</p>
        </Aviso>
      )}
      <AvisoDeFalha falha={falha} aoSalvar />
      {mostrarResumo && (quantasFaltam > 0 || !materias.length) && (
        <Aviso tipo="erro" id="resumo" titulo={quantasFaltam === 1 ? "Falta uma resposta" : quantasFaltam ? `Faltam ${quantasFaltam} respostas` : "Falta matéria"}>
          {!materias.length && <p>{digitado ? "Adicione pelo menos uma matéria." : "Deixe pelo menos uma matéria na lista."}</p>}
          <ul>
            {[...(faltaData ? [["prova", "Confirme a data da prova"]] : []), ...semPeso.map((m) => [m.id, `Informe o peso de ${m.nome}`])].map(([id, texto]) => (
              <li key={id}>
                <button type="button" className="texto-acao" onClick={() => focar(idDaPergunta(id ?? ""))}>
                  {texto}
                </button>
              </li>
            ))}
          </ul>
        </Aviso>
      )}
      <div className="conferir-grade">
        <div id="perguntas" className="perguntas" tabIndex={-1}>
          <h2>{digitado ? "Data da prova" : quantasFaltam ? "Só você pode responder" : "Tudo respondido"}</h2>
          {faltaData && <PerguntaDaData dados={dados} aoUsar={(p) => void usarData(p)} aoCorrigir={() => focar("data-dia")} />}
          {semPeso.map((m) => (
            <PerguntaDoPeso
              key={m.id}
              materia={m}
              dados={dados}
              focar={focar}
              aoInformar={(peso) => void responderPergunta({ materias: trocar(m.id, { peso, situacao: "corrigida" }) }, `Peso ${peso} em ${m.nome}.`)}
              aoDispensar={() => void responderPergunta({ materias: trocar(m.id, { pesoDispensado: true }) }, `${m.nome} conta igual às outras matérias.`)}
            />
          ))}
          {!faltaData && (
            <div className="respondida">
              <Bolha cheia mini />
              <p>
                Prova em <strong>{dataInteira(prova.data)}</strong> {prova.estimativa ? <Selo /> : <span className="suave">{digitado ? "informada" : "confirmada"} por você</span>}
              </p>
              <button
                type="button"
                className="texto-acao"
                onClick={() => {
                  setRevendoData(true);
                  focar(idDaPergunta("prova"));
                }}
              >
                Mudar<span className="sr-only"> a data da prova</span>
              </button>
            </div>
          )}
        </div>
        <section aria-labelledby="ja-veio">
          <h2 id="ja-veio">{digitado ? "Matérias do edital" : "Já veio do edital"}</h2>
          <p className="suave pequeno">
            {digitado && !materias.length
              ? "Adicione cada matéria com as questões, o peso e os assuntos que estão no edital."
              : `${materias.length} ${materias.length === 1 ? "matéria" : "matérias"}. ${digitado ? "Toque em uma para corrigir." : "Toque para ver a página e corrigir."}`}
          </p>
          {aviso && (
            <Aviso tipo="atencao">
              <p>{aviso}</p>
            </Aviso>
          )}
          {tirada && (
            <Aviso className="linha">
              <span>{tirada.materia.nome} saiu.</span>
              <button type="button" id="devolver" className="texto-acao" onClick={() => void devolver()}>
                Desfazer
              </button>
            </Aviso>
          )}
          <ul className="linhas">
            {[...certas, ...sumiu, ...(aberta?.id === NOVA ? [null] : [])].map((m) => {
              const id = m?.id ?? NOVA;
              return (
                <DadoDoEdital
                  key={id}
                  id={id}
                  materia={m}
                  pagina={paginaDe(id)}
                  aberta={aberta?.id === id}
                  outrosAssuntos={totalDeAssuntos - (materias.find((x) => x.id === id)?.assuntos.length ?? 0)}
                  ocupado={ocupado}
                  aoAbrir={() => abrir(id, m)}
                  aoSalvar={(valor) => void salvarMateria(id, valor)}
                  aoTirar={() => void tirar(id)}
                />
              );
            })}
          </ul>
          {materias.length < LIMITES.materias ? (
            <button
              type="button"
              id="adicionar"
              className="texto-acao"
              onClick={() => {
                setAberta({ id: NOVA, visto: respostas, materia: null });
                focar("nome");
              }}
            >
              {digitado && !materias.length ? "Adicionar a primeira matéria" : "Falta uma matéria? Adicionar"}
            </button>
          ) : (
            <p className="suave pequeno">Cabem até {LIMITES.materias} matérias em um edital.</p>
          )}
        </section>
      </div>
      <div className="fim-conferir">
        <Button largo variante={quantasFaltam ? "contorno" : "cheio"} onClick={continuar}>
          {quantasFaltam ? "Continuar" : "Está tudo certo"}
        </Button>
      </div>
    </Tela>
  );
}

function PerguntaDaData({ dados, aoUsar, aoCorrigir }: { dados: Dados; aoUsar: (prova: Prova) => void; aoCorrigir: () => void }) {
  const { edital, respostas, hoje, paginaDe } = dados;
  const lida = edital.prova;
  const digitado = edital.totalDePaginas === null;
  const [corrigindo, setCorrigindo] = useState(!lida);
  const pagina = paginaDe("prova");
  return (
    <section className="pergunta">
      <h3 id={idDaPergunta("prova")} tabIndex={-1}>
        {digitado ? "Quando é a prova?" : lida ? `A prova é em ${dataInteira(lida)}?` : "Que data vamos usar para a prova?"}
      </h3>
      {lida ? (
        pagina && <PaginaDoEdital pagina={pagina} />
      ) : digitado ? (
        <p>Copie a data do edital. Se ela ainda não saiu, ponha a que você imagina e marque que é uma estimativa.</p>
      ) : (
        <p>Procuramos nas {edital.totalDePaginas} páginas e não achamos a data. Muitas vezes ela sai depois, em outro aviso.</p>
      )}
      <p>O plano termina nessa data.{!digitado && " Por isso ela só vale depois do seu sim."}</p>
      {corrigindo || !lida ? (
        <CampoData
          legenda={digitado ? "Data da prova" : lida ? "Data certa" : "Sua data"}
          inicial={respostas.prova?.data ?? lida}
          estimativa={respostas.prova?.estimativa ?? (!lida && !digitado)}
          hoje={hoje}
          aoUsar={aoUsar}
        />
      ) : (
        <div className="respostas">
          <button type="button" className="resposta" onClick={() => aoUsar({ data: lida, estimativa: false })}>
            <Bolha>S</Bolha>
            <span>Sim, é esta</span>
          </button>
          <button
            type="button"
            className="resposta"
            onClick={() => {
              setCorrigindo(true);
              aoCorrigir();
            }}
          >
            <Bolha>N</Bolha>
            <span>Não, corrigir</span>
          </button>
        </div>
      )}
    </section>
  );
}

type PropsDoPeso = {
  materia: MateriaConferida;
  dados: Dados;
  focar: (id: string) => void;
  aoInformar: (peso: number) => void;
  aoDispensar: () => void;
};

function PerguntaDoPeso({ materia, dados, focar, aoInformar, aoDispensar }: PropsDoPeso) {
  const [outro, setOutro] = useState(false);
  const [erro, setErro] = useState<string>();
  const pagina = dados.paginaDe(materia.id);
  const idDoCampo = `peso-${materia.id}`;

  function usarOutro(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const lido = lerPeso(lerCampo(evento.currentTarget, idDoCampo));
    if ("peso" in lido) {
      aoInformar(lido.peso);
      return;
    }
    setErro(lido.erro);
    focar(idDoCampo);
  }
  return (
    <section className="pergunta">
      <h3 id={idDaPergunta(materia.id)} tabIndex={-1}>
        Qual é o peso de {materia.nome}?
      </h3>
      <p>
        Achamos a matéria{materia.questoes !== null && ` e as ${materia.questoes} questões`}. O peso está em branco.
      </p>
      {pagina && <PaginaDoEdital pagina={pagina} />}
      {outro ? (
        <form onSubmit={usarOutro} noValidate className="pilha">
          <Campo id={idDoCampo} rotulo="Peso" curto inputMode="decimal" erro={erro} />
          <Button type="submit">Usar este peso</Button>
        </form>
      ) : (
        <div className="respostas pesos" role="group" aria-label={`Peso de ${materia.nome}`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" className="resposta" aria-label={`Peso ${n}`} onClick={() => aoInformar(n)}>
              <Bolha>{n}</Bolha>
            </button>
          ))}
          <button
            type="button"
            className="texto-acao"
            onClick={() => {
              setOutro(true);
              focar(idDoCampo);
            }}
          >
            Outro peso
          </button>
        </div>
      )}
      <Button variante="contorno" onClick={aoDispensar}>
        O edital não diz o peso
      </Button>
      <p className="pequeno suave">Sem peso, {materia.nome} conta igual às outras matérias, e o plano avisa.</p>
    </section>
  );
}
