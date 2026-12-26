import type { Entrada, Nivel } from "./esquema.ts";
import { PARAMETROS } from "./parametros.ts";
import type { Aviso } from "./plano.ts";

export type Valor = { nivel: Nivel; valor: number };

const media = (numeros: number[]) => (numeros.length ? numeros.reduce((a, b) => a + b, 0) / numeros.length : 1);

/** Valor de cada matéria: questões x peso x necessidade do nível. Dado ausente vira regra, com aviso. */
export function valorDasMaterias(materias: Entrada["materias"]): { valores: Valor[]; avisos: Aviso[] } {
  const avisos: Aviso[] = [];

  const semPeso = materias.filter((m) => m.peso === null).map((m) => m.id);
  if (semPeso.length === materias.length) avisos.push({ codigo: "peso_nao_informado" });
  else if (semPeso.length) avisos.push({ codigo: "peso_ausente_em_algumas", materias: semPeso });

  const questoes = materias.flatMap((m) => (m.questoes === null ? [] : [m.questoes]));
  if (questoes.length === 0) avisos.push({ codigo: "questoes_nao_informadas" });
  else if (questoes.length < materias.length) {
    avisos.push({ codigo: "questoes_ausentes_em_algumas", materias: materias.filter((m) => m.questoes === null).map((m) => m.id) });
  }
  // Sem o dado, a matéria vale a média das outras: conta igual a elas, nem mais nem menos.
  const questoesMedias = media(questoes);
  const pesoMedio = media(materias.flatMap((m) => (m.peso === null ? [] : [m.peso])));

  const valores = materias.map((m) => {
    const nivel = m.nivel ?? "nunca";
    return { nivel, valor: (m.questoes ?? questoesMedias) * (m.peso ?? pesoMedio) * PARAMETROS.niveis[nivel].necessidade };
  });
  return { valores, avisos };
}
