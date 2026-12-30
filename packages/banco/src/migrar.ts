import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { PgBoss } from "pg-boss";
import { lerAmbiente, urlPostgres } from "./ambiente.ts";
import { executarComando } from "./comando.ts";
import { resumirErro } from "./erros.ts";
import { FILAS, SCHEMA_FILA } from "./fila.ts";
import { concederPermissoesDaFila } from "./permissoes-fila.ts";

async function instalarFila(url: string) {
  const fila = new PgBoss({
    connectionString: url,
    schema: SCHEMA_FILA,
    supervise: false,
    schedule: false,
    registerInstance: false,
  });
  fila.on("error", (erro) => {
    console.error(`Erro ao preparar a fila (${resumirErro(erro)})`);
  });
  try {
    await fila.start();
    for (const { name, ...opcoes } of FILAS) {
      // Criar uma fila que já existe não muda as opções dela.
      await fila.createQueue(name, opcoes);
      if (Object.keys(opcoes).length) await fila.updateQueue(name, opcoes);
    }
  } finally {
    await fila.stop();
  }
}

async function migrar() {
  const { URL_BANCO_DONO: url } = lerAmbiente({ URL_BANCO_DONO: urlPostgres });
  const cliente = new pg.Client({ connectionString: url });
  await cliente.connect();
  try {
    // Trava da sessão: duas execuções ao mesmo tempo rodam em fila. Some ao fechar a conexão.
    await cliente.query("SELECT pg_advisory_lock(hashtext('edital.migrar'))");
    await migrate(drizzle({ client: cliente }), {
      migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)),
    });
    await instalarFila(url);
    await concederPermissoesDaFila(cliente);
  } finally {
    await cliente.end();
  }
  console.log("Migrations aplicadas e fila instalada.");
}

await executarComando("banco:migrar", migrar);
