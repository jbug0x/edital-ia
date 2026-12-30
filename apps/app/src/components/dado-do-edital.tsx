"use client";

import { useState, type FormEvent } from "react";

import { Campo, lerCampo } from "@/components/campo";
import { PaginaDoEdital } from "@/components/pagina-do-edital";
import { Seta } from "@/components/sinais";
import { Button } from "@/components/ui/button";
import type { MateriaConferida, PaginaCitada } from "@/dados/tipos";
import { erroNosAssuntos, escreverNumero, lerAssuntos, lerMateria, type ErrosDaMateria } from "@/lib/conferencia";
import { LIMITES } from "@/lib/limites";

export const dizerPeso = (peso: number | null) => (peso === null ? "peso não informado" : `peso ${escreverNumero(peso)}`);
/** Uma frase inteira, com a primeira letra maiúscula. */
export function dizerValor({ questoes, peso }: Pick<MateriaConferida, "questoes" | "peso">): string {
  if (questoes === null && peso === null) return "Questões e peso não informados";
  return questoes === null ? `Questões não informadas, ${dizerPeso(peso)}` : `${dizerQuestoes(questoes)}, ${dizerPeso(peso)}`;
}
export const dizerQuestoes = (questoes: number | null) => (questoes === null ? "questões não informadas" : `${questoes} questões`);
export const dizerAssuntos = (n: number) => `${n} ${n === 1 ? "assunto" : "assuntos"}`;

function resumo(m: MateriaConferida) {
  const dados = m.questoes === null && m.peso === null ? dizerAssuntos(m.assuntos.length) : dizerValor(m);
  return { lida: dados, corrigida: `${dados}. Corrigido por você`, incluida: `${dados}. Incluída por você` }[m.situacao];
}

type Props = {
  /** `null`: matéria nova, ainda em branco. */
  materia: MateriaConferida | null;
  id: string;
  pagina: PaginaCitada | null;
  aberta: boolean;
  /** Quantos assuntos há nas outras matérias: o limite é do edital inteiro. */
  outrosAssuntos: number;
  /** Uma gravação está a caminho. */
  ocupado: boolean;
  aoAbrir: () => void;
  aoSalvar: (dados: Pick<MateriaConferida, "nome" | "questoes" | "peso" | "pesoDispensado" | "assuntos">) => void;
  aoTirar: () => void;
};

/** Uma matéria lida do edital. Abre com a página de origem e os campos já preenchidos. */
export function DadoDoEdital({ materia, id, pagina, aberta, outrosAssuntos, ocupado, aoAbrir, aoSalvar, aoTirar }: Props) {
  return (
    <li>
      <button type="button" id={`abrir-${id}`} className="dado-botao" aria-expanded={aberta} onClick={aoAbrir}>
        <span>
          <strong>{materia?.nome ?? "Nova matéria"}</strong>
          <br />
          <span className="suave pequeno">{materia ? resumo(materia) : "Preencha os dados"}</span>
        </span>
        <Seta />
      </button>
      {aberta && (
        <div className="dado-corpo">
          {pagina ? <PaginaDoEdital pagina={pagina} /> : <p>Matéria incluída por você. Ela não tem página de origem.</p>}
          <Formulario materia={materia} outrosAssuntos={outrosAssuntos} ocupado={ocupado} aoSalvar={aoSalvar} aoTirar={aoTirar} />
        </div>
      )}
    </li>
  );
}

function Formulario({ materia, outrosAssuntos, ocupado, aoSalvar, aoTirar }: Pick<Props, "materia" | "outrosAssuntos" | "ocupado" | "aoSalvar" | "aoTirar">) {
  const [erros, setErros] = useState<ErrosDaMateria>({});
  const assuntos = materia?.assuntos ?? [];

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const f = evento.currentTarget;
    const campo = (nome: string) => lerCampo(f, nome);
    const lida = lerMateria({ nome: campo("nome"), questoes: campo("questoes"), peso: campo("peso") });
    const dosAssuntos = erroNosAssuntos(campo("assuntos"), outrosAssuntos);
    const novos: ErrosDaMateria = { ...lida.erros, ...(dosAssuntos && { assuntos: dosAssuntos }) };
    setErros(novos);
    if (lida.erros || dosAssuntos) {
      const primeiro = (["nome", "questoes", "peso", "assuntos"] as const).find((c) => novos[c]);
      f.querySelector<HTMLElement>(`#${primeiro}`)?.focus();
      return;
    }
    aoSalvar({ ...lida.valor, assuntos: lerAssuntos(campo("assuntos"), assuntos, () => `incluido-${crypto.randomUUID()}`) });
  }

  return (
    <form onSubmit={enviar} noValidate>
      <Campo id="nome" rotulo="Matéria" maxLength={LIMITES.letras} defaultValue={materia?.nome} erro={erros.nome} />
      <div className="campos-lado">
        <Campo id="questoes" rotulo="Questões" curto inputMode="numeric" defaultValue={escreverNumero(materia?.questoes ?? null)} erro={erros.questoes} />
        <Campo id="peso" rotulo="Peso" curto inputMode="decimal" defaultValue={escreverNumero(materia?.peso ?? null)} erro={erros.peso} />
      </div>
      <p className="pequeno suave">Se o edital não disser, deixe em branco.</p>
      {/* Numa matéria nova, os assuntos ainda vão ser digitados. */}
      <details open={!materia || undefined}>
        <summary>
          <span>{materia?.paginaDosAssuntos ? `${dizerAssuntos(assuntos.length)} na página ${materia.paginaDosAssuntos}` : "Assuntos"}</span>
          <Seta />
        </summary>
        <div className="campo" data-erro={erros.assuntos ? "" : undefined}>
          <label htmlFor="assuntos">Assuntos, um por linha</label>
          <textarea
            id="assuntos"
            // Pelo teclado, o navegador só mostra a linha do cursor. Aqui entra o campo inteiro.
            onFocus={(e) => e.currentTarget.scrollIntoView({ block: "nearest" })}
            name="assuntos"
            rows={Math.max(4, assuntos.length + 1)}
            defaultValue={assuntos.map((a) => a.nome).join("\n")}
            aria-invalid={erros.assuntos ? true : undefined}
            aria-describedby={erros.assuntos ? "assuntos-erro" : undefined}
          />
          {erros.assuntos && (
            <p className="erro-campo" id="assuntos-erro">
              {erros.assuntos}
            </p>
          )}
        </div>
      </details>
      <div className="acoes">
        <Button type="submit" ocupado={ocupado}>
          Salvar
        </Button>
        <button type="button" className="texto-acao" onClick={aoTirar}>
          {materia ? "Tirar esta matéria" : "Não adicionar"}
        </button>
      </div>
    </form>
  );
}
