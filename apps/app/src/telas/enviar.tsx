"use client";

import { useRouter } from "next/navigation";
import type { ChangeEvent } from "react";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import type { Dados, LeituraDoPdf } from "@/dados/tipos";
import { explicarErro } from "@/lib/erros-de-pdf";
import { DigitarEdital } from "@/telas/digitar-edital";

const PASSO = { numero: 1, nome: "enviar" } as const;

export const TelaEnviar = () => (
  <ComDados titulo="Seu edital" caderno>
    {(dados) => (dados.pdf ? <Enviar dados={dados} pdf={dados.pdf} /> : dados.conta && <DigitarEdital conta={dados.conta} />)}
  </ComDados>
);

function Enviar({ dados: { exemplo }, pdf }: { dados: Dados; pdf: LeituraDoPdf }) {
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
