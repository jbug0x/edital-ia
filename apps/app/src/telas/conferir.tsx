"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Aviso, FalhaAoSalvar } from "@/components/aviso";
import { Campo, lerCampo } from "@/components/campo";
import { CampoData } from "@/components/campo-data";
import { ComDados } from "@/components/com-dados";
import { DadoDoEdital } from "@/components/dado-do-edital";
import { PaginaDoEdital } from "@/components/pagina-do-edital";
import { Bolha, Selo } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, MateriaConferida, Prova, Respostas } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { avisoDePeso, lerPeso, semPesoAResponder } from "@/lib/conferencia";
import { useExigir, useFoco, useSalvar } from "@/lib/ganchos";
import { dataInteira } from "@/lib/tempo";

const TITULO = "Confira o que lemos";
const NOVA = "nova";
const idDaPergunta = (id: string) => `falta-${id}`;

export const TelaConferir = () => (
  <ComDados titulo={TITULO} larga>
    {(dados) => <Conferir dados={dados} />}
  </ComDados>
);

function Conferir({ dados }: { dados: Dados }) {
  const { edital, respostas, responder, paginaDe, plano } = dados;
  const { materias, prova, cargo } = respostas;
  const router = useRouter();
  const focar = useFoco();
  const { falhou, salvar } = useSalvar();
  /** A pessoa tocou em "Mudar": a data volta a ser pergunta, sem apagar a resposta. */
  const [revendoData, setRevendoData] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [tirada, setTirada] = useState<{ posicao: number; materia: MateriaConferida } | null>(null);
  const [mostrarResumo, setMostrarResumo] = useState(false);
  useExigir(cargo !== null, "/cargo");

  const faltaData = !prova || revendoData;
  const semPeso = semPesoAResponder(materias);
  const certas = materias.filter((m) => !semPeso.includes(m));
  const quantasFaltam = semPeso.length + (faltaData ? 1 : 0);
  const semImagem = [edital.prova && "prova", ...materias.map((m) => m.id)].some((d) => d && paginaDe(d)?.imagem === null);
  const aviso = avisoDePeso(certas.filter((m) => m.situacao !== "incluida"));

  /** Grava, diz o que mudou e leva o foco à pergunta seguinte. */
  async function responderPergunta(parte: Partial<Respostas>, dito: string, dataRespondida = !faltaData) {
    if (!(await salvar(responder(parte)))) return;
    const proxima = dataRespondida ? semPesoAResponder(parte.materias ?? materias)[0]?.id : "prova";
    if (!proxima) setMostrarResumo(false);
    focar(proxima ? idDaPergunta(proxima) : "perguntas");
    anunciar(dito);
  }
  async function usarData(nova: Prova) {
    await responderPergunta({ prova: nova }, "Data confirmada.", true);
    setRevendoData(false);
  }
  const trocar = (id: string, parte: Partial<MateriaConferida>) => materias.map((m) => (m.id === id ? { ...m, ...parte } : m));

  async function salvarMateria(id: string, valor: Partial<MateriaConferida> & Pick<MateriaConferida, "nome" | "questoes" | "peso" | "pesoDispensado" | "assuntos">) {
    const nova = id === NOVA;
    const idFinal = nova ? `incluida-${crypto.randomUUID()}` : id;
    const proximas = nova
      ? [...materias, { ...valor, id: idFinal, pagina: null, paginaDosAssuntos: null, situacao: "incluida" as const }]
      : trocar(id, { ...valor, situacao: materias.find((m) => m.id === id)?.situacao === "incluida" ? "incluida" : "corrigida" });
    if (!(await salvar(responder({ materias: proximas })))) return;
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
    if (!materia || !(await salvar(responder({ materias: materias.filter((m) => m.id !== id) })))) return;
    setAberta(null);
    setTirada({ posicao, materia });
    focar("devolver");
    anunciar(`${materia.nome} saiu da lista.`);
  }
  async function devolver() {
    if (!tirada || !(await salvar(responder({ materias: materias.toSpliced(tirada.posicao, 0, tirada.materia) })))) return;
    setTirada(null);
    focar(`abrir-${tirada.materia.id}`);
  }
  function abrir(id: string) {
    setAberta(aberta === id ? null : id);
  }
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
        <Titulo>{TITULO}</Titulo>
        <p>
          {cargo}, {edital.orgao}.
        </p>
      </div>
      {semImagem && (
        <Aviso>
          <p>Passaram mais de 7 dias, e apagamos as imagens das páginas. Os dados e os números das páginas continuam aqui.</p>
        </Aviso>
      )}
      {falhou && <FalhaAoSalvar />}
      {mostrarResumo && (quantasFaltam > 0 || !materias.length) && (
        <Aviso tipo="erro" id="resumo" titulo={quantasFaltam === 1 ? "Falta uma resposta" : quantasFaltam ? `Faltam ${quantasFaltam} respostas` : "Falta matéria"}>
          {!materias.length && <p>Deixe pelo menos uma matéria na lista.</p>}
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
          <h2>{quantasFaltam ? "Só você pode responder" : "Tudo respondido"}</h2>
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
                Prova em <strong>{dataInteira(prova.data)}</strong> {prova.estimativa ? <Selo /> : <span className="suave">confirmada por você</span>}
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
          <h2 id="ja-veio">Já veio do edital</h2>
          <p className="suave pequeno">
            {materias.length} {materias.length === 1 ? "matéria" : "matérias"}. Toque para ver a página e corrigir.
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
            {[...certas, ...(aberta === NOVA ? [null] : [])].map((m) => {
              const id = m?.id ?? NOVA;
              return (
                <DadoDoEdital
                  key={id}
                  id={id}
                  materia={m}
                  pagina={paginaDe(id)}
                  aberta={aberta === id}
                  aoAbrir={() => abrir(id)}
                  aoSalvar={(valor) => void salvarMateria(id, valor)}
                  aoTirar={() => void tirar(id)}
                />
              );
            })}
          </ul>
          <button
            type="button"
            id="adicionar"
            className="texto-acao"
            onClick={() => {
              setAberta(NOVA);
              focar("nome");
            }}
          >
            Falta uma matéria? Adicionar
          </button>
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
  const [corrigindo, setCorrigindo] = useState(!lida);
  const pagina = paginaDe("prova");
  return (
    <section className="pergunta">
      <h3 id={idDaPergunta("prova")} tabIndex={-1}>
        {lida ? `A prova é em ${dataInteira(lida)}?` : "Que data vamos usar para a prova?"}
      </h3>
      {lida ? (
        pagina && <PaginaDoEdital pagina={pagina} />
      ) : (
        <p>Procuramos nas {edital.totalDePaginas} páginas e não achamos a data. Muitas vezes ela sai depois, em outro aviso.</p>
      )}
      <p>O plano termina nessa data. Por isso ela só vale depois do seu sim.</p>
      {corrigindo || !lida ? (
        <CampoData
          legenda={lida ? "Data certa" : "Sua data"}
          inicial={respostas.prova?.data ?? lida}
          estimativa={respostas.prova?.estimativa ?? !lida}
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
