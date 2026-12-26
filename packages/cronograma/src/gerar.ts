import { dataDoNumero, diaDaSemana } from "./datas.ts";
import { lerEntrada, type Disponibilidade, type Entrada } from "./esquema.ts";
import { lerEstado, passosLivres } from "./estado.ts";
import { montarDias } from "./montar.ts";
import { orcar, semanaNecessaria } from "./orcamento.ts";
import { PARAMETROS, PASSO } from "./parametros.ts";
import type { Assunto, Aviso, Dia, Falta, Plano } from "./plano.ts";
import { valorDasMaterias } from "./valor.ts";

function preparar(bruta: unknown) {
  const entrada = lerEntrada(bruta);
  const { valores, avisos } = valorDasMaterias(entrada.materias);
  return { entrada, valores, avisos, estado: lerEstado(entrada, valores) };
}

/**
 * Gera o plano de hoje até a véspera da prova. Função pura: a mesma entrada dá sempre a mesma saída.
 * Para refazer (atraso, horas novas, retificação), chame de novo com o novo `hoje`, os dados e o progresso.
 * Lança `EntradaInvalida` se a entrada não passar no esquema.
 */
export function gerarPlano(bruta: Entrada): Plano {
  const { entrada, valores, avisos: deValor, estado } = preparar(bruta);
  const ids = entrada.materias.map((m) => m.id);
  const livres = passosLivres(estado, entrada.minutosPorDia);
  const o = orcar(estado, valores, livres.reduce((a, b) => a + b, 0));
  const tarefas = montarDias(estado, valores, ids, livres, o);

  const dias: Dia[] = tarefas.map((lista, i) => ({
    data: dataDoNumero(estado.hoje + i),
    minutosLivres: entrada.minutosPorDia[diaDaSemana(estado.hoje + i)],
    tarefas: lista,
  }));

  const deFora = new Set(o.paraOFim);
  const nome = (m: number) => ids[m] as string;
  const assuntos: Assunto[] = estado.itens.map((i) => ({
    materia: nome(i.materia),
    topico: i.topico,
    minutosPrevistos: (o.previsto[i.indice] as number) * PASSO,
    minutosFeitos: i.estudados,
    situacao: i.terminado ? "feito" : deFora.has(i) ? "para_o_fim" : "no_plano",
  }));
  const falta: Falta | null = o.cabe
    ? null
    : {
        minutos: o.minutosQueFaltam,
        semana: semanaNecessaria(estado, entrada.minutosPorDia),
        paraOFim: o.paraOFim.map((i) => ({ materia: nome(i.materia), topico: i.topico })),
      };

  const avisos: Aviso[] = [];
  if (entrada.prova.estimativa) avisos.push({ codigo: "data_estimada" });
  if (estado.prova === estado.hoje) avisos.push({ codigo: "prova_hoje" });
  if (estado.prova < estado.hoje) avisos.push({ codigo: "prova_passou" });
  if (estado.prova > estado.hoje && livres.every((l) => l === 0)) avisos.push({ codigo: "sem_minutos_livres" });
  avisos.push(...deValor);
  const semAssuntos = entrada.materias.filter((m) => m.topicos.length === 0).map((m) => m.id);
  if (semAssuntos.length) avisos.push({ codigo: "materias_sem_assuntos", materias: semAssuntos });
  if (o.resto.some((r) => r > 0) && o.revisoes < PARAMETROS.revisoes.length) avisos.push({ codigo: "revisoes_reduzidas", porAssunto: o.revisoes });
  const semEstudo = estado.porMateria.flatMap((itens, m) => (itens.every((i) => i.estudados === 0 && o.resto[i.indice] === 0 && !i.terminado) ? [nome(m)] : []));
  if (semEstudo.length) avisos.push({ codigo: "materias_sem_estudo", materias: semEstudo });
  if (o.noMaximo) {
    const minutos = dias.flatMap((d) => d.tarefas).reduce((a, t) => a + (t.tipo === "revisao" && t.revisao === null ? t.minutos : 0), 0);
    if (minutos > 0) avisos.push({ codigo: "sobra_tempo", minutos });
  }
  if (estado.ignoradas.length) avisos.push({ codigo: "progresso_ignorado", tarefas: [...new Set(estado.ignoradas)] });

  return { hoje: entrada.hoje, prova: entrada.prova, situacao: o.cabe ? "cabe" : "nao_cabe", falta, dias, assuntos, avisos };
}

/**
 * Menos minutos por semana em que o mínimo de tudo ainda cabe, com um jeito de dividir entre os dias.
 * `null` quando nem 12 horas todo dia resolvem.
 */
export function minutosPorSemanaNecessarios(bruta: Entrada): { minutos: number; minutosPorDia: Disponibilidade } | null {
  const { entrada, estado } = preparar(bruta);
  return semanaNecessaria(estado, entrada.minutosPorDia);
}
