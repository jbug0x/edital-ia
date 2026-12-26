import { emPassos, type Estado, type Item } from "./estado.ts";
import type { Orcamento } from "./orcamento.ts";
import { PARAMETROS, PASSO } from "./parametros.ts";
import type { Tarefa } from "./plano.ts";
import type { Valor } from "./valor.ts";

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
 * `fixas` são as tarefas que hoje já tinha e ainda não foram feitas: entram antes de qualquer escolha.
 */
export function montarDias(estado: Estado, valores: Valor[], ids: string[], livres: number[], o: Orcamento, fixas: Tarefa[] = []): Tarefa[][] {
  const { itens, porMateria } = estado;
  const resto = [...o.resto];
  const restoDaMateria = porMateria.map((lista) => lista.reduce((a, i) => a + (resto[i.indice] as number), 0));
  const totalDaMateria = porMateria.map((lista, m) => lista.reduce((a, i) => a + i.estudados, 0) + (restoDaMateria[m] as number) * PASSO);
  const filas = porMateria.map((lista) => {
    const abertos = lista.filter((i) => (resto[i.indice] as number) > 0);
    return [...abertos.filter((i) => i.estudados > 0), ...abertos.filter((i) => i.estudados === 0)];
  });
  const naoTerminam = new Set(o.paraOFim);
  let faltaEstudar = restoDaMateria.reduce((a, b) => a + b, 0);
  let conteudo = o.conteudo;
  const geral = estado.geral.map((g) => ({ minutos: g.minutos, numeros: new Numerador(g.numeros) }));
  const blocoGeral = Math.min(BLOCO, Math.max(1, Math.floor(o.reservaTotal / valores.length)));
  /** Minutos de cada matéria fora da revisão geral, para o reforço corrigir o que está abaixo dos pontos. */
  const tempo = porMateria.map((lista) => lista.reduce((a, i) => a + i.estudados + i.minutosRevisados + i.minutosDeReforco, 0));

  const terminouEm = itens.map((i) => (i.terminado ? i.ultimoEstudo : null));
  const revistas = itens.map((i) => new Set(i.revisoesFeitas));
  const numerosDeEstudo = itens.map((i) => new Numerador(i.numerosDeEstudo));
  const numerosDeReforco = itens.map((i) => new Numerador(i.numerosDeReforco));

  // --- revisões espaçadas ---
  let pendentes = itens.filter((i) => i.terminado);
  const guardadas = [...o.revisoes];
  /** Com o conteúdo terminado, o tempo que resta volta para as revisões que tinham cedido. */
  const temTempo = (k: number) => faltaEstudar === 0 || (guardadas[k] as number) > 0;
  /** A última revisão vencida substitui as anteriores: volta de férias não traz três revisões do mesmo assunto. */
  const vencida = (item: Item, dia: number): number | null => {
    const passados = dia - (terminouEm[item.indice] as number);
    const feitas = revistas[item.indice] as Set<number>;
    for (let k = REVISOES.length - 1; k >= 0; k--) {
      const prazo = REVISOES[k] as number;
      if (feitas.has(prazo)) return null;
      if (prazo <= passados && temTempo(k)) return prazo;
    }
    return null;
  };
  const vencidasEm = (dia: number, tocados: Set<Item>) =>
    pendentes
      .flatMap((item) => {
        const prazo = tocados.has(item) ? null : vencida(item, dia);
        return prazo === null ? [] : [{ item, prazo, vencimento: (terminouEm[item.indice] as number) + prazo }];
      })
      .sort((a, b) => a.vencimento - b.vencimento || a.item.indice - b.item.indice);

  // --- reforço: em cada matéria, o assunto há mais tempo sem contato ---
  const contato = itens.map((i) => i.ultimoContato);
  const esperando = porMateria.map((lista) =>
    lista
      .filter((i) => i.ultimoContato !== null && i.ultimoContato < estado.hoje)
      .sort((a, b) => (a.ultimoContato as number) - (b.ultimoContato as number) || a.indice - b.indice)
      .map((item) => ({ item, dia: item.ultimoContato })),
  );
  const proximos = porMateria.map(() => 0);
  const proximoDaMateria = (m: number): Item | null => {
    const fila = esperando[m] as { item: Item; dia: number | null }[];
    while ((proximos[m] as number) < fila.length) {
      const { item, dia } = fila[proximos[m] as number] as (typeof fila)[number];
      proximos[m] = (proximos[m] as number) + 1;
      if (terminouEm[item.indice] !== null && contato[item.indice] === dia) return item;
    }
    return null;
  };

  const partes: [Tarefa, Item][] = [];
  const dias = livres.map((livre, deslocamento) => {
    const dia = estado.hoje + deslocamento;
    const ehHoje = deslocamento === 0;
    const tocados = new Set<Item>(ehHoje ? itens.filter((i) => i.ultimoContato === dia) : []);
    let tarefas: Tarefa[] = [];
    const nova = (tipo: Tarefa["tipo"], m: number, topico: string | null, id: string, passos: number, extra: Partial<Tarefa> = {}) => {
      const tarefa: Tarefa = { id, tipo, materia: ids[m] as string, topico, minutos: passos * PASSO, parte: null, revisao: null, terminaAssunto: false, ...extra };
      tarefas.push(tarefa);
      return tarefa;
    };

    let sobra = Math.min(livre, conteudo);
    let paraGeral = livre - sobra;
    const feitoHoje = ehHoje ? estado.hojeTotal / PASSO : 0;
    const limite = Math.max(1, Math.floor((sobra + feitoHoje) * PARAMETROS.revisaoNoDia)) - (ehHoje ? estado.hojeRevisao / PASSO : 0);
    let revisado = 0;
    const gastar = (item: Item, passos: number) => {
      sobra -= passos;
      conteudo -= passos;
      tempo[item.materia] = (tempo[item.materia] as number) + passos * PASSO;
      contato[item.indice] = dia;
      tocados.add(item);
    };

    const estudar = (item: Item, passos: number) => {
      const m = item.materia;
      const falta = resto[item.indice] as number;
      resto[item.indice] = falta - passos;
      restoDaMateria[m] = (restoDaMateria[m] as number) - passos;
      faltaEstudar -= passos;
      const acabou = falta === passos;
      const termina = acabou && !naoTerminam.has(item);
      const numero = (numerosDeEstudo[item.indice] as Numerador).proximo();
      const tarefa = nova("estudo", m, item.topico, `estudo:${item.chave}:${numero}`, passos, { terminaAssunto: termina, parte: { numero, total: 0 } });
      partes.push([tarefa, item]);
      gastar(item, passos);
      if (acabou) filas[m] = (filas[m] as Item[]).filter((i) => i !== item);
      if (termina) {
        terminouEm[item.indice] = dia;
        pendentes.push(item);
      }
    };
    const revisar = (item: Item, prazo: number) => {
      (revistas[item.indice] as Set<number>).add(prazo);
      const k = REVISOES.indexOf(prazo);
      guardadas[k] = (guardadas[k] as number) - 1;
      nova("revisao", item.materia, item.topico, `revisao:${item.chave}:${prazo}`, REVISAO, { revisao: prazo });
      gastar(item, REVISAO);
      revisado += REVISAO;
    };
    const reforcar = (item: Item, passos: number) => {
      const n = (numerosDeReforco[item.indice] as Numerador).proximo();
      nova("revisao", item.materia, item.topico, `revisao:${item.chave}:r${n}`, passos);
      gastar(item, passos);
    };
    const revisarNoGeral = (m: number, passos: number) => {
      const g = geral[m] as (typeof geral)[number];
      nova("revisao_geral", m, null, `geral:m:${ids[m]}:${g.numeros.proximo()}`, passos);
      g.minutos += passos * PASSO;
      paraGeral -= passos;
    };

    if (ehHoje && fixas.length) {
      // O estudo vem antes, para saber se o conteúdo acaba hoje. A ordem original volta no fim.
      for (const t of [...fixas].sort((a, b) => Number(b.tipo === "estudo") - Number(a.tipo === "estudo"))) {
        const m = ids.indexOf(t.materia);
        const passos = t.minutos / PASSO;
        const item = estado.itemPorChave.get(t.topico === null ? `m:${t.materia}` : `t:${t.topico}`);
        if (t.tipo === "revisao_geral") {
          if (passos <= paraGeral) revisarNoGeral(m, passos);
        } else if (!item || passos > sobra) continue;
        else if (t.tipo === "estudo") {
          if (passos <= (resto[item.indice] as number)) estudar(item, passos);
        } else if (terminouEm[item.indice] === null || conteudo - faltaEstudar < passos) continue;
        else if (t.revisao === null) reforcar(item, passos);
        else if (vencida(item, dia) === t.revisao) revisar(item, t.revisao);
      }
      const ordem = new Map(fixas.map((t, i) => [t.id, i]));
      tarefas = tarefas.sort((a, b) => (ordem.get(a.id) ?? Infinity) - (ordem.get(b.id) ?? Infinity));
    }

    const revisarVencidas = () => {
      let vencidas = vencidasEm(dia, tocados);
      while (sobra >= REVISAO && vencidas.length) {
        if (faltaEstudar > 0 && (revisado + REVISAO > limite || conteudo - faltaEstudar < REVISAO)) return;
        const { item, prazo } = vencidas.shift() as (typeof vencidas)[number];
        revisar(item, prazo);
        // Acabou o tempo guardado para este prazo: quem estava na fila por ele pode ter um prazo menor.
        if (!temTempo(REVISOES.indexOf(prazo))) vencidas = vencidasEm(dia, tocados);
      }
    };

    revisarVencidas();
    let ultima = ehHoje ? estado.hojeUltimaMateria.estudo : null;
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
      estudar(item, passos);
      ultima = m;
    }
    if (faltaEstudar === 0) {
      revisarVencidas();
      // O reforço vai para a matéria que está mais abaixo dos pontos dela, sem repetir a que acabou de sair.
      let repetidos = 0;
      let anterior: number | null = null;
      while (sobra > 0) {
        const comAssunto = porMateria.flatMap((lista, m) => (lista.some((i) => terminouEm[i.indice] !== null) ? [m] : []));
        if (!comAssunto.length) break;
        const m = maisAbaixo(comAssunto, tempo, valores, anterior);
        const novo = proximoDaMateria(m);
        // Com poucos assuntos e muitas horas, todos já apareceram hoje: aí eles se repetem, em blocos maiores.
        const lista = novo ? [] : (porMateria[m] as Item[]).filter((i) => terminouEm[i.indice] !== null);
        reforcar(novo ?? (lista[repetidos++ % lista.length] as Item), Math.min(novo ? REFORCO : BLOCO, sobra));
        anterior = m;
      }
    }
    conteudo -= sobra;

    let ultimaGeral = ehHoje ? estado.hojeUltimaMateria.geral : null;
    while (paraGeral > 0) {
      const m = maisAbaixo(geral.map((_, i) => i), geral.map((g) => g.minutos), valores, ultimaGeral);
      revisarNoGeral(m, Math.min(blocoGeral, paraGeral));
      ultimaGeral = m;
    }

    pendentes = pendentes.filter((i) => !(revistas[i.indice] as Set<number>).has(REVISOES.at(-1) as number));
    for (const item of [...tocados].sort((a, b) => a.indice - b.indice)) (esperando[item.materia] as unknown[]).push({ item, dia });
    return tarefas.sort((a, b) => ORDEM[a.tipo] - ORDEM[b.tipo]);
  });
  // O total de partes só é conhecido no fim, contando as que a pessoa já fez.
  for (const [tarefa, item] of partes) {
    const total = (numerosDeEstudo[item.indice] as Numerador).usados.size;
    if (total > 1 && tarefa.parte) tarefa.parte.total = total;
    else tarefa.parte = null;
  }
  return dias;
}

/** Primeiro as matérias que ainda não tiveram tempo. Depois, a que tem mais valor por minuto já dado. */
function maisAbaixo(materias: number[], minutos: number[], valores: Valor[], ultima: number | null): number {
  const valor = (m: number) => (valores[m] as Valor).valor;
  let melhor = -1;
  for (const m of materias) {
    if (m === ultima && materias.length > 1) continue;
    if (melhor < 0) {
      melhor = m;
      continue;
    }
    const [pm, pb] = [minutos[m] as number, minutos[melhor] as number];
    const ganha = pm === 0 || pb === 0 ? (pm === 0 && pb === 0 ? valor(m) > valor(melhor) : pm === 0) : valor(m) / pm > valor(melhor) / pb;
    if (ganha) melhor = m;
  }
  return melhor;
}
