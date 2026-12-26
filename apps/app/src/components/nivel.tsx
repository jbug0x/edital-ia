import type { Nivel } from "@/dados/tipos";

export const NOME_DO_NIVEL: Record<Nivel, string> = { nunca: "Nunca estudei", ja_vi: "Já vi", domino: "Sei bem" };
export const NIVEIS = Object.keys(NOME_DO_NIVEL) as Nivel[];

/** Três bolhas por matéria. Nenhuma vem marcada, para não presumir. O nome do campo é o id da matéria. */
export function CampoNivel({ materia, nome, inicial }: { materia: string; nome: string; inicial: Nivel | undefined }) {
  return (
    <fieldset>
      <legend>{nome}</legend>
      <div className="niveis">
        {NIVEIS.map((nivel) => (
          <label key={nivel}>
            <input type="radio" className="bolha-campo" name={materia} value={nivel} defaultChecked={inicial === nivel} />
            <span>{NOME_DO_NIVEL[nivel]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
