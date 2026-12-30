import localFont from "next/font/local";

/* Licença SIL OFL 1.1 (OFL-anybody.txt e OFL-chivo.txt, ao lado). Servidas por nós: nada vem do Google. */

/** Títulos, lombadas e botões. A largura varia de 50% a 150%, para o título caber na lombada. */
const anybody = localFont({
  src: "./anybody.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--fonte-anybody",
  declarations: [{ prop: "font-stretch", value: "50% 150%" }],
});

/** Todo o resto. */
const chivo = localFont({ src: "./chivo.woff2", weight: "100 900", display: "swap", variable: "--fonte-chivo" });

export const FONTES = `${anybody.variable} ${chivo.variable}`;
