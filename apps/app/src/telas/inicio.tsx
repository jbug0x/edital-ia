"use client";

import { useState } from "react";

import { Cabe } from "@/components/cabe";
import { Estante } from "@/components/estante";
import { LinkComRecarga } from "@/components/link-com-recarga";
import { PilhaDoDia, Prateleira } from "@/components/prateleira";
import { Tela } from "@/components/tela";
import { Button } from "@/components/ui/button";
import { EDITAL } from "@/dados/exemplo/edital";
import { COMECO, preenchido } from "@/dados/exemplo/estados";
import { montarPlano } from "@/dados/plano/tela";
import { tam } from "@/lib/capas";
import { tempo } from "@/lib/tempo";
import { cn } from "@/lib/utils";

const PLANO = montarPlano(preenchido(EDITAL));
const DIAS = PLANO?.semanas[0]?.dias ?? [];
const MATERIAS = PLANO?.materias ?? [];
/** O que uma quinta sem estudo muda de lugar. */
const MUDOU = [
  ["Organização administrativa", 4, 60, "qui 14", "sáb 16"],
  ["Concordância verbal", 0, 45, "qui 14", "sáb 16"],
  ["Porcentagem", 1, 30, "sáb 16", "dom 17"],
] as const;

const Enviar = () => (
  <Button asChild>
    <LinkComRecarga href="/enviar">Enviar meu edital</LinkComRecarga>
  </Button>
);

/** Página inicial de quando o envio existe. Por enquanto, só no modo de exemplo. */
export function InicioCompleto({ entrar }: { entrar: boolean }) {
  const [dia, setDia] = useState(COMECO);
  const escolhido = DIAS.find((d) => d.data === dia);
  return (
    <>
      <div className="faixa" role="region" aria-label="Dados de exemplo">
        <p>
          <strong>Dados de exemplo.</strong> Nada aqui é real.
        </p>
      </div>
      <Tela entrar={entrar}>
        <section className="entrada">
          <h1 id="titulo" tabIndex={-1}>
            <Cabe>O edital inteiro,</Cabe> <Cabe>em pilhas do tamanho do seu dia</Cabe>
          </h1>
          <div className="chamada">
            <p>Envie o PDF, escolha o cargo e diga quanto tempo tem. Cada livro é um assunto, e a espessura é o tempo dele.</p>
            <Enviar />
          </div>
          <h2 className="sr-only">Uma semana de exemplo</h2>
          <Prateleira dias={DIAS} materias={MATERIAS} feitas={[]} hoje={COMECO} dia={dia} aoEscolher={setDia} />
        </section>
        <p className="suave">Edital, órgão e datas deste exemplo são fictícios. Toque em um dia para ver os livros dele.</p>
        {escolhido && <PilhaDoDia dia={escolhido} materias={MATERIAS} feitas={[]} hoje={null} />}
        {PLANO && (
          <section className="bloco">
            <h2>Quinze semanas, e a estante acaba no dia da prova</h2>
            <Estante plano={PLANO} semanas={PLANO.semanas} />
          </section>
        )}
        <section className="bloco sangra rosa">
          <div>
            <h2>Não estudou na quinta? Os livros mudam de pilha.</h2>
            <p>O que ficou aberto vai para outro dia. O que você já fez continua feito, e a data da prova não sai do lugar.</p>
          </div>
          <ul className="pilha mudancas">
            {MUDOU.map(([assunto, materia, minutos, de, para]) => (
              <li key={assunto} className={cn("livro", MATERIAS[materia]?.capa, tam(minutos))}>
                <div className="texto">
                  <h3 className="titulo">{assunto}</h3>
                  <p className="nota">
                    {tempo(minutos)}, {MATERIAS[materia]?.nome}
                  </p>
                </div>
                <p className="fita">
                  <span className="sr-only">era </span>
                  <s>{de}</s> <span className="sr-only">, agora </span>
                  <strong>{para}</strong>
                </p>
              </li>
            ))}
          </ul>
        </section>
        <section className="bloco">
          <h2>Do PDF à primeira pilha</h2>
          <ol className="do-pdf">
            <li>
              <b>Envie o edital</b> Vale o PDF inteiro, com todos os cargos.
            </li>
            <li>
              <b>Escolha o cargo e confira</b> Cada matéria, peso e data mostra a página de onde saiu. O que o edital não diz aparece como não encontrado.
            </li>
            <li>
              <b>Diga quanto tempo tem</b> Horas por dia da semana, com folga, e o que você já sabe.
            </li>
          </ol>
          <Enviar />
        </section>
      </Tela>
    </>
  );
}
