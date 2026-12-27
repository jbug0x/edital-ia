"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { ComDados } from "@/components/com-dados";
import { Marca } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, LeituraDoPdf } from "@/dados/tipos";
import { useExigir } from "@/lib/ganchos";
import { cn } from "@/lib/utils";

const PASSO = { numero: 1, nome: "leitura" } as const;

export const TelaLendo = () => <ComDados titulo="Lendo seu edital">{(dados) => (dados.pdf ? <Lendo dados={dados} pdf={dados.pdf} /> : <SemLeitura />)}</ComDados>;

/** Na conta ainda não há leitura de PDF. */
function SemLeitura() {
  useExigir(false, "/enviar");
  return null;
}

function Lendo({ dados, pdf: { leitura } }: { dados: Dados; pdf: LeituraDoPdf }) {
  const { edital, exemplo } = dados;
  const router = useRouter();
  const pronta = leitura.etapa === "pronta";
  useEffect(() => {
    if (pronta) router.replace("/conferir");
  }, [pronta, router]);

  const pular = exemplo && (
    <Button variante="contorno" onClick={exemplo.pularLeitura}>
      Pular a espera (só no exemplo)
    </Button>
  );

  if (leitura.etapa === "cargos_prontos") {
    return (
      <Tela passo={PASSO}>
        <Titulo>Seu edital está lido</Titulo>
        <p role="status">
          {edital.orgao}. Achamos {edital.cargos.length} cargos em {edital.totalDePaginas} páginas.
        </p>
        <Button asChild>
          <Link href="/cargo">Escolher meu cargo</Link>
        </Button>
      </Tela>
    );
  }
  if (leitura.etapa === "fila") {
    return (
      <Tela passo={PASSO}>
        <Titulo>Seu edital está na fila</Titulo>
        <p>Lemos um edital por vez. O seu começa sozinho, sem precisar enviar de novo.</p>
        <p>
          <strong>Pode fechar esta página.</strong> É só voltar depois.
        </p>
        {pular}
      </Tela>
    );
  }

  const paginas = leitura.etapa === "paginas" ? leitura : null;
  return (
    <Tela passo={PASSO}>
      <Titulo>{paginas ? "Lendo seu edital" : "Buscando as matérias do seu cargo"}</Titulo>
      {paginas && (
        <div className="junto">
          <p>
            <strong className="num">
              Página {paginas.lidas} de {paginas.total}
            </strong>
          </p>
          <progress className="barra" aria-label="Páginas lidas" value={paginas.lidas} max={paginas.total} />
        </div>
      )}
      {paginas?.escaneado && (
        <p>As páginas são imagens, então a leitura é mais lenta e pode errar mais. Vale conferir com calma depois.</p>
      )}
      <ol className="passos">
        <Etapa nome="Abrir o arquivo" situacao="pronto" />
        <Etapa nome="Ler as páginas" situacao={paginas ? "agora" : "pronto"} />
        {paginas ? (
          <Etapa nome="Achar os cargos e a data da prova" situacao="depois" />
        ) : (
          <>
            <Etapa nome="Achar os cargos" situacao="pronto" />
            <Etapa nome="Achar matérias, pesos e assuntos" situacao="agora" />
          </>
        )}
      </ol>
      <p>
        <strong>Pode fechar esta página.</strong> A leitura continua, e o resultado fica na sua conta.
      </p>
      <div className="acoes">
        {pular}
        {paginas && (
          <Link className="texto-acao" href="/enviar">
            Cancelar a leitura
          </Link>
        )}
      </div>
    </Tela>
  );
}

function Etapa({ nome, situacao }: { nome: string; situacao: "pronto" | "agora" | "depois" }) {
  return (
    <li className={cn(situacao === "agora" && "atual")}>
      {situacao === "agora" && <Marca />}
      <span>{nome}</span>
      <span className="suave pequeno">{situacao}</span>
    </li>
  );
}
