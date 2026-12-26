import { diaDaSemana, DIAS_DA_SEMANA } from "./datas.ts";
import type { Disponibilidade } from "./esquema.ts";
import { emPassos, passosLivres, type Estado, type Item } from "./estado.ts";
import { PARAMETROS, PASSO } from "./parametros.ts";
import type { Valor } from "./valor.ts";

/*
 * O plano não guarda memória do anterior. Para cumprir o prazo não embaralhar nada, tudo aqui parte de
 * "já estudado + tempo que resta", que não muda quando a pessoa faz o previsto.
 */

export type Orcamento = {
  cabe: boolean;
  /** Passos por assunto, no total, pelo índice do item. */
  previsto: number[];
  /** Passos que faltam estudar de cada assunto dentro do plano. Fora do plano ou feito: 0. */
  resto: number[];
  paraOFim: Item[];
  /** Passos livres antes da revisão geral e dentro dela. */
  conteudo: number;
  reserva: number;
  /** Tamanho da reserva inteira, contando a parte já feita. */
  reservaTotal: number;
  /** Quantas das revisões espaçadas o plano garante por assunto. */
  revisoes: number;
  minutosQueFaltam: number;
  noMaximo: boolean;
};

const revisoesPorAssunto = PARAMETROS.revisoes.length;

/**
 * Só a pessoa termina um assunto, ao fazer a última parte inteira. Se isso viesse da soma dos minutos, um
 * assunto dado como feito reabriria quando o previsto crescesse. Sem terminar, falta ao menos uma tarefa curta.
 */
const restoCom = (i: Item, previsto: number) => (i.terminado ? 0 : Math.max(1, emPassos(previsto * PASSO - i.estudados)));

function separarReserva(estado: Estado, livres: number) {
  const geralFeita = estado.geral.reduce((a, g) => a + g.minutos, 0);
  const total = estado.minutosFeitos + livres * PASSO;
  const reservaTotal = Math.round((total * PARAMETROS.reservaFinal) / PASSO);
  const reserva = Math.min(livres, Math.max(0, reservaTotal - emPassos(geralFeita)));
  return { total, geralFeita, reservaTotal, reserva, conteudo: livres - reserva };
}

/** Minutos que o assunto consome com esse previsto, somando o que já foi gasto. */
function custo(i: Item, previsto: number): number {
  if (!i.terminado) return i.estudados + restoCom(i, previsto) * PASSO;
  // Terminou antes do mínimo: vale o tempo real. Senão, conta o previsto, para o plano não crescer a cada assunto feito.
  return i.estudados < i.minimo * PASSO ? i.estudados : Math.max(i.estudados, previsto * PASSO);
}

function custoDasRevisoes(itens: Item[], quantas: number): number {
  const garantidas = PARAMETROS.revisoes.slice(0, quantas);
  let minutos = 0;
  for (const i of itens) {
    minutos += i.minutosRevisados + i.minutosDeReforco;
    for (const r of garantidas) if (!i.revisoesFeitas.has(r)) minutos += PARAMETROS.minutosPorRevisao;
  }
  return minutos;
}

/** Divide um tanto de passos entre as matérias, pelo valor, e o de cada matéria entre os assuntos. */
function dividir(estado: Estado, valores: Valor[], passos: number): number[] {
  const soma = valores.reduce((a, v) => a + v.valor, 0);
  const previsto: number[] = [];
  estado.porMateria.forEach((itens, m) => {
    const { minimo, maximo } = itens[0] as Item;
    const n = itens.length;
    const parte = soma > 0 ? Math.floor((passos * (valores[m] as Valor).valor) / soma) : Math.floor(passos / valores.length);
    const daMateria = Math.min(n * maximo, Math.max(n * minimo, parte));
    for (let i = 0; i < n; i++) previsto.push(Math.floor(daMateria / n) + (i < daMateria % n ? 1 : 0));
  });
  return previsto;
}

const somaDosRestos = (itens: Item[], previsto: number[]) => itens.reduce((a, i) => a + restoCom(i, previsto[i.indice] as number), 0);

