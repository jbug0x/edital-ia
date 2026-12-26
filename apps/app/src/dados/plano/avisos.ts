import { PARAMETROS, type Aviso } from "@edital/cronograma";

import { listar, NENHUM_PESO, semPesoEm } from "../../lib/conferencia";
import { tempo } from "../../lib/tempo";
import type { AvisoDoPlano } from "../tipos";

const aviso = (sobre: AvisoDoPlano["sobre"], texto: string, resolver: AvisoDoPlano["resolver"] = null): AvisoDoPlano => ({ sobre, texto, resolver });

/** O texto de cada código do motor. `null`: a tela já diz isso em outro lugar (selo da data, dia da prova). */
export function explicarAviso(a: Aviso, nomeDa: (materia: string) => string): AvisoDoPlano | null {
  switch (a.codigo) {
    case "data_estimada":
    case "prova_hoje":
    case "prova_passou":
      return null;
    case "sem_minutos_livres":
      return aviso("horas", "Nenhum dia até a prova tem tempo de estudo.", "horas");
    case "peso_nao_informado":
      return aviso("peso", NENHUM_PESO);
    case "peso_ausente_em_algumas":
      return aviso("peso", semPesoEm(a.materias.map(nomeDa)), "conferir");
    case "questoes_nao_informadas":
      return aviso("questoes", "O edital não informa quantas questões cada matéria tem. No plano, todas contam com o mesmo número.");
    case "questoes_ausentes_em_algumas":
      return aviso(
        "questoes",
        `O edital não informa as questões de ${listar(a.materias.map(nomeDa))}. No plano, ${a.materias.length === 1 ? "ela conta" : "elas contam"} com a média das outras.`,
        "conferir",
      );
    case "materias_sem_assuntos":
      return aviso("assuntos", `O edital não lista os assuntos de ${listar(a.materias.map(nomeDa))}. No plano, ${a.materias.length === 1 ? "a matéria entra inteira" : "elas entram inteiras"}.`, "conferir");
    case "revisoes_reduzidas": {
      const cabem = PARAMETROS.revisoes.slice(0, a.porAssunto);
      return aviso(
        "revisoes",
        cabem.length
          ? `O tempo garante a revisão de cada assunto depois de ${listar(cabem.map(String))} ${cabem.at(-1) === 1 ? "dia" : "dias"}. As outras entram se sobrar tempo.`
          : "O tempo não garante a revisão de todos os assuntos. As revisões entram onde couberem.",
      );
    }
    case "materias_sem_estudo":
      return aviso("horas", `O tempo não dá para começar ${listar(a.materias.map(nomeDa))}.`, "horas");
    case "sobra_tempo":
      return aviso("sobra", `Sobram ${tempo(a.minutos)} depois de todos os assuntos. Esse tempo virou reforço do que você já estudou.`);
    case "progresso_ignorado":
      return aviso("progresso", "Você fez tarefas de assuntos que saíram do edital. Elas continuam salvas, mas não contam neste plano.");
  }
}
