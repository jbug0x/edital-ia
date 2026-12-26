"use client";

import Link from "next/link";
import { useState } from "react";

import { MapaDaSemana, PainelDoDia } from "@/components/mapa-da-semana";
import { Bolha, Capsula } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import { EDITAL } from "@/dados/exemplo/edital";
import { paginaDoExemplo } from "@/dados/exemplo/pagina";
import { COMECO, preenchido } from "@/dados/exemplo/estados";
import { montarPlano } from "@/dados/plano/tela";

const PLANO = montarPlano(preenchido(EDITAL));
const DIAS = PLANO?.semanas[0]?.dias ?? [];
const MATERIAS = PLANO?.materias ?? [];
const PAGINA = paginaDoExemplo(EDITAL, "prova", true);

/** Página inicial de quando o envio existe. Por enquanto, só no modo de exemplo. */
export function InicioCompleto() {
  const [dia, setDia] = useState(COMECO);
  const escolhido = DIAS.find((d) => d.data === dia);
  return (
    <>
      <div className="faixa" role="region" aria-label="Dados de exemplo">
        <p>
          <strong>Dados de exemplo.</strong> Nada aqui é real, e nenhum arquivo é enviado.
        </p>
      </div>
      <Tela larga>
        <section className="abre">
          <div className="abre-texto">
            <Titulo>O edital vira um plano, dia por dia, até a prova</Titulo>
            <p className="lead">Envie o PDF, escolha o cargo e diga quanto tempo tem. Depois é só abrir e ver o que estudar.</p>
            <div className="acoes">
              <Button asChild>
                <Link href="/enviar">Enviar meu edital</Link>
              </Button>
            </div>
            <p className="suave pequeno">Grátis: o edital organizado e a primeira semana.</p>
          </div>
          <div className="abre-lado">
            <div className="abre-mapa">
              <MapaDaSemana dias={DIAS} materias={MATERIAS} feitas={[]} hoje={COMECO} dia={dia} aoEscolher={setDia} />
              <p className="suave pequeno">Exemplo com dados fictícios. Toque em um dia.</p>
            </div>
            {escolhido && <PainelDoDia dia={escolhido} materias={MATERIAS} feitas={[]} hoje={null} />}
          </div>
        </section>
        <section className="conta-como">
          <div>
            <h2>Você confere antes</h2>
            <p>Cada matéria, peso e data mostra a página do edital de onde saiu. O que o edital não diz aparece como falta, para você responder.</p>
          </div>
          <div className="mostra">
            <figure className="papel">
              <figcaption>Página {PAGINA?.numero} do edital</figcaption>
              <div role="img" aria-label={`Trecho marcado: ${PAGINA?.trecho}`}>
                {PAGINA?.imagem?.recorte}
              </div>
            </figure>
            <p className="mostra-resposta" aria-hidden="true">
              <Bolha cheia mini />
              <span>Prova em 25/04/2027, confirmada por você</span>
            </p>
          </div>
        </section>
        <section className="conta-como">
          <div>
            <h2>Faltou um dia? O plano se refaz</h2>
            <p>As tarefas abertas entram nos próximos dias, dentro do tempo que você tem. A data da prova não muda.</p>
          </div>
          <ul className="mostra tarefas">
            <Mudanca assunto="Concordância verbal" texto="era quinta, agora sábado" minutos={45} />
            <Mudanca assunto="Porcentagem" texto="era sábado, agora domingo" minutos={30} />
          </ul>
        </section>
      </Tela>
    </>
  );
}

const Mudanca = ({ assunto, texto, minutos }: { assunto: string; texto: string; minutos: number }) => (
  <li>
    <div>
      <strong>{assunto}</strong>
      <p className="suave pequeno">{texto}</p>
    </div>
    <Capsula minutos={minutos} />
  </li>
);
