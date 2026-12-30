"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent } from "react";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { SaidaDaFalha } from "@/components/falha";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, EditaisDaConta, EnvioDoPdf, LeituraDoExemplo } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { dizerMegabytes, explicarEnvio, explicarErro } from "@/lib/erros-de-pdf";
import { useFoco } from "@/lib/ganchos";
import { estaLendo } from "@/lib/leitura";
import { cn } from "@/lib/utils";
import { DigitarEdital } from "@/telas/digitar-edital";

const PASSO = { numero: 1, nome: "enviar" } as const;

export const TelaEnviar = () => (
  <ComDados titulo="Seu edital" caderno>
    {({ conta, ...dados }) =>
      conta ? conta.pdf.ligado ? <EnviarOuDigitar conta={conta} /> : <DigitarEdital conta={conta} gravar={conta.criar} /> : dados.pdf && <EnviarNoExemplo dados={dados} pdf={dados.pdf} />
    }
  </ComDados>
);

/** Quem está na conta escolhe: o PDF ou digitar. Nos dois, quem passa os dados ainda é a pessoa, e a tela diz isso antes. */
function EnviarOuDigitar({ conta }: { conta: EditaisDaConta }) {
  const { envio, lista, pdf } = conta;
  const { limites } = pdf;
  const router = useRouter();
  const focar = useFoco();
  const aqui = useRef(true);
  useEffect(() => {
    aqui.current = true;
    return () => void (aqui.current = false);
  }, []);

  async function escolher(evento: ChangeEvent<HTMLInputElement>) {
    const campo = evento.currentTarget;
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    const envio = conta.enviar(arquivo);
    campo.value = ""; // deixa escolher o mesmo arquivo de novo
    const id = await envio;
    if (!aqui.current) return; // foi para outra tela: o envio continuou, e a leitura aparece lá
    if (id) router.push(`/lendo?edital=${id}`);
    else focar("caminho-do-pdf");
  }
  function cancelar() {
    conta.cancelarEnvio();
    anunciar("Envio cancelado.");
    focar("caminho-do-pdf");
  }

  if (envio.situacao === "enviando") return <Enviando envio={envio} aoCancelar={cancelar} />;

  const lendo = lista.find(estaLendo);
  const falha = envio.situacao === "falhou" && !(lendo && envio.falha.codigo === "leitura_em_andamento") ? envio.falha : null;
  const erro = falha && explicarEnvio(falha, limites);
  return (
    <Caderno
      passo={PASSO}
      abertura={
        <>
          <Titulo>Envie o PDF ou digite os dados</Titulo>
          <p>Hoje o site lê o texto do PDF, mas ainda não separa as matérias e a data da prova. Nos dois caminhos, quem passa esses dados é você.</p>
        </>
      }
    >
      <div className="caminhos">
        <section id="caminho-do-pdf" tabIndex={-1} aria-labelledby="pelo-pdf">
          <h2 id="pelo-pdf">{lendo ? "Já estamos lendo um PDF seu" : "Pelo PDF"}</h2>
          {erro && (
            <Aviso tipo="erro" titulo={erro.titulo}>
              <p>{erro.texto}</p>
              <SaidaDaFalha falha={falha} />
            </Aviso>
          )}
          {lendo ? (
            <>
              <p>Dá para enviar outro quando essa leitura acabar.</p>
              <Button asChild variante="contorno">
                <Link href={`/lendo?edital=${lendo.id}`}>Ver a leitura</Link>
              </Button>
            </>
          ) : (
            <Soltar rotulo={erro ? "Escolher outro PDF" : "Escolher o PDF"} aoEscolher={(e) => void escolher(e)}>
              Até {limites.megabytes} MB e {limites.paginas} páginas, ou {limites.escaneadas} se for escaneado.
            </Soltar>
          )}
        </section>
        <section aria-labelledby="digitando">
          <h2 id="digitando">Digitando</h2>
          <p>Com o edital aberto ao lado, informe o cargo, a data da prova e as matérias. Não precisa de PDF.</p>
          <Button asChild variante="contorno">
            <Link href="/cargo?edital=novo">Digitar os dados</Link>
          </Button>
        </section>
      </div>
      <p className="pequeno suave">Apagamos o PDF depois da leitura. O texto fica na sua conta, e some em 7 dias se você não passar os dados do edital.</p>
    </Caderno>
  );
}

