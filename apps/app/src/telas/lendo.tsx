"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { ComDados } from "@/components/com-dados";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, LeituraDoExemplo } from "@/dados/tipos";
import { cn } from "@/lib/utils";
import { LeituraDaConta } from "@/telas/leitura-da-conta";

const PASSO = { numero: 1, nome: "leitura" } as const;

export const TelaLendo = ({ edital }: { edital: string | undefined }) => (
  <ComDados titulo="Leitura do edital" caderno>
    {(dados) => (dados.conta ? <LeituraDaConta key={edital} conta={dados.conta} pedido={edital} /> : dados.pdf && <LendoNoExemplo dados={dados} pdf={dados.pdf} />)}
  </ComDados>
);

/** As etapas de quando a IA existir. Na conta, elas ainda não acontecem. */
function LendoNoExemplo({ dados, pdf: { leitura } }: { dados: Dados; pdf: LeituraDoExemplo }) {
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
      <Caderno passo={PASSO} abertura={<Titulo>Seu edital está lido</Titulo>}>
        <p role="status">
          {edital.orgao}. Achamos {edital.cargos.length} cargos em {edital.totalDePaginas} páginas.
        </p>
        <Button asChild>
          <Link href="/cargo">Escolher meu cargo</Link>
        </Button>
      </Caderno>
    );
  }
  if (leitura.etapa === "fila") {
    return (
      <Caderno passo={PASSO} abertura={<Titulo>Seu edital está na fila</Titulo>}>
        <p>Lemos um edital por vez. O seu começa sozinho, sem precisar enviar de novo. Edital escaneado pode demorar mais.</p>
        <p>
          <strong>Pode fechar esta página.</strong> É só voltar depois.
        </p>
        {pular}
      </Caderno>
    );
  }

  const paginas = leitura.etapa === "paginas" ? leitura : null;
  return (
    <Caderno passo={PASSO} abertura={<Titulo>{paginas ? "Lendo seu edital" : "Buscando as matérias do seu cargo"}</Titulo>}>
      {paginas && (
        <div>
          <p>
            <strong className="grande num">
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
    </Caderno>
  );
}

function Etapa({ nome, situacao }: { nome: string; situacao: "pronto" | "agora" | "depois" }) {
  return (
    <li className={cn(situacao === "agora" && "atual")}>
      <span>{nome}</span>
      <span className="suave pequeno">{situacao}</span>
    </li>
  );
}
