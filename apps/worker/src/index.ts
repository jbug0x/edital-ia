import { once } from "node:events";
import { criarBanco, executarComando, resumirErro, verificarBanco } from "@edital/banco";
import { limparContas } from "@edital/banco/contas";
import { criarFila, FILA_VERIFICACAO } from "@edital/banco/fila";
import { lerAmbienteDoWorker } from "./ambiente.ts";
import { aguardarLeitor } from "./leitor.ts";
import { limparDeHoraEmHora } from "./limpeza.ts";
import { criarServidorDeSaude, ENDERECO_DE_SAUDE } from "./saude.ts";

const parar = new AbortController();
process.once("SIGTERM", () => parar.abort());
process.once("SIGINT", () => parar.abort());

async function executar() {
  const { URL_BANCO_WORKER, URL_LEITOR, PORTA_SAUDE } = lerAmbienteDoWorker();
  const { db, encerrar } = criarBanco(URL_BANCO_WORKER);
  const fila = criarFila(URL_BANCO_WORKER, "consome");
  fila.on("error", (erro) => {
    console.error(`Erro na fila (${resumirErro(erro)})`);
  });
  const saude = criarServidorDeSaude(() => verificarBanco(db));

  try {
    await verificarBanco(db);
    await aguardarLeitor(URL_LEITOR, parar.signal);
    await fila.start();
    await fila.work(FILA_VERIFICACAO, async (itens) => {
      for (const item of itens) console.log(`${FILA_VERIFICACAO}: item ${item.id} recebido`);
    });
    saude.listen(PORTA_SAUDE, ENDERECO_DE_SAUDE);
    await once(saude, "listening");
    console.log("Worker pronto");
    limparDeHoraEmHora(() => limparContas(db), parar.signal);
    if (!parar.signal.aborted) await once(parar.signal, "abort");
  } catch (erro) {
    // Pedido de parada durante a subida não é falha.
    if (!parar.signal.aborted) throw erro;
  } finally {
    saude.close();
    // Abaixo dos 10 segundos que o Docker espera antes de matar o processo.
    await fila.stop({ timeout: 7_000 });
    await encerrar();
  }
  console.log("Worker encerrado");
}

await executarComando("worker", executar);
