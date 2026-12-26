const emDesenvolvimento = process.env.NODE_ENV === "development";

/**
 * Sem nonce, vale para as páginas públicas: o Next injeta scripts inline, e página montada no build não tem
 * como levar um nonce. Com nonce (proxy.ts), script inline sem ele não roda. No desenvolvimento, o React usa
 * eval e o Next injeta estilos inline.
 */
export const montarCsp = (nonce?: string) =>
  [
    "default-src 'self'",
    `script-src 'self' ${nonce ? `'nonce-${nonce}' 'strict-dynamic'` : "'unsafe-inline'"}${emDesenvolvimento ? " 'unsafe-eval'" : ""}`,
    `style-src 'self'${emDesenvolvimento ? " 'unsafe-inline'" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
