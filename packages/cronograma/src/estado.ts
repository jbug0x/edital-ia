import { diaDaSemana, numeroDoDia } from "./datas.ts";
import type { Disponibilidade, Entrada } from "./esquema.ts";
import { PARAMETROS, PASSO } from "./parametros.ts";
import type { Valor } from "./valor.ts";

/** Um assunto do edital com o que já foi feito dele. Matéria sem assuntos vira um só, com `topico: null`. */
export type Item = {
  indice: number;
  materia: number;
  topico: string | null;
  chave: string;
  /** Tempo por assunto, em passos: o que decide se cabe, o menor da divisão pelos pontos e o maior. */
  minimo: number;
  piso: number;
  maximo: number;
  estudados: number;
  terminado: boolean;
  /** Dia do último estudo e do último contato, contando revisões. */
  ultimoEstudo: number | null;
  ultimoContato: number | null;
  revisoesFeitas: Set<number>;
  minutosRevisados: number;
  minutosDeReforco: number;
  numerosDeEstudo: Set<number>;
  numerosDeReforco: Set<number>;
};

export type Estado = {
  hoje: number;
  prova: number;
  /** Primeiro dia com progresso. `null` se ainda não há nenhum. */
  inicio: number | null;
  itens: Item[];
  itemPorChave: Map<string, Item>;
  porMateria: Item[][];
  geral: { minutos: number; numeros: Set<number> }[];
  /** Só o que ainda vale para o edital de agora. */
  minutosFeitos: number;
  /** Feito hoje, inclusive em tarefa que não existe mais: o tempo do dia já foi gasto. */
  hojeTotal: number;
  hojeRevisao: number;
  hojeUltimaMateria: { estudo: number | null; geral: number | null };
  ignoradas: string[];
};

export const emPassos = (minutos: number) => Math.round(minutos / PASSO);

// "estudo:t:<assunto>:2", "revisao:t:<assunto>:7", "revisao:t:<assunto>:r1", "geral:m:<matéria>:3".
// O id do meio pode ter ":", por isso a leitura vai das pontas para o centro.
const FORMATO = /^(estudo|revisao|geral):([tm]:[\s\S]+):(r?)([1-9]\d{0,5})$/;

