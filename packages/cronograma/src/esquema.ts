import { z } from "zod";
import { numeroDoDia } from "./datas.ts";
import { LIMITES } from "./parametros.ts";

const id = z.string().min(1).max(200);
const data = z.iso.date().refine((d) => d >= "2000-01-01", "data anterior a 2000");
const minutosLivres = z.int().min(0).max(720).multipleOf(30);

const disponibilidade = z.strictObject({
  dom: minutosLivres,
  seg: minutosLivres,
  ter: minutosLivres,
  qua: minutosLivres,
  qui: minutosLivres,
  sex: minutosLivres,
  sab: minutosLivres,
});

export const esquemaEntrada = z
  .strictObject({
    /** Data civil de hoje para a pessoa. Quem chama resolve o fuso. */
    hoje: data,
    prova: z.strictObject({ data, estimativa: z.boolean() }),
    materias: z
      .array(
        z.strictObject({
          id,
          nome: z.string().min(1).max(2_000),
          /** `null`: o edital não informa. */
          questoes: z.number().min(0).max(LIMITES.questoes).nullable(),
          peso: z.number().min(0).max(LIMITES.peso).nullable(),
          /** `null`: a pessoa pulou, e conta como "nunca". */
          nivel: z.enum(["nunca", "ja_vi", "domino"]).nullable(),
          /** O id do assunto é único no edital inteiro e não muda na retificação: é ele que guarda o progresso. */
          topicos: z.array(z.strictObject({ id })),
        }),
      )
      .min(1)
      .max(LIMITES.materias),
    minutosPorDia: disponibilidade,
    /** Uma linha por vez que a pessoa estudou. Duas linhas da mesma tarefa somam. Com 0 minuto, a linha não conta. */
    progresso: z
      .array(
        z.strictObject({
          tarefa: z.string().min(1).max(300),
          data,
          minutos: z.int().min(0).max(1_440),
          /** Use `registrar`, que decide isto. O assunto só termina se todas as partes anteriores também tiverem progresso. */
          terminouAssunto: z.boolean(),
        }),
      )
      .max(LIMITES.progresso),
  })
  .superRefine((e, ctx) => {
    const erro = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
    const materias = new Set<string>();
    const topicos = new Set<string>();
    let total = 0;
    e.materias.forEach((m, i) => {
      if (materias.has(m.id)) erro(["materias", i, "id"], "id de matéria repetido");
      materias.add(m.id);
      total += Math.max(1, m.topicos.length);
      m.topicos.forEach((t, j) => {
        if (topicos.has(t.id)) erro(["materias", i, "topicos", j, "id"], "id de assunto repetido");
        topicos.add(t.id);
      });
    });
    if (total > LIMITES.topicos) erro(["materias"], `mais de ${LIMITES.topicos} assuntos`);
    if (numeroDoDia(e.prova.data) - numeroDoDia(e.hoje) > LIMITES.diasAteAProva) erro(["prova", "data"], "prova longe demais");
    e.progresso.forEach((p, i) => {
      if (p.data > e.hoje) erro(["progresso", i, "data"], "progresso com data depois de hoje");
    });
  });

export type Entrada = z.infer<typeof esquemaEntrada>;
export type Disponibilidade = Entrada["minutosPorDia"];
export type Progresso = Entrada["progresso"][number];
export type Nivel = "nunca" | "ja_vi" | "domino";

/** Diz onde está o problema, sem repetir o valor recebido: ele pode ser texto do edital ou dado da pessoa. */
export class EntradaInvalida extends Error {
  readonly problemas: { caminho: string; motivo: string }[];
  constructor(problemas: { caminho: string; motivo: string }[]) {
    super(`Entrada do cronograma inválida: ${problemas.slice(0, 5).map((p) => `${p.caminho || "entrada"} (${p.motivo})`).join("; ")}`);
    this.name = "EntradaInvalida";
    this.problemas = problemas;
  }
}

export function lerEntrada(bruta: unknown): Entrada {
  const lida = esquemaEntrada.safeParse(bruta);
  if (lida.success) return lida.data;
  throw new EntradaInvalida(
    lida.error.issues.map((i) => ({ caminho: i.path.join("."), motivo: i.code === "custom" ? i.message : i.code })),
  );
}
