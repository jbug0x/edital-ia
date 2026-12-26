import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<"input">, "id"> & { id: string; rotulo: string; erro?: string | undefined; curto?: boolean };

/** Rótulo em cima, erro ligado ao campo e valor mantido. O nome do campo é o próprio id. */
export function Campo({ id, rotulo, erro, curto, ...props }: Props) {
  return (
    <div className="campo" data-erro={erro ? "" : undefined}>
      <label htmlFor={id}>{rotulo}</label>
      <input
        id={id}
        name={id}
        autoComplete="off"
        className={curto ? "curto" : undefined}
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        {...props}
      />
      {erro && (
        <p className="erro-campo" id={`${id}-erro`}>
          {erro}
        </p>
      )}
    </div>
  );
}

/** Lê um formulário como texto. */
export const lerCampo = (formulario: HTMLFormElement, nome: string) => {
  const valor = new FormData(formulario).get(nome);
  return typeof valor === "string" ? valor : "";
};
