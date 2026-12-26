import { diaDaSemana, DIAS_DA_SEMANA } from "./datas.ts";
import type { Disponibilidade } from "./esquema.ts";
import { emPassos, passosLivres, type Estado, type Item } from "./estado.ts";
import { PARAMETROS, PASSO } from "./parametros.ts";
import type { Semana } from "./plano.ts";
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
  /** Quantas revisões de cada prazo (1, 7 e 30 dias) ainda têm tempo guardado, no plano todo. */
  revisoes: number[];
  /** Quantos prazos, a partir do primeiro, têm tempo guardado para todos os assuntos. */
  revisoesPorAssunto: number;
  minutosQueFaltam: number;
  noMaximo: boolean;
};

const REVISAO = PARAMETROS.minutosPorRevisao;
const somar = <T>(lista: readonly T[], valor: (x: T) => number) => lista.reduce((a, x) => a + valor(x), 0);

const temOMinimo = (i: Item) => i.estudados > (i.minimo - 1) * PASSO;

/**
 * Passos que faltam. Menos de um passo é nada, e o assunto está feito, mesmo sem a pessoa ter feito a última parte
 * inteira. Abaixo do mínimo, porém, só a pessoa termina: falta ao menos uma tarefa curta. Senão, um assunto dado
 * como feito poderia sair do plano num atraso.
 */
const restoCom = (i: Item, previsto: number) =>
  i.terminado ? 0 : Math.max(temOMinimo(i) ? 0 : 1, Math.floor((previsto * PASSO - i.estudados) / PASSO));

/** Minutos que o assunto consome com esse previsto, somando o que já foi gasto. */
function custo(i: Item, previsto: number): number {
  if (!i.terminado) return i.estudados + restoCom(i, previsto) * PASSO;
  // Terminou antes do piso: vale o tempo real. Senão, conta como se estivesse aberto, para o plano não crescer a
  // cada assunto feito.
  return i.estudados + (i.estudados < i.piso * PASSO ? 0 : Math.max(0, Math.floor((previsto * PASSO - i.estudados) / PASSO)) * PASSO);
}

function separarReserva(estado: Estado, livres: number) {
  const geralFeita = somar(estado.geral, (g) => g.minutos);
  const total = estado.minutosFeitos + livres * PASSO;
  const reservaTotal = Math.round((total * PARAMETROS.reservaFinal) / PASSO);
  const reserva = Math.min(livres, Math.max(0, reservaTotal - emPassos(geralFeita)));
  /** Minutos para estudo e revisões espaçadas, do começo ao fim, contando os já gastos. */
  const teto = total - Math.max(reservaTotal * PASSO, geralFeita);
  return { reservaTotal, reserva, conteudo: livres - reserva, teto };
}

/**
 * Escolhe os assuntos que cabem. Cada um custa o seu mínimo, contra o tempo todo: já estudado + restante. Assim, um
 * dia perdido tira do plano só o que cabia nele, mesmo que os assuntos já feitos tenham levado mais ou menos que isso.
 *
 * Primeiro um assunto de cada matéria, da mais à menos valiosa. Depois, a vez é da matéria com mais valor por assunto
 * já escolhido, para a cobertura seguir o valor. Dentro da matéria, a ordem do edital, com os já começados na frente.
 */
