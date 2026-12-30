import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { criarBanco, executarComando, resumirErro, verificarBanco } from "@edital/banco";
import { limparContas } from "@edital/banco/contas";
import { adiantarQuemEsperou, criarFila, FILA_LEITURA, FILA_LEITURA_FALHOU, FILA_VERIFICACAO, pedirOcr } from "@edital/banco/fila";
import { limparLeituras, limparPelaIdade } from "@edital/banco/pdfs";
import { lerAmbienteDoWorker } from "./ambiente.ts";
import { aguardarLeitor } from "./leitor.ts";
import { desistirDoPdf, lerPdf } from "./leitura.ts";
import { limparDeHoraEmHora } from "./limpeza.ts";
import { criarServidorDeSaude, ENDERECO_DE_SAUDE } from "./saude.ts";

const parar = new AbortController();
process.once("SIGTERM", () => parar.abort());
process.once("SIGINT", () => parar.abort());

async function executar() {
  const { URL_BANCO_WORKER, URL_LEITOR, PORTA_SAUDE, PASTA_DOS_PDFS: pasta } = lerAmbienteDoWorker();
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
    if (pasta) {
      await mkdir(pasta, { recursive: true, mode: 0o700 });
      let adiantado: string | undefined;
      // Um item por vez: o leitor também só atende um.
      await fila.work(FILA_LEITURA, async ([item]) => {
        if (!item) return;
        const inicio = performance.now();
        const sinal = AbortSignal.any([parar.signal, item.signal]);
        try {
          const fim = await lerPdf({ db, pasta, urlLeitor: URL_LEITOR, sinal, pedirOcr: (i) => pedirOcr(fila, db, i) }, item.data);
          console.log(`${FILA_LEITURA}: item ${item.id}, ${fim}, em ${Math.round(performance.now() - inicio)} ms`);
        } finally {
          // Depois de um atrasado vem um da ordem normal, para eles não tomarem a fila.
          adiantado = item.id === adiantado ? undefined : await adiantarQuemEsperou(db).catch(() => undefined);
        }
      });
      await fila.work(FILA_LEITURA_FALHOU, async ([item]) => {
        if (!item) return;
        await desistirDoPdf({ db, pasta }, item.data);
        console.log(`${FILA_LEITURA_FALHOU}: item ${item.id} encerrado`);
      });
    } else console.log("Leitura de PDF desligada: falta PASTA_DOS_PDFS");
    saude.listen(PORTA_SAUDE, ENDERECO_DE_SAUDE);
    await once(saude, "listening");
    console.log("Worker pronto");
    limparDeHoraEmHora("contas", () => limparContas(db), parar.signal);
    limparDeHoraEmHora(
      "leituras",
      async () => {
        // Primeiro a que não depende do banco.
        if (pasta) await limparPelaIdade(pasta);
        await limparLeituras(db, pasta);
      },
      parar.signal,
    );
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
