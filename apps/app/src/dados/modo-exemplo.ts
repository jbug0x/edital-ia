import "server-only";

/**
 * Liga as telas com dados fictícios. Só vale no `next dev`: no build, o Next troca NODE_ENV por "production",
 * então nenhuma variável liga isto em produção.
 */
export const exemploLigado = () => process.env.NODE_ENV === "development" && process.env["DADOS_DE_EXEMPLO"] === "1";
