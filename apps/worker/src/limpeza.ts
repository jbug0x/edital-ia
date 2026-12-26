import { resumirErro } from "@edital/banco";

const HORA = 3_600_000;

/** Roda agora e a cada hora, até o sinal. Uma falha é registrada e a próxima hora tenta de novo. */
export function limparDeHoraEmHora(limpar: () => Promise<void>, sinal: AbortSignal): void {
  const rodar = () => {
    limpar().catch((erro: unknown) => {
      console.error(`Limpeza de contas falhou (${resumirErro(erro)})`);
    });
  };
  if (sinal.aborted) return;
  rodar();
  const relogio = setInterval(rodar, HORA);
  sinal.addEventListener("abort", () => clearInterval(relogio), { once: true });
}