export function orcar(estado: Estado, valores: Valor[], livres: number): Orcamento {
  const { itens } = estado;
  const r = separarReserva(estado, livres);
  const teto = r.total - r.reservaTotal * PASSO - Math.max(0, r.geralFeita - r.reservaTotal * PASSO);
  const cabeCom = (previsto: number[], revisoes: number) =>
    somaDosRestos(itens, previsto) <= r.conteudo &&
    itens.reduce((a, i) => a + custo(i, previsto[i.indice] as number), 0) + custoDasRevisoes(itens, revisoes) <= teto;

  let previsto = itens.map((i) => i.minimo);
  const faltaEstudar = somaDosRestos(itens, previsto);
  const cabe = faltaEstudar <= r.conteudo;

  // O que cede primeiro: minutos acima do mínimo, revisão de 30 dias, de 7, de 1 e, por último, assuntos.
  let revisoes = cabe ? revisoesPorAssunto : 0;
  while (revisoes > 0 && !cabeCom(previsto, revisoes)) revisoes--;
  if (revisoes === revisoesPorAssunto) {
    let certo = 0;
    let errado = 2 ** 40;
    while (errado - certo > 1) {
      const meio = Math.floor((certo + errado) / 2);
      if (cabeCom(dividir(estado, valores, meio), revisoes)) certo = meio;
      else errado = meio;
    }
    previsto = dividir(estado, valores, certo);
  }

  let resto = itens.map((i) => restoCom(i, previsto[i.indice] as number));
  let paraOFim: Item[] = [];
  let minutosQueFaltam = 0;
  if (!cabe) {
    ({ resto, paraOFim } = escolher(estado, valores, resto, r.conteudo));
    let extra = faltaEstudar - r.conteudo;
    while (separarReserva(estado, livres + extra).conteudo < faltaEstudar) extra++;
    minutosQueFaltam = extra * PASSO;
  }
  return {
    cabe,
    previsto,
    resto,
    paraOFim,
    conteudo: r.conteudo,
    reserva: r.reserva,
    reservaTotal: r.reservaTotal,
    revisoes,
    minutosQueFaltam,
    noMaximo: itens.every((i) => previsto[i.indice] === i.maximo),
  };
}

/**
 * Quando não cabe: primeiro um assunto de cada matéria, da mais à menos valiosa. Depois, a vez é da matéria
 * com mais valor por assunto já escolhido, para a cobertura seguir o valor. Dentro da matéria, a ordem do edital,
 * com os já começados na frente.
 */
function escolher(estado: Estado, valores: Valor[], restos: number[], conteudo: number) {
  const filas = estado.porMateria.map((itens) => {
    const abertos = itens.filter((i) => !i.terminado);
    return [...abertos.filter((i) => i.estudados > 0), ...abertos.filter((i) => i.estudados === 0)];
  });
  const escolhidos = estado.porMateria.map((itens, m) => itens.length - (filas[m] as Item[]).length);
  const resto = restos.map(() => 0);
  const paraOFim: Item[] = [];
  let sobra = conteudo;
  for (;;) {
    let melhor = -1;
    for (let m = 0; m < filas.length; m++) {
      if (!(filas[m] as Item[]).length) continue;
      if (melhor < 0) {
        melhor = m;
        continue;
      }
      const [nm, nb] = [escolhidos[m] as number, escolhidos[melhor] as number];
      const [vm, vb] = [(valores[m] as Valor).valor, (valores[melhor] as Valor).valor];
      if ((nm === 0) !== (nb === 0) ? nm === 0 : vm / (nm + 1) > vb / (nb + 1)) melhor = m;
    }
    if (melhor < 0) break;
    const item = (filas[melhor] as Item[]).shift() as Item;
    const passos = restos[item.indice] as number;
    if (passos <= sobra) {
      sobra -= passos;
      resto[item.indice] = passos;
    } else paraOFim.push(item);
    escolhidos[melhor] = (escolhidos[melhor] as number) + 1;
  }
  // O tempo que sobra começa o primeiro da lista, em vez de ficar vazio.
  if (paraOFim[0]) resto[paraOFim[0].indice] = sobra;
  return { resto, paraOFim };
}

/**
 * Menor disponibilidade em que o mínimo de tudo cabe, de 30 em 30 minutos por dia da semana. Parte da que a
 * pessoa informou: soma nos dias em que ela já estuda e só usa folga quando os outros chegam a 12 horas.
 * Se já cabe, tira tempo dos dias mais cheios. Dia da semana que não aparece até a prova não muda.
 */
export function semanaNecessaria(estado: Estado, minutosPorDia: Disponibilidade): { minutos: number; minutosPorDia: Disponibilidade } | null {
  const precisa = somaDosRestos(estado.itens, estado.itens.map((i) => i.minimo));
  const cabe = (d: Disponibilidade) => separarReserva(estado, passosLivres(estado, d).reduce((a, b) => a + b, 0)).conteudo >= precisa;
  const existentes = new Set<string>();
  for (let dia = estado.hoje; dia < Math.min(estado.prova, estado.hoje + 7); dia++) existentes.add(diaDaSemana(dia));
  const usaveis = DIAS_DA_SEMANA.filter((d) => existentes.has(d));
  const semana = { ...minutosPorDia };

  const resposta = () => ({ minutos: DIAS_DA_SEMANA.reduce((a, d) => a + semana[d], 0), minutosPorDia: semana });
  if (cabe(semana)) {
    for (;;) {
      const dia = usaveis.filter((d) => semana[d] > 0).sort((a, b) => semana[b] - semana[a])[0];
      if (!dia) return resposta();
      semana[dia] -= 30;
      if (!cabe(semana)) {
        semana[dia] += 30;
        return resposta();
      }
    }
  }
  while (!cabe(semana)) {
    const abaixo = usaveis.filter((d) => semana[d] < 720);
    const deEstudo = abaixo.filter((d) => minutosPorDia[d] > 0);
    const dia = (deEstudo.length ? deEstudo : abaixo).sort((a, b) => semana[a] - minutosPorDia[a] - (semana[b] - minutosPorDia[b]))[0];
    if (!dia) return null;
    semana[dia] += 30;
  }
  return resposta();
}
