import { emPassos, type Estado, type Item } from "./estado.ts";
import type { Orcamento } from "./orcamento.ts";
import { PARAMETROS, PASSO } from "./parametros.ts";
import type { Tarefa } from "./plano.ts";
import type { Valor } from "./valor.ts";

type Agendada = { item: Item; dias: number };

const REVISOES: readonly number[] = PARAMETROS.revisoes;
const REVISAO = emPassos(PARAMETROS.minutosPorRevisao);
const REFORCO = emPassos(PARAMETROS.minutosPorReforco);
const BLOCO = emPassos(PARAMETROS.blocoMaximo);
const ORDEM = { revisao: 0, estudo: 1, revisao_geral: 2 };

/** Dá o menor número ainda não usado, para o id de uma tarefa futura nunca repetir o de uma feita. */
class Numerador {
  readonly usados: Set<number>;
  #ultimo = 0;
  constructor(feitos: Set<number>) {
    this.usados = new Set(feitos);
  }
  proximo(): number {
    do this.#ultimo++;
    while (this.usados.has(this.#ultimo));
    this.usados.add(this.#ultimo);
    return this.#ultimo;
  }
}

/**
 * Preenche os dias em ordem. Cada escolha depende só do que já foi feito e do que resta, nunca de como o
 * plano começou. Por isso, quem cumpre o dia recebe amanhã o mesmo plano de ontem, sem o que já fez.
 */
export function montarDias(estado: Estado, valores: Valor[], ids: string[], livres: number[], o: Orcamento): Tarefa[][] {
  const { itens, porMateria } = estado;
  const resto = [...o.resto];
  const restoDaMateria = porMateria.map((lista) => lista.reduce((a, i) => a + (resto[i.indice] as number), 0));
  const totalDaMateria = porMateria.map((lista, m) => lista.reduce((a, i) => a + i.estudados, 0) / PASSO + (restoDaMateria[m] as number));
  const filas = porMateria.map((lista) => {
    const abertos = lista.filter((i) => (resto[i.indice] as number) > 0);
    return [...abertos.filter((i) => i.estudados > 0), ...abertos.filter((i) => i.estudados === 0)];
  });
  const naoTerminam = new Set(o.paraOFim);
  let faltaEstudar = restoDaMateria.reduce((a, b) => a + b, 0);
  let conteudo = o.conteudo;
  const geral = estado.geral.map((g) => ({ passos: g.minutos / PASSO, numeros: new Numerador(g.numeros) }));
  const blocoGeral = Math.min(BLOCO, Math.max(1, Math.floor(o.reservaTotal / valores.length)));

  const terminouEm = itens.map((i) => (i.terminado ? i.ultimoEstudo : null));
  const contato = itens.map((i) => i.ultimoContato);
  const revistas = itens.map((i) => new Set(i.revisoesFeitas));
  const numerosDeEstudo = itens.map((i) => new Numerador(i.numerosDeEstudo));
  const numerosDeReforco = itens.map((i) => new Numerador(i.numerosDeReforco));

  // --- revisões espaçadas ---
  const agenda = new Map<number, Agendada[]>();
  let vencidas: Agendada[] = [];
  let quantas = faltaEstudar > 0 ? o.revisoes : REVISOES.length;
  const vencimento = (a: Agendada) => (terminouEm[a.item.indice] as number) + a.dias;
  /** Revisão atrasada some quando a seguinte vence: volta de férias não traz três revisões do mesmo assunto. */
  const vencer = (nova: Agendada) => {
    const feitas = revistas[nova.item.indice] as Set<number>;
    if (REVISOES.some((d) => d >= nova.dias && feitas.has(d))) return;
    vencidas = vencidas.filter((v) => v.item !== nova.item);
    vencidas.push(nova);
  };
  const agendar = (item: Item, hoje: number, dias: readonly number[]) => {
    const fim = terminouEm[item.indice];
    if (fim === null || fim === undefined) return;
    const passadas = dias.filter((d) => fim + d <= hoje);
    const ultima = passadas.at(-1);
    if (ultima !== undefined) vencer({ item, dias: ultima });
    for (const d of dias.slice(passadas.length)) {
      const lista = agenda.get(fim + d);
      if (lista) lista.push({ item, dias: d });
      else agenda.set(fim + d, [{ item, dias: d }]);
    }
  };
  for (const i of itens) agendar(i, estado.hoje, REVISOES.slice(0, quantas));

  // --- reforço: o assunto há mais tempo sem contato ---
  const lotes: Item[][] = [
    itens
      .filter((i) => i.ultimoContato !== null && i.ultimoContato < estado.hoje)
      .sort((a, b) => (a.ultimoContato as number) - (b.ultimoContato as number) || a.indice - b.indice),
  ];
  const diaDoContatoNoLote = new Map<Item[], number>();
  let tocadosHoje = new Set<Item>(itens.filter((i) => i.ultimoContato === estado.hoje));
  let lote = 0;
  let posicao = 0;
  const proximoReforco = (): Item | null => {
    for (; lote < lotes.length; lote++, posicao = 0) {
      const lista = lotes[lote] as Item[];
      while (posicao < lista.length) {
        const item = lista[posicao++] as Item;
        const dia = diaDoContatoNoLote.get(lista) ?? item.ultimoContato;
        if (terminouEm[item.indice] !== null && contato[item.indice] === dia) return item;
      }
    }
    return null;
  };

  const partes: [Tarefa, Item][] = [];
  const dias = livres.map((livre, deslocamento) => {
    const dia = estado.hoje + deslocamento;
    const ehHoje = deslocamento === 0;
    const tarefas: Tarefa[] = [];
    const nova = (tipo: Tarefa["tipo"], m: number, topico: string | null, id: string, passos: number, extra: Partial<Tarefa> = {}) => {
      const tarefa: Tarefa = { id, tipo, materia: ids[m] as string, topico, minutos: passos * PASSO, parte: null, revisao: null, terminaAssunto: false, ...extra };
      tarefas.push(tarefa);
      return tarefa;
    };
    const tocar = (item: Item) => {
      contato[item.indice] = dia;
      tocadosHoje.add(item);
    };

    for (const a of agenda.get(dia) ?? []) if (REVISOES.indexOf(a.dias) < quantas) vencer(a);
    vencidas.sort((a, b) => vencimento(a) - vencimento(b) || a.item.indice - b.item.indice);

    let sobra = Math.min(livre, conteudo);
    let paraGeral = livre - sobra;
    const feitoHoje = ehHoje ? estado.hojeTotal / PASSO : 0;
    const limite = Math.max(1, Math.floor((sobra + feitoHoje) * PARAMETROS.revisaoNoDia)) - (ehHoje ? estado.hojeRevisao / PASSO : 0);
    let revisado = 0;
    const gastar = (passos: number) => {
      sobra -= passos;
      conteudo -= passos;
    };

    const revisar = () => {
      while (sobra >= REVISAO && vencidas.length) {
        if (faltaEstudar > 0 && (revisado + REVISAO > limite || conteudo - faltaEstudar < REVISAO)) return;
        const { item, dias } = vencidas.shift() as Agendada;
        (revistas[item.indice] as Set<number>).add(dias);
        nova("revisao", item.materia, item.topico, `revisao:${item.chave}:${dias}`, REVISAO, { revisao: dias });
        tocar(item);
        gastar(REVISAO);
        revisado += REVISAO;
      }
    };

    let ultima = ehHoje ? estado.hojeUltimaMateria.estudo : null;
    const estudar = () => {
      while (sobra > 0 && faltaEstudar > 0) {
        // A matéria mais atrasada em relação ao próprio total, sem repetir a que acabou de sair.
        let m = -1;
        const parte = (x: number) => (restoDaMateria[x] as number) / (totalDaMateria[x] as number);
        for (let x = 0; x < filas.length; x++) {
          if (!(filas[x] as Item[]).length || x === ultima) continue;
          if (m < 0 || parte(x) > parte(m) || (parte(x) === parte(m) && (valores[x] as Valor).valor > (valores[m] as Valor).valor)) m = x;
        }
        if (m < 0) m = ultima as number;
        const item = (filas[m] as Item[])[0] as Item;
        const falta = resto[item.indice] as number;
        let passos = Math.min(BLOCO, falta, sobra);
        // Troca 60 + 15 por 45 + 30, no assunto e no fim do dia, quando dá.
        const quebraAssunto = falta - passos === 1 && passos < sobra;
        const quebraDia = sobra - passos === 1 && falta - passos > 1;
        if (passos > 2 && (quebraAssunto || quebraDia)) passos--;
        resto[item.indice] = falta - passos;
        restoDaMateria[m] = (restoDaMateria[m] as number) - passos;
        faltaEstudar -= passos;
        const acabou = falta === passos;
        const termina = acabou && !naoTerminam.has(item);
        const numero = (numerosDeEstudo[item.indice] as Numerador).proximo();
        const tarefa = nova("estudo", m, item.topico, `estudo:${item.chave}:${numero}`, passos, { terminaAssunto: termina, parte: { numero, total: 0 } });
        partes.push([tarefa, item]);
        tocar(item);
        gastar(passos);
        ultima = m;
        if (acabou) (filas[m] as Item[]).shift();
        if (termina) {
          terminouEm[item.indice] = dia;
          agendar(item, dia, REVISOES);
        }
      }
    };

    revisar();
    const haviaConteudo = faltaEstudar > 0;
    estudar();
    if (haviaConteudo && faltaEstudar === 0) {
      // Acabou o conteúdo: o tempo que resta volta para as revisões que tinham cedido.
      quantas = REVISOES.length;
      agenda.clear();
      vencidas = [];
      for (const i of itens) agendar(i, dia, REVISOES);
      vencidas = vencidas.filter((v) => !tocadosHoje.has(v.item));
      vencidas.sort((a, b) => vencimento(a) - vencimento(b) || a.item.indice - b.item.indice);
    }
    if (faltaEstudar === 0) {
      revisar();
      // Com poucos assuntos e muitas horas, todos já apareceram hoje: aí eles se repetem, em blocos maiores.
      let repetidos = 0;
      while (sobra > 0) {
        const novo = proximoReforco();
        const lista = novo ? [] : itens.filter((i) => terminouEm[i.indice] !== null);
        const item = novo ?? lista[repetidos++ % lista.length];
        if (!item) break;
        const passos = Math.min(novo ? REFORCO : BLOCO, sobra);
        const n = (numerosDeReforco[item.indice] as Numerador).proximo();
        nova("revisao", item.materia, item.topico, `revisao:${item.chave}:r${n}`, passos);
        tocar(item);
        gastar(passos);
      }
    }
    conteudo -= sobra;

    // --- revisão geral ---
    let ultimaGeral = ehHoje ? estado.hojeUltimaMateria.geral : null;
    while (paraGeral > 0) {
      const m = materiaDaRevisaoGeral(geral.map((g) => g.passos), valores, ultimaGeral);
      const g = geral[m] as (typeof geral)[number];
      const passos = Math.min(blocoGeral, paraGeral);
      nova("revisao_geral", m, null, `geral:m:${ids[m]}:${g.numeros.proximo()}`, passos);
      g.passos += passos;
      paraGeral -= passos;
      ultimaGeral = m;
    }

    const lista = [...tocadosHoje].sort((a, b) => a.indice - b.indice);
    diaDoContatoNoLote.set(lista, dia);
    lotes.push(lista);
    tocadosHoje = new Set();
    return tarefas.sort((a, b) => ORDEM[a.tipo] - ORDEM[b.tipo]);
  });
  // O total de partes só é conhecido no fim, contando as que a pessoa já fez.
  for (const [tarefa, item] of partes) {
    const { usados } = numerosDeEstudo[item.indice] as Numerador;
    const total = Math.max(usados.size, ...usados);
    if (total > 1 && tarefa.parte) tarefa.parte.total = total;
    else tarefa.parte = null;
  }
  return dias;
}

/** Primeiro as matérias que ainda não tiveram revisão geral. Depois, a que tem mais valor por minuto já dado. */
function materiaDaRevisaoGeral(passos: number[], valores: Valor[], ultima: number | null): number {
  const valor = (m: number) => (valores[m] as Valor).valor;
  let melhor = -1;
  for (let m = 0; m < passos.length; m++) {
    if (m === ultima && passos.length > 1) continue;
    if (melhor < 0) {
      melhor = m;
      continue;
    }
    const [pm, pb] = [passos[m] as number, passos[melhor] as number];
    const ganha = pm === 0 || pb === 0 ? (pm === 0 && pb === 0 ? valor(m) > valor(melhor) : pm === 0) : valor(m) / pm > valor(melhor) / pb;
    if (ganha) melhor = m;
  }
  return melhor;
}
