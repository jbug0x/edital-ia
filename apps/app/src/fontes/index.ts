import localFont from "next/font/local";

/** Gabarito, licença SIL OFL 1.1 (OFL.txt, ao lado). Servida por nós: nada vem do Google. */
export const gabarito = localFont({
  src: "./gabarito.woff2",
  weight: "400 900",
  display: "swap",
  variable: "--fonte-gabarito",
});