function escolher(estado: Estado, valores: Valor[], { conteudo, teto }: { conteudo: number; teto: number }) {
  const jaDentro = (i: Item) => i.terminado || temOMinimo(i);
  const dentro = new Set(estado.itens.filter(jaDentro));
  const filas = estado.porMateria.map((itens) => {
    const abertos = itens.filter((i) => !jaDentro(i));
    return [...abertos.filter((i) => i.estudados > 0), ...abertos.filter((i) => i.estudados === 0)];
  });
  const vistos = estado.porMateria.map((itens, m) => itens.length - (filas[m] as Item[]).length);
  const paraOFim: Item[] = [];
  let sobra = Math.floor((teto - somar(estado.itens, (i) => i.minutosRevisados + i.minutosDeReforco + (dentro.has(i) ? i.minimo * PASSO : 0))) / PASSO);
  let sobraNoPiso = conteudo;
  let noMaximo = somar([...dentro], (i) => restoCom(i, i.maximo));
  for (;;) {
    let melhor = -1;
    for (let m = 0; m < filas.length; m++) {
      if (!(filas[m] as Item[]).length) continue;
      if (melhor < 0) {
        melhor = m;
        continue;
      }
      const [nm, nb] = [vistos[m] as number, vistos[melhor] as number];
      const [vm, vb] = [(valores[m] as Valor).valor, (valores[melhor] as Valor).valor];
      if ((nm === 0) !== (nb === 0) ? nm === 0 : vm / (nm + 1) > vb / (nb + 1)) melhor = m;
    }
    if (melhor < 0) break;
    const item = (filas[melhor] as Item[]).shift() as Item;
    vistos[melhor] = (vistos[melhor] as number) + 1;
    const noPiso = restoCom(item, item.piso);
    // A segunda conta é de quem terminou muitos assuntos em menos que o mínimo: se ninguém mais usaria o tempo, cabe.
    if ((item.minimo <= sobra && noPiso <= sobraNoPiso) || noMaximo + restoCom(item, item.minimo) <= conteudo) {
      sobra -= item.minimo;
      sobraNoPiso -= noPiso;
      noMaximo += restoCom(item, item.maximo);
      dentro.add(item);
    } else paraOFim.push(item);
  }
  // O tempo que não completa um assunto começa o primeiro que ficou de fora. Sem mais nada aberto, ele leva tudo.
  const primeiro = paraOFim[0];
  const doPrimeiro = !primeiro ? 0 : noMaximo === 0 ? conteudo : Math.max(0, Math.min(sobraNoPiso, sobra - Math.ceil(primeiro.estudados / PASSO)));
  return { dentro, paraOFim, doPrimeiro };
}

/** Responde se tudo cabe com tantos passos livres. Só faz a escolha inteira quando a conta simples não decide. */
function medidorDeCabe(estado: Estado, valores: Valor[]) {
  const { itens } = estado;
  const minimoTotal = somar(itens, (i) => i.minimo * PASSO + i.minutosRevisados + i.minutosDeReforco);
  const faltaNoPiso = somar(itens, (i) => (temOMinimo(i) ? 0 : restoCom(i, i.piso)));
  const algumCurto = itens.some((i) => i.terminado && i.estudados < i.minimo * PASSO);
  return (r: { conteudo: number; teto: number }) => {
    if (minimoTotal <= r.teto && faltaNoPiso <= r.conteudo) return true;
    return algumCurto && escolher(estado, valores, r).paraOFim.length === 0;
  };
}

/**
 * Tempo para as revisões: o que passa do mínimo de cada assunto, primeiro para as de 1 dia, depois 7 e 30.
 * Revisão que cairia depois do último dia de conteúdo não conta: com os assuntos terminando em ritmo igual,
 * a de 30 dias só existe para os que terminam 30 dias antes do fim.
 */
function guardarRevisoes(estado: Estado, livres: number[], conteudo: number, teto: number) {
  const { itens } = estado;
  let ultimoDia = 0;
  for (let soma = 0; ultimoDia < livres.length && soma + (livres[ultimoDia] as number) < conteudo; ultimoDia++) soma += livres[ultimoDia] as number;
  const primeiroDia = estado.inicio ?? estado.hoje + Math.max(0, livres.findIndex((l) => l > 0));
  const janela = estado.hoje + ultimoDia - primeiroDia + 1;

  const feitas = PARAMETROS.revisoes.map((r) => somar(itens, (i) => (i.revisoesFeitas.has(r) ? 1 : 0)));
  const possiveis = PARAMETROS.revisoes.map((r) => Math.ceil(itens.length * Math.max(0, 1 - r / janela)));
  const tempo = teto - somar(itens, (i) => i.minutosDeReforco);
  const noTotal = Math.floor((tempo - somar(itens, (i) => i.minimo * PASSO)) / REVISAO) - somar(feitas, (f) => f);
  const noQueResta = Math.floor((tempo - somar(itens, (i) => i.minutosRevisados + i.estudados + restoCom(i, i.piso) * PASSO)) / REVISAO);
  let sobra = Math.max(0, Math.min(noTotal, noQueResta));
  const revisoes = possiveis.map((n, k) => {
    const guardadas = Math.min(sobra, Math.max(0, n - (feitas[k] as number)));
    sobra -= guardadas;
    return guardadas;
  });
  const cedeu = possiveis.findIndex((n, k) => (revisoes[k] as number) + (feitas[k] as number) < n);
  return { revisoes, revisoesPorAssunto: cedeu < 0 ? possiveis.length : cedeu };
}

