"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Aviso } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { dizerAssuntos, dizerValor } from "@/components/dado-do-edital";
import { AvisoDeFalha } from "@/components/falha";
import { Seta } from "@/components/sinais";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, Falta } from "@/dados/tipos";
import { useExigir, useSalvar } from "@/lib/ganchos";
import { diaEMes, tempo } from "@/lib/tempo";
import { cn } from "@/lib/utils";

export const TelaNaoCabe = () => <ComDados titulo="Seu plano" caderno>{(dados) => <NaoCabe dados={dados} />}</ComDados>;

function NaoCabe({ dados }: { dados: Dados }) {
  const { plano, respostas, responder } = dados;
  const router = useRouter();
  const { falha, salvar } = useSalvar();
  // Sem plano, /plano-pronto manda para o passo que falta.
  useExigir(Boolean(plano?.falta), "/plano-pronto");
  if (!plano?.falta) return null;
  const { falta } = plano;
  const ate = diaEMes(plano.prova.data);
  const deFora = plano.totalDeAssuntos - falta.assuntosQueCabem;

  async function seguir() {
    if (await salvar(responder({ soOMaisImportante: true }))) router.push("/hoje");
  }
  return (
    <Caderno
      passo={{ numero: 4, nome: "plano" }}
      aba={falta.porAtraso || respostas.soOMaisImportante ? "/plano" : undefined}
      cor="amarela"
      abertura={
        <>
        <Titulo>{falta.porAtraso ? `O que falta não cabe mais até ${ate}` : `Não cabe tudo até ${ate}`}</Titulo>
        <p>
          Com {tempo(falta.minutosPorSemana)} por semana, faltam <strong>{tempo(falta.minutos)}</strong>
          {falta.sugestoes.length ? ". Dá para resolver de dois jeitos." : ". Nem com 12h por dia cabe tudo."}
        </p>
        </>
      }
    >
      <MaisHoras falta={falta} total={plano.totalDeAssuntos} />
      <section>
        <div className="junto">
          <h2>Ficar com o mais importante</h2>
          <p>
            Você estuda {falta.assuntosQueCabem} dos {dizerAssuntos(plano.totalDeAssuntos)}. {falta.todasAsMateriasNoPlano && "Todas as matérias continuam no plano. "}
            {deFora === 1 ? "Este fica para o fim, se sobrar tempo:" : `Estes ${deFora} ficam para o fim, se sobrar tempo:`}
          </p>
        </div>
        {!falta.todasAsMateriasNoPlano &&
          plano.avisos.filter((a) => a.sobre === "horas").map((a) => (
            <Aviso key={a.texto} tipo="atencao">
              <p>{a.texto}</p>
            </Aviso>
          ))}
        <ul className="linhas">
          {falta.paraOFim.map(({ materia: id, assuntos }) => {
            const materia = plano.materias.find((m) => m.id === id);
            const total = respostas.materias.find((m) => m.id === id)?.assuntos.length || assuntos.length;
            if (!materia) return null;
            return (
              <li key={id}>
                <details>
                  <summary>
                    <span className="com-capa">
                      <i className={cn("amostra", materia.capa)} aria-hidden="true" />
                      <span>
                        <strong>{materia.nome}</strong>
                        <br />
                        <span className="suave pequeno">
                          {assuntos.length} de {dizerAssuntos(total)}. {materia.questoes !== null && "São "}{dizerValor(materia)}.
                        </span>
                      </span>
                    </span>
                    <Seta />
                  </summary>
                  <ul className="dentro">
                    {assuntos.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>
        <AvisoDeFalha falha={falha} aoSalvar />
        <Button onClick={() => void seguir()}>Seguir com o mais importante</Button>
      </section>
    </Caderno>
  );
}

/** Uma ou duas quantias: a que cabe o conteúdo, e a que cabe também as revisões. */
function MaisHoras({ falta: { sugestoes }, total }: { falta: Falta; total: number }) {
  const [primeira, segunda] = sugestoes;
  if (!primeira) return null;
  const caber = total === 1 ? "cabe o assunto" : `cabem os ${total} assuntos`;
  return (
    <section>
      <h2>Estudar {tempo(primeira.aMaisPorSemana)} a mais por semana</h2>
      <p>
        Assim {caber}
        {primeira.comRevisoes ? ", com as revisões." : ", sem garantir as revisões."}
        {segunda && ` Com ${tempo(segunda.aMaisPorSemana)} a mais, cabem também as revisões.`}
      </p>
      <div className="acoes">
        {sugestoes.map((s) => (
          <Button key={String(s.comRevisoes)} asChild variante="contorno">
            <Link href={`/horas?mais=${s.aMaisPorSemana}`}>Ver com {tempo(s.aMaisPorSemana)} a mais</Link>
          </Button>
        ))}
        <Link className="texto-acao" href="/horas">
          Mudar minhas horas
        </Link>
      </div>
    </section>
  );
}
