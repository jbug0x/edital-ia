import { lerAmbiente } from "./ambiente.ts";
import { exigirContainer, limparContainer } from "./isolamento.ts";
import { criarServidor } from "./servidor.ts";

/** Sem a certeza de estar limpo, o leitor não abre outro PDF: sai, e o Docker recria tudo. */
async function limparOuSair() {
  try {
    await limparContainer();
  } catch (erro) {
    console.error(`leitor falhou: ${erro instanceof Error ? erro.message : "erro desconhecido"}`);
    process.exit(1);
  }
}

try {
  const { PORTA, LIMITE_MB, LIMITE_PAGINAS, LIMITE_PAGINAS_OCR, TEMPO_LIMITE_S, TEMPO_OCR_S, TEMPO_PAGINA_OCR_S, LEITOR_ISOLADO } = lerAmbiente();
  const isolado = LEITOR_ISOLADO === "1";
  if (isolado) exigirContainer();
  const servidor = criarServidor({
    limiteMb: LIMITE_MB,
    limitePaginas: LIMITE_PAGINAS,
    limitePaginasOcr: LIMITE_PAGINAS_OCR,
    tempoLimiteMs: TEMPO_LIMITE_S * 1_000,
    tempoOcrMs: TEMPO_OCR_S * 1_000,
    tempoPaginaOcrMs: TEMPO_PAGINA_OCR_S * 1_000,
    ...(isolado && { limpar: limparOuSair }),
  });
  servidor.on("error", (erro) => {
    console.error(`leitor falhou: ${erro.message}`);
    process.exitCode = 1;
  });
  servidor.listen(PORTA, () => {
    console.log(`Leitor ouvindo na porta ${PORTA}`);
  });

  const encerrar = () => {
    // Espera as respostas em andamento, mas só até o prazo que o Docker tolera.
    servidor.close();
    setTimeout(() => servidor.closeAllConnections(), 5_000).unref();
  };
  process.once("SIGTERM", encerrar);
  process.once("SIGINT", encerrar);
} catch (erro) {
  console.error(`leitor falhou: ${erro instanceof Error ? erro.message : "erro desconhecido"}`);
  process.exitCode = 1;
}