/** Divide um tanto de passos entre as matérias, pelo valor, e o de cada matéria entre os assuntos que estão no plano. */
function dividir(porMateria: Item[][], valores: Valor[], passos: number): Map<Item, number> {
  const soma = somar(valores, (v) => v.valor);
  const previsto = new Map<Item, number>();
  porMateria.forEach((itens, m) => {
    const n = itens.length;
    if (!itens[0]) return;
    const { piso, maximo } = itens[0];
    const parte = soma > 0 ? Math.floor((passos * (valores[m] as Valor).valor) / soma) : Math.floor(passos / valores.length);
    const daMateria = Math.min(n * maximo, Math.max(n * piso, parte));
    itens.forEach((item, i) => previsto.set(item, Math.floor(daMateria / n) + (i < daMateria % n ? 1 : 0)));
  });
  return previsto;
}

/** A maior divisão pelos pontos que cabe em `minutos`, que já conta o que foi estudado, e em `conteudo`. */
function dividirTudo(porMateria: Item[][], valores: Valor[], minutos: number, conteudo: number): Map<Item, number> {
  const sobraDe = (previsto: Map<Item, number>) => {
    let [falta, gasto] = [0, 0];
    for (const [i, p] of previsto) {
      falta += restoCom(i, p);
      gasto += custo(i, p);
    }
    return Math.min(conteudo - falta, Math.floor((minutos - gasto) / PASSO));
  };
  // Quando uma matéria chega ao máximo, as outras não ficam com a parte dela: o que passa vira reforço, pelos pontos.
  const soma = somar(valores, (v) => v.valor);
  const chegamAoMaximo = porMateria.flatMap((itens, m) => (itens[0] && (valores[m] as Valor).valor > 0 ? [(itens.length * itens[0].maximo * soma) / (valores[m] as Valor).valor] : []));
  let certo = 0;
  let errado = Math.min(2 ** 40, Math.ceil(Math.max(minutos / PASSO, Math.min(...chegamAoMaximo, 2 ** 40))) + 1);
  while (errado - certo > 1) {
    const meio = Math.floor((certo + errado) / 2);
    if (sobraDe(dividir(porMateria, valores, meio)) >= 0) certo = meio;
    else errado = meio;
  }
  const previsto = dividir(porMateria, valores, certo);
  // Matérias de valor igual crescem juntas: os passos que não dão para todas vão para as primeiras.
  let sobra = sobraDe(previsto);
  for (const [item, p] of dividir(porMateria, valores, certo + 1)) {
    const antes = previsto.get(item) as number;
    // Quem já terminou com esse passo não gasta outro.
    const gasta = custo(item, p) > custo(item, antes);
    if (p === antes || (gasta && sobra <= 0)) continue;
    previsto.set(item, p);
    if (gasta) sobra--;
  }
  return previsto;
}

