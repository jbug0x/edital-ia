/** Palavras do edital, copiadas. Nunca em texto nosso. */
export const Trecho = ({ children }: { children: string }) => (
  <blockquote className="trecho">
    <mark>{children}</mark>
  </blockquote>
);

export const Seta = () => (
  <svg className="seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
    <path d="M5 9l7 7 7-7" />
  </svg>
);

/** Data que a pessoa estimou. Aparece em toda tela onde a data aparece. */
export const Selo = () => <span className="selo">estimativa sua</span>;
