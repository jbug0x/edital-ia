import type { ComponentProps } from "react";

/**
 * Entre a parte pública e a de conta, a página precisa carregar inteira: a CSP com nonce vale para o documento,
 * e o <Link> do Next trocaria a tela mantendo a CSP da página anterior.
 */
export const LinkComRecarga = ({ href, ...props }: ComponentProps<"a"> & { href: string }) => <a href={href} {...props} />;
