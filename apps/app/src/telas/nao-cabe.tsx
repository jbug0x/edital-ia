"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { FalhaAoSalvar } from "@/components/aviso";
import { ComDados } from "@/components/com-dados";
import { dizerPeso, dizerQuestoes } from "@/components/dado-do-edital";
import { Seta } from "@/components/sinais";
import { Tela } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados } from "@/dados/tipos";
import { useExigir, useSalvar } from "@/lib/ganchos";
import { diaEMes, tempo } from "@/lib/tempo";

export const TelaNaoCabe = () => <ComDados titulo="Seu plano">{(dados) => <NaoCabe dados={dados} />}</ComDados>;

function NaoCabe({ dados }: { dados: Dados }) {
  const { plano, respostas, responder } = dados;
  const router = useRouter();
  const { falhou, salvar } = useSalvar();
  // Sem plano, /plano-pronto manda para o passo que falta.
  useExigir(Boolean(plano?.falta) || respostas.soOMaisImportante, "/plano-pronto");
  if (!plano?.falta) return null;
  const { falta } = plano;
  const ate = diaEMes(plano.prova.data);
  const foraDoPlano = plano.totalDeAssuntos - falta.assuntosQueCabem;

  async function seguir() {
    if (await salvar(responder({ soOMaisImportante: true }))) router.push("/hoje");
  }
  return (
    <Tela passo={{ numero: 4, nome: "plano" }} aba={falta.porAtraso ? "/plano" : undefined}>
      <div className="junto">
        <Titulo>{falta.porAtraso ? `O que falta não cabe mais até ${ate}` : `Não cabe tudo até ${ate}`}</Titulo>
        <p>
          Com {tempo(falta.minutosPorSemana)} por semana, faltam <strong>{tempo(falta.minutos)}</strong>. Dá para resolver de dois jeitos.
        </p>
      </div>
      <section className="junto">
        <h2>Estudar {tempo(falta.aMaisPorSemana)} a mais por semana</h2>
        <p>Assim cabem os {plano.totalDeAssuntos} assuntos.</p>
        <p className="respiro">
          <Button asChild variante="contorno">
            <Link href="/horas">Mudar minhas horas</Link>
          </Button>
        </p>
      </section>
      <section className="pilha">
        <div className="junto">
          <h2>Ficar com o mais importante</h2>
          <p>
            Você estuda {falta.assuntosQueCabem} dos {plano.totalDeAssuntos} assuntos. Todas as matérias continuam no plano. Estes {foraDoPlano} ficam para o
            fim, se sobrar tempo:
          </p>
        </div>
        <ul className="linhas">
          {falta.paraOFim.map(({ materia: id, assuntos, minutos }) => {
            const materia = plano.materias.find((m) => m.id === id);
            const total = respostas.materias.find((m) => m.id === id)?.assuntos.length ?? assuntos.length;
            if (!materia) return null;
            return (
              <li key={id}>
                <details>
                  <summary>
                    <span>
                      <strong>{materia.nome}</strong>
                      <br />
                      <span className="suave pequeno">
                        {assuntos.length} de {total} assuntos, {tempo(minutos)}. São {dizerQuestoes(materia.questoes)}, {dizerPeso(materia.peso)}.
                      </span>
                    </span>
                    <Seta />
                  </summary>
                  <ul className="dentro">
                    {assuntos.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>
        {falhou && <FalhaAoSalvar />}
        <Button onClick={() => void seguir()}>Seguir com o mais importante</Button>
      </section>
    </Tela>
  );
}