/** Também marca como terminado o assunto em que falta menos de um passo para o previsto. */
export function orcar(estado: Estado, valores: Valor[], dias: number[]): Orcamento {
  const { itens } = estado;
  const livres = somar(dias, (d) => d);
  const { teto, ...r } = separarReserva(estado, livres);
  const { dentro, paraOFim, doPrimeiro } = escolher(estado, valores, { teto, conteudo: r.conteudo });
  const primeiro = paraOFim[0];

  // O que cede primeiro: minutos acima do mínimo, revisão de 30 dias, de 7, de 1 e, por último, assuntos.
  const guardadas = guardarRevisoes(estado, dias, r.conteudo, teto);
  const deRevisao = somar(itens, (i) => i.minutosRevisados + i.minutosDeReforco) + somar(guardadas.revisoes, (n) => n) * REVISAO;
  const foraDoPlano = somar(paraOFim, (i) => i.estudados) + doPrimeiro * PASSO;
  const noPlano = estado.porMateria.map((lista) => lista.filter((i) => dentro.has(i)));
  const divisao = dividirTudo(noPlano, valores, teto - deRevisao - foraDoPlano, r.conteudo - doPrimeiro);
  const previsto = itens.map((i) => divisao.get(i) ?? i.minimo);
  const resto = itens.map((i) => (dentro.has(i) ? restoCom(i, previsto[i.indice] as number) : i === primeiro ? doPrimeiro : 0));
  for (const i of dentro) i.terminado ||= resto[i.indice] === 0;

  let minutosQueFaltam = 0;
  if (primeiro) {
    const cabeCom = medidorDeCabe(estado, valores);
    let [falta, basta] = [0, 1];
    while (!cabeCom(separarReserva(estado, livres + basta))) [falta, basta] = [basta, basta * 2];
    while (basta - falta > 1) {
      const meio = Math.floor((falta + basta) / 2);
      if (cabeCom(separarReserva(estado, livres + meio))) basta = meio;
      else falta = meio;
    }
    minutosQueFaltam = basta * PASSO;
  }
  return {
    ...r,
    ...guardadas,
    cabe: !primeiro,
    previsto,
    resto,
    paraOFim,
    minutosQueFaltam,
    noMaximo: itens.some((i) => previsto[i.indice] === i.maximo),
  };
}

/**
 * Menor disponibilidade em que o mínimo de tudo cabe, de 30 em 30 minutos por dia da semana, com ou sem as
 * revisões de 1 e 7 dias. Parte da que a pessoa informou e soma, nesta ordem: nos dias em que ela já estuda, até
 * `sugestaoPorDia`; nas folgas, até o mesmo limite; e só então até 12 horas. Se já cabe, tira tempo dos dias mais
 * cheios. Dia da semana que não aparece até a prova não muda.
 */
export function semanaNecessaria(estado: Estado, valores: Valor[], minutosPorDia: Disponibilidade, comRevisoes = false): Semana | null {
  const cabeCom = medidorDeCabe(estado, valores);
  const serve = (d: Disponibilidade) => {
    const livres = passosLivres(estado, d);
    const r = separarReserva(estado, somar(livres, (l) => l));
    return cabeCom(r) && (!comRevisoes || guardarRevisoes(estado, livres, r.conteudo, r.teto).revisoesPorAssunto >= 2);
  };
  const existentes = new Set<string>();
  for (let dia = estado.hoje; dia < Math.min(estado.prova, estado.hoje + 7); dia++) existentes.add(diaDaSemana(dia));
  const usaveis = DIAS_DA_SEMANA.filter((d) => existentes.has(d));
  const deEstudo = usaveis.filter((d) => minutosPorDia[d] > 0);
  const semana = { ...minutosPorDia };

  const resposta = () => ({ minutos: somar(DIAS_DA_SEMANA, (d) => semana[d]), minutosPorDia: semana });
  if (serve(semana)) {
    for (;;) {
      const dia = usaveis.filter((d) => semana[d] > 0).sort((a, b) => semana[b] - semana[a])[0];
      if (!dia) return resposta();
      semana[dia] -= 30;
      if (!serve(semana)) {
        semana[dia] += 30;
        return resposta();
      }
    }
  }
  const etapas = [[deEstudo, PARAMETROS.sugestaoPorDia], [usaveis, PARAMETROS.sugestaoPorDia], [deEstudo, 720], [usaveis, 720]] as const;
  for (const [dias, limite] of etapas) {
    for (;;) {
      const dia = dias.filter((d) => semana[d] < limite).sort((a, b) => semana[a] - minutosPorDia[a] - (semana[b] - minutosPorDia[b]))[0];
      if (!dia) break;
      semana[dia] += 30;
      if (serve(semana)) return resposta();
    }
  }
  return null;
}
