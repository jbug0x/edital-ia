import "server-only";
import { criarBanco, lerAmbiente, resumirErro, urlPostgres, type Banco } from "@edital/banco";
import { criarFila } from "@edital/banco/fila";

// Em desenvolvimento o Next recarrega este módulo. O global evita abrir um pool a cada recarga.
const global = globalThis as typeof globalThis & { bancoDoApp?: Banco; filaDoApp?: ReturnType<typeof abrirFila> };

const validarAmbiente = () => lerAmbiente({ URL_BANCO_APP: urlPostgres });

/** Para o `register` de instrumentation.ts: encerra o servidor se a configuração for inválida. */
export function conferirAmbienteAoSubir() {
  try {
    validarAmbiente();
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : "Falha ao validar o ambiente");
    // Só lançar não basta: o Next continuaria no ar sem responder.
    process.exit(1);
  }
}

/** Abre o pool no primeiro uso, para o build não precisar das variáveis do banco. */
export function obterBanco(): Banco {
  global.bancoDoApp ??= criarBanco(validarAmbiente().URL_BANCO_APP).db;
  return global.bancoDoApp;
}

async function abrirFila() {
  const fila = criarFila(validarAmbiente().URL_BANCO_APP, "publica");
  fila.on("error", (erro) => {
    console.error(`Erro na fila (${resumirErro(erro)})`);
  });
  await fila.start();
  return fila;
}

/** Como obterBanco. Se a fila não abrir, o próximo uso tenta de novo. */
export function obterFila(): ReturnType<typeof abrirFila> {
  global.filaDoApp ??= abrirFila().catch((erro: unknown) => {
    delete global.filaDoApp;
    throw erro;
  });
  return global.filaDoApp;
}