/** O campo de arquivo cobre a área inteira, então ela também aceita o arquivo arrastado. */
function Soltar({ rotulo, aoEscolher, children }: { rotulo: string; aoEscolher: (evento: ChangeEvent<HTMLInputElement>) => void; children: React.ReactNode }) {
  const [emCima, setEmCima] = useState(false);
  // Solto fora da área, o navegador abriria o PDF no lugar do site.
  useEffect(() => {
    const segurar = (e: DragEvent) => {
      if (!(e.target instanceof HTMLInputElement && e.target.type === "file")) e.preventDefault();
    };
    addEventListener("dragover", segurar);
    addEventListener("drop", segurar);
    return () => {
      removeEventListener("dragover", segurar);
      removeEventListener("drop", segurar);
    };
  }, []);
  return (
    <div className={cn("soltar", emCima && "em-cima")} onDragEnter={() => setEmCima(true)} onDragLeave={() => setEmCima(false)} onDrop={() => setEmCima(false)}>
      <input type="file" id="arquivo" accept="application/pdf,.pdf" aria-describedby="limites" onChange={aoEscolher} />
      <p>
        <label htmlFor="arquivo" className="botao contorno">
          {rotulo}
        </label>
      </p>
      <p className="so-com-mouse">ou solte o arquivo aqui</p>
      <p className="suave pequeno" id="limites">
        {children}
      </p>
    </div>
  );
}

function Enviando({ envio, aoCancelar }: { envio: Extract<EnvioDoPdf, { situacao: "enviando" }>; aoCancelar: () => void }) {
  // A tela trocou sem trocar de endereço.
  useEffect(() => document.getElementById("titulo")?.focus({ preventScroll: true }), []);
  const { enviados, total, inteiro } = envio;
  return (
    <Caderno passo={PASSO} abertura={<Titulo>Enviando o edital</Titulo>}>
      <div>
        <p>
          <strong className="grande num">{dizerMegabytes(enviados, total)}</strong>
        </p>
        <progress className="barra" aria-label="Envio do arquivo" value={enviados} max={total} aria-valuetext={dizerMegabytes(enviados, total)} />
      </div>
      <p>{inteiro ? "O arquivo já saiu daqui. Falta só guardar." : "Deixe esta página aberta até o envio terminar. Depois, pode fechar."}</p>
      {!inteiro && (
        <Button variante="contorno" onClick={aoCancelar}>
          Cancelar o envio
        </Button>
      )}
    </Caderno>
  );
}

function EnviarNoExemplo({ dados: { exemplo }, pdf }: { dados: Pick<Dados, "exemplo">; pdf: LeituraDoExemplo }) {
  const router = useRouter();
  const { envio, limites } = pdf;

  if (envio.situacao === "enviando") {
    return (
      <Caderno passo={PASSO} abertura={<Titulo>Enviando o edital</Titulo>}>
        <div>
          <p>
            <strong className="grande num">
              {envio.enviados} de {envio.total} MB
            </strong>
          </p>
          <progress className="barra" aria-label="Envio do arquivo" value={envio.enviados} max={envio.total} />
        </div>
        <p>Deixe esta página aberta até o envio terminar. Depois, pode fechar.</p>
      </Caderno>
    );
  }

  async function escolher(evento: ChangeEvent<HTMLInputElement>) {
    const campo = evento.currentTarget;
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    const { ok } = await pdf.enviar(arquivo);
    campo.value = ""; // deixa escolher o mesmo arquivo de novo
    if (ok) router.push("/lendo");
  }
  const erro = envio.situacao === "erro" ? explicarErro(envio.codigo, limites) : null;
  return (
    <Caderno
      passo={PASSO}
      abertura={
        <>
          <Titulo>Envie o edital</Titulo>
          <p>O PDF do edital de abertura, como a banca publicou. Pode ser escaneado.</p>
        </>
      }
    >
      {erro && (
        <Aviso tipo="erro" titulo={erro.titulo}>
          <p>{erro.texto}</p>
        </Aviso>
      )}
      <div className="soltar">
        <input type="file" id="arquivo" accept="application/pdf,.pdf" aria-describedby="limites" onChange={escolher} />
        <p>
          <label htmlFor="arquivo" className="botao">
            {erro ? "Escolher outro PDF" : "Escolher o PDF"}
          </label>
        </p>
        <p className="suave pequeno" id="limites">
          Até {limites.megabytes} MB e {limites.paginas} páginas
        </p>
      </div>
      {exemplo && (
        <Aviso>
          <p>{exemplo.avisoDoEnvio}</p>
          <button
            type="button"
            className="texto-acao"
            onClick={() => {
              exemplo.enviarSemArquivo();
              router.push("/lendo");
            }}
          >
            Seguir sem arquivo
          </button>
        </Aviso>
      )}
      <p className="pequeno suave">
        Apagamos o PDF depois da leitura. Ficam só as imagens das páginas citadas, até você confirmar os dados ou por 7 dias.
      </p>
    </Caderno>
  );
}
