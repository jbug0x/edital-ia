import { lerAmbiente } from "./ambiente.ts";
import { criarServidor } from "./servidor.ts";

try {
  const { PORTA } = lerAmbiente();
  const servidor = criarServidor();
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
