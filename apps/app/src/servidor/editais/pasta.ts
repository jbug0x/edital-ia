import "server-only";
import { accessSync, constants, mkdirSync } from "node:fs";
import { resumirErro } from "@edital/banco";
import { limparPelaIdade } from "@edital/banco/pdfs";
import type { PdfDaConta } from "../../dados/tipos";
import { LIMITES } from "./limites";

const HORA = 3_600_000;

/** A pasta dividida com o worker, ou undefined. Vale mesmo com o envio desligado, para apagar o que ficou. */
export const pastaDosPdfs = (): string | undefined => process.env.PASTA_DOS_PDFS || undefined;

/** Onde guardar um PDF novo, ou undefined se o envio está desligado. Só "1" liga: sem a IA, a produção fica sem ele (D36). */
export const pastaDeEnvio = (): string | undefined => (process.env.ENVIO_DE_PDF === "1" ? pastaDosPdfs() : undefined);

/** O que as telas sabem do envio. */
export function envioParaAsTelas(): PdfDaConta {
  const { megabytes, paginas, escaneadas, porDia } = LIMITES.pdf;
  return { ligado: pastaDeEnvio() !== undefined, limites: { megabytes, paginas, escaneadas, porDia } };
}

/** Para instrumentation.ts. Com a pasta errada, o resto do site funciona e o envio responde erro. */
export function cuidarDosPdfs(): void {
  const pasta = pastaDosPdfs();
  if (process.env.ENVIO_DE_PDF === "1" && !pasta) console.warn("Envio de PDF desligado: falta PASTA_DOS_PDFS");
  if (!pasta) return;
  try {
    mkdirSync(/* turbopackIgnore: true */ pasta, { recursive: true, mode: 0o700 });
    accessSync(/* turbopackIgnore: true */ pasta, constants.W_OK);
  } catch (erro) {
    console.error(`Sem acesso à pasta dos PDFs (${resumirErro(erro)})`);
  }
  // O worker também limpa. Aqui o prazo de 24 horas vale mesmo com ele parado.
  const limpar = () => {
    limparPelaIdade(pasta).catch((erro: unknown) => {
      console.error(`Limpeza de PDFs falhou (${resumirErro(erro)})`);
    });
  };
  limpar();
  setInterval(limpar, HORA).unref();
}
