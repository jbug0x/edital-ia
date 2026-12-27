import type { MateriaConferida, Respostas } from "../tipos";

/*
 * A pessoa muda o que está vendo, mas o guardado pode já ser outro: ela mexeu em outro aparelho, ou a mudança anterior
 * deste ainda estava a caminho. Aqui só o que ela mudou de fato entra no que está guardado agora.
 */

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Só o que a pessoa edita, sempre na mesma ordem. */
const oQueSeEdita = ({ nome, questoes, peso, pesoDispensado, assuntos }: MateriaConferida) => [nome, questoes, peso, pesoDispensado, assuntos.map((a) => [a.id, a.nome])];
const mesma = (a: MateriaConferida, b: MateriaConferida) => igual(oQueSeEdita(a), oQueSeEdita(b));

class Conflito extends Error {}

/** Vale o novo se ninguém mais mexeu, ou se mexeram do mesmo jeito. */
function escolher<T>(novo: T, visto: T, atual: T): T {
  if (igual(novo, visto)) return atual;
  if (igual(atual, visto) || igual(atual, novo)) return novo;
  throw new Conflito();
}

function juntarMaterias(novas: MateriaConferida[], vistas: MateriaConferida[], atuais: MateriaConferida[]): MateriaConferida[] {
  const de = (lista: MateriaConferida[], id: string) => lista.find((m) => m.id === id);
  const juntas = atuais.flatMap((atual) => {
    const [nova, vista] = [de(novas, atual.id), de(vistas, atual.id)];
    if (!vista) return [nova ?? atual];
    if (nova && mesma(nova, vista)) return [atual];
    // Mudou ou tirou aqui: só vale se a de agora é a que a pessoa via.
    if (mesma(atual, vista)) return nova ? [nova] : [];
    if (nova && mesma(atual, nova)) return [atual];
    throw new Conflito();
  });
  novas.forEach((nova, i) => {
    if (de(atuais, nova.id)) return;
    const vista = de(vistas, nova.id);
    if (!vista) juntas.splice(i, 0, nova);
    else if (!mesma(nova, vista)) throw new Conflito(); // mudada aqui e tirada lá
  });
  return juntas;
}

function juntarNiveis(novos: Respostas["niveis"], vistos: Respostas["niveis"], atuais: Respostas["niveis"]): Respostas["niveis"] {
  const ids = new Set([novos, vistos, atuais].flatMap((n) => Object.keys(n)));
  return Object.fromEntries(
    [...ids].flatMap((id) => {
      const nivel = escolher(novos[id] ?? null, vistos[id] ?? null, atuais[id] ?? null);
      return nivel ? [[id, nivel]] : [];
    }),
  );
}

/** `visto`: as respostas na tela quando a pessoa começou a mexer. `null`: as duas mudaram a mesma coisa, e a pessoa decide. */
export function juntar(parte: Partial<Respostas>, visto: Respostas, atual: Respostas): Partial<Respostas> | null {
  try {
    return {
      ...parte,
      ...(parte.prova && { prova: escolher(parte.prova, visto.prova, atual.prova) }),
      ...(parte.minutosPorDia && { minutosPorDia: escolher(parte.minutosPorDia, visto.minutosPorDia, atual.minutosPorDia) }),
      ...(parte.materias && { materias: juntarMaterias(parte.materias, visto.materias, atual.materias) }),
      ...(parte.niveis && { niveis: juntarNiveis(parte.niveis, visto.niveis, atual.niveis) }),
    };
  } catch (erro) {
    if (erro instanceof Conflito) return null;
    throw erro;
  }
}
