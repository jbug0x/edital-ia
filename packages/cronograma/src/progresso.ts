import type { Progresso } from "./esquema.ts";
import { PASSO } from "./parametros.ts";
import type { Tarefa } from "./plano.ts";

/**
 * A linha de progresso de uma tarefa feita, com os minutos que a pessoa estudou. Se faltou menos de 15 minutos
 * na última parte, o assunto termina: senão, quem para sempre um pouco antes nunca terminaria nada.
 */
export function registrar(tarefa: Tarefa, data: string, minutos = tarefa.minutos): Progresso {
  return { tarefa: tarefa.id, data, minutos, terminouAssunto: tarefa.terminaAssunto && minutos > 0 && tarefa.minutos - minutos < PASSO };
}
