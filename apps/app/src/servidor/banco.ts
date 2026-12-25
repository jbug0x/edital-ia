import "server-only";
import { criarBanco, lerAmbiente, urlPostgres, type Banco } from "@edital/banco";

// Em desenvolvimento o Next recarrega este módulo. O global evita abrir um pool a cada recarga.
const global = globalThis as typeof globalThis & { bancoDoApp?: Banco };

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
