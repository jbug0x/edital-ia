import { dataDoNumero, diaDaSemana } from "./datas.ts";
import { lerEntrada, type Entrada } from "./esquema.ts";
import { chaveDe, lerEstado, numeroDe, passosLivres } from "./estado.ts";
import { montarDias } from "./montar.ts";
import { orcar, semanaNecessaria } from "./orcamento.ts";
import { PARAMETROS, PASSO } from "./parametros.ts";
import type { Assunto, Aviso, Dia, Falta, Plano, Semana, Tarefa } from "./plano.ts";
import { valorDasMaterias, type Valor } from "./valor.ts";

/**
 * O que falta do dia de quem já fez algo hoje. O dia é decidido só com o que foi feito até ontem, e marcar apenas
 * tira a tarefa da lista: nenhuma conta é refeita com o dia pela metade, e por isso nada troca sob o dedo.
 */
function restoDeHoje(entrada: Entrada, valores: Valor[], ids: string[]): Tarefa[] | null {
  const feitas = new Map<string, number>();
  for (const p of entrada.progresso) if (p.data === entrada.hoje && p.minutos > 0) feitas.set(p.tarefa, (feitas.get(p.tarefa) ?? 0) + p.minutos);
  if (!feitas.size) return null;
  const estado = lerEstado({ ...entrada, progresso: entrada.progresso.filter((p) => p.data < entrada.hoje) }, valores);
  const livres = passosLivres(estado, entrada.minutosPorDia);
  const [manha = []] = montarDias(estado, valores, ids, livres.slice(0, 1), orcar(estado, valores, livres));

  // O tempo de tarefa que não era de hoje (adiantada, ou de antes de mudar as horas) sai do dia. As de hoje contam
  // pelo previsto: fazer uma em mais ou menos tempo não mexe nas outras.
  let sobra = entrada.minutosPorDia[diaDaSemana(estado.hoje)];
  const naoFeitos = new Map<string, number>();
  const minutosDeHoje = new Map(feitas);
  for (const t of manha) {
    const minutos = feitas.get(t.id);
    if (minutos === undefined) continue;
    minutosDeHoje.set(t.id, t.minutos);
    if (t.tipo === "estudo") naoFeitos.set(chaveDe(t), (naoFeitos.get(chaveDe(t)) ?? 0) + Math.max(0, t.minutos - minutos));
  }
  for (const minutos of minutosDeHoje.values()) sobra -= minutos;
  return manha.flatMap((t) => {
    if (feitas.has(t.id) || t.minutos > sobra) return [];
    sobra -= t.minutos;
    // Se faltou tempo numa parte de hoje, a última já não termina o assunto: o que faltou vira outra parte, amanhã.
    const termina = t.terminaAssunto && (naoFeitos.get(chaveDe(t)) ?? 0) < PASSO;
    return [{ ...t, terminaAssunto: termina, parte: t.tipo === "estudo" ? { numero: numeroDe(t), total: 0 } : null }];
  });
}

/**
 * Lê a entrada. Se a pessoa já fez algo hoje, `deHoje` é o que falta do dia, e `estado` o conta como feito: os
 * próximos dias, as contas e os avisos saem iguais, qualquer que seja a ordem em que ela marca.
 */
function preparar(bruta: unknown) {
  const entrada = lerEntrada(bruta);
  const { valores, avisos } = valorDasMaterias(entrada.materias);
  const ids = entrada.materias.map((m) => m.id);
  const deHoje = restoDeHoje(entrada, valores, ids);
  const previstas = (deHoje ?? []).map((t) => ({ tarefa: t.id, data: entrada.hoje, minutos: t.minutos, terminouAssunto: t.terminaAssunto }));
  const estado = lerEstado({ ...entrada, progresso: [...entrada.progresso, ...previstas] }, valores);
  if (deHoje) estado.hojeTotal = Math.max(estado.hojeTotal, entrada.minutosPorDia[diaDaSemana(estado.hoje)]);
  return { entrada, valores, avisos, ids, estado, deHoje };
}

/**
 * Gera o plano de hoje até a véspera da prova. Função pura: a mesma entrada dá sempre a mesma saída.
 * Para refazer (atraso, horas novas, retificação), chame de novo com o novo `hoje`, os dados e o progresso.
 * Lança `EntradaInvalida` se a entrada não passar no esquema.
 */