export function lerEstado(e: Entrada, valores: Valor[]): Estado {
  const itens: Item[] = [];
  const porMateria = e.materias.map((m, materia) => {
    const { minimo, maximo } = PARAMETROS.niveis[(valores[materia] as Valor).nivel];
    const topicos: (string | null)[] = m.topicos.length ? m.topicos.map((t) => t.id) : [null];
    return topicos.map((topico) => {
      const item: Item = {
        indice: itens.length,
        materia,
        topico,
        chave: topico === null ? `m:${m.id}` : `t:${topico}`,
        minimo: emPassos(minimo),
        piso: Math.min(emPassos(minimo), emPassos(PARAMETROS.pisoPorAssunto)),
        maximo: emPassos(maximo),
        estudados: 0,
        terminado: false,
        ultimoEstudo: null,
        ultimoContato: null,
        revisoesFeitas: new Set(),
        minutosRevisados: 0,
        minutosDeReforco: 0,
        numerosDeEstudo: new Set(),
        numerosDeReforco: new Set(),
      };
      itens.push(item);
      return item;
    });
  });

  const estado: Estado = {
    hoje: numeroDoDia(e.hoje),
    prova: numeroDoDia(e.prova.data),
    inicio: null,
    itens,
    itemPorChave: new Map(itens.map((i) => [i.chave, i])),
    porMateria,
    geral: e.materias.map(() => ({ minutos: 0, numeros: new Set() })),
    minutosFeitos: 0,
    hojeTotal: 0,
    hojeRevisao: 0,
    hojeUltimaMateria: { estudo: null, geral: null },
    ignoradas: [],
  };

  const materiaPorChave = new Map(e.materias.map((m, i) => [`m:${m.id}`, i]));
  /** Primeiro dia de cada parte estudada, e as partes que diziam terminar o assunto. */
  const partes = new Map<Item, { dia: Map<number, number>; finais: { numero: number; dia: number }[] }>();
  // Estudo da matéria inteira, de antes de a retificação dizer os assuntos dela.
  const semAssunto = e.materias.map(() => ({ minutos: 0, dia: 0 }));
  for (const p of e.progresso) {
    if (p.minutos === 0) continue;
    const dia = numeroDoDia(p.data);
    estado.inicio = Math.min(estado.inicio ?? dia, dia);
    const ehHoje = dia === estado.hoje;
    if (ehHoje) estado.hojeTotal += p.minutos;

    const [, tipo, chave = "", reforco, numeroLido] = FORMATO.exec(p.tarefa) ?? [];
    const numero = Number(numeroLido);
    const item = estado.itemPorChave.get(chave);
    const materia = materiaPorChave.get(chave);
    if (tipo === "geral" && materia !== undefined && !reforco) {
      const g = estado.geral[materia] as Estado["geral"][number];
      g.minutos += p.minutos;
      g.numeros.add(numero);
      if (ehHoje) estado.hojeUltimaMateria.geral = materia;
    } else if (tipo === "estudo" && item && !reforco) {
      item.estudados += p.minutos;
      item.numerosDeEstudo.add(numero);
      const doItem = partes.get(item) ?? { dia: new Map<number, number>(), finais: [] };
      partes.set(item, doItem);
      doItem.dia.set(numero, Math.min(doItem.dia.get(numero) ?? dia, dia));
      if (p.terminouAssunto) doItem.finais.push({ numero, dia });
      item.ultimoEstudo = Math.max(item.ultimoEstudo ?? dia, dia);
      item.ultimoContato = Math.max(item.ultimoContato ?? dia, dia);
      if (ehHoje) estado.hojeUltimaMateria.estudo = item.materia;
    } else if (tipo === "revisao" && item && (reforco || (PARAMETROS.revisoes as readonly number[]).includes(numero))) {
      if (reforco) {
        item.numerosDeReforco.add(numero);
        item.minutosDeReforco += p.minutos;
      } else {
        item.revisoesFeitas.add(numero);
        item.minutosRevisados += p.minutos;
      }
      item.ultimoContato = Math.max(item.ultimoContato ?? dia, dia);
      if (ehHoje) estado.hojeRevisao += p.minutos;
    } else if (tipo === "estudo" && materia !== undefined && !reforco) {
      const s = semAssunto[materia] as (typeof semAssunto)[number];
      s.minutos += p.minutos;
      s.dia = Math.max(s.dia, dia);
    } else if (tipo === "revisao" && materia !== undefined) {
      // Não dá para saber de qual assunto foi. Conta só o tempo.
      ((porMateria[materia] as Item[])[0] as Item).minutosRevisados += p.minutos;
    } else {
      estado.ignoradas.push(p.tarefa);
      continue;
    }
    estado.minutosFeitos += p.minutos;
  }

  // A última parte só termina o assunto se nenhuma anterior falta. Se uma anterior foi feita em outro dia, depois
  // dela, quem diz se o assunto terminou é essa outra: o plano já tinha mudado.
  for (const [item, { dia, finais }] of partes) {
    item.terminado = finais.some((final) => {
      for (let n = 1; n < final.numero; n++) if ((dia.get(n) ?? Infinity) > final.dia) return false;
      return true;
    });
  }
  // O tempo da matéria inteira se divide por igual entre os assuntos que apareceram.
  semAssunto.forEach(({ minutos, dia }, m) => {
    const lista = porMateria[m] as Item[];
    const passos = Math.floor(minutos / PASSO);
    lista.forEach((item, i) => {
      const parte = (Math.floor(passos / lista.length) + (i < passos % lista.length ? 1 : 0)) * PASSO + (i === 0 ? minutos % PASSO : 0);
      if (parte === 0) return;
      item.estudados += parte;
      item.ultimoEstudo = Math.max(item.ultimoEstudo ?? dia, dia);
      item.ultimoContato = Math.max(item.ultimoContato ?? dia, dia);
    });
  });
  return estado;
}

/** Passos livres de cada dia, de hoje à véspera. De hoje sai o que já foi estudado. */
export function passosLivres(estado: Estado, minutosPorDia: Disponibilidade): number[] {
  const livres: number[] = [];
  for (let dia = estado.hoje; dia < estado.prova; dia++) {
    const minutos = minutosPorDia[diaDaSemana(dia)] - (dia === estado.hoje ? estado.hojeTotal : 0);
    livres.push(Math.max(0, Math.floor(minutos / PASSO)));
  }
  return livres;
}