export function gerarPlano(bruta: Entrada): Plano {
  const { entrada, valores, avisos: deValor, ids, estado, deHoje } = preparar(bruta);
  const livres = passosLivres(estado, entrada.minutosPorDia);
  const o = orcar(estado, valores, livres);
  // Estudo de hoje que ainda falta: o último de um assunto que acaba hoje é o que o termina.
  const aEstudar = new Map<string, { minutos: number; ultima: Tarefa }>();
  for (const t of deHoje ?? []) if (t.tipo === "estudo") aEstudar.set(chaveDe(t), { minutos: (aEstudar.get(chaveDe(t))?.minutos ?? 0) + t.minutos, ultima: t });
  for (const [chave, { ultima }] of aEstudar) ultima.terminaAssunto = estado.itemPorChave.get(chave)?.terminado === true;
  const tarefas = montarDias(estado, valores, ids, livres, o, deHoje);

  const dias: Dia[] = tarefas.map((lista, i) => ({
    data: dataDoNumero(estado.hoje + i),
    minutosLivres: entrada.minutosPorDia[diaDaSemana(estado.hoje + i)],
    tarefas: lista,
  }));

  const encerrado = dias.length === 0;
  const deFora = new Set(o.paraOFim);
  const nome = (m: number) => ids[m] as string;
  const assuntos: Assunto[] = estado.itens.map((i) => ({
    materia: nome(i.materia),
    topico: i.topico,
    minutosPrevistos: (o.previsto[i.indice] as number) * PASSO,
    minutosFeitos: i.estudados - (aEstudar.get(i.chave)?.minutos ?? 0),
    situacao: i.terminado && !aEstudar.has(i.chave) ? "feito" : encerrado || deFora.has(i) ? "para_o_fim" : "no_plano",
  }));
  const falta: Falta | null = o.cabe || encerrado
    ? null
    : {
        minutos: o.minutosQueFaltam,
        semana: semanaNecessaria(estado, valores, entrada.minutosPorDia),
        semanaComRevisoes: semanaNecessaria(estado, valores, entrada.minutosPorDia, true),
        paraOFim: o.paraOFim.map((i) => ({ materia: nome(i.materia), topico: i.topico })),
      };

  const avisos: Aviso[] = [];
  if (entrada.prova.estimativa) avisos.push({ codigo: "data_estimada" });
  if (estado.prova === estado.hoje) avisos.push({ codigo: "prova_hoje" });
  if (estado.prova < estado.hoje) avisos.push({ codigo: "prova_passou" });
  if (!encerrado && dias.every((d) => d.minutosLivres === 0)) avisos.push({ codigo: "sem_minutos_livres" });
  avisos.push(...deValor);
  const semAssuntos = entrada.materias.filter((m) => m.topicos.length === 0).map((m) => m.id);
  if (semAssuntos.length) avisos.push({ codigo: "materias_sem_assuntos", materias: semAssuntos });
  if ((aEstudar.size > 0 || o.resto.some((r) => r > 0)) && o.revisoesPorAssunto < PARAMETROS.revisoes.length) avisos.push({ codigo: "revisoes_reduzidas", porAssunto: o.revisoesPorAssunto });
  const semEstudo = estado.porMateria.flatMap((itens, m) => (itens.every((i) => i.estudados === 0 && o.resto[i.indice] === 0 && !i.terminado) ? [nome(m)] : []));
  if (semEstudo.length && !encerrado) avisos.push({ codigo: "materias_sem_estudo", materias: semEstudo });
  if (o.noMaximo) {
    const minutos = dias.flatMap((d) => d.tarefas).reduce((a, t) => a + (t.tipo === "revisao" && t.revisao === null ? t.minutos : 0), 0);
    if (minutos > 0) avisos.push({ codigo: "sobra_tempo", minutos });
  }
  if (estado.ignoradas.length) avisos.push({ codigo: "progresso_ignorado", tarefas: [...new Set(estado.ignoradas)] });

  return { hoje: entrada.hoje, prova: entrada.prova, situacao: encerrado ? "encerrado" : o.cabe ? "cabe" : "nao_cabe", falta, dias, assuntos, avisos };
}

/**
 * Menos minutos por semana em que o mínimo de tudo ainda cabe, com um jeito de dividir entre os dias.
 * Com `comRevisoes`, cabem também as revisões de 1 e 7 dias de cada assunto. `null` quando nem 12 horas todo dia
 * resolvem.
 */
export function minutosPorSemanaNecessarios(bruta: Entrada, { comRevisoes = false } = {}): Semana | null {
  const { entrada, valores, estado } = preparar(bruta);
  return semanaNecessaria(estado, valores, entrada.minutosPorDia, comRevisoes);
}
