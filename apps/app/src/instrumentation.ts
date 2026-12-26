/** O Next chama uma vez, quando o servidor sobe. No build, não chama. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { conferirAmbienteAoSubir } = await import("@/servidor/banco");
    conferirAmbienteAoSubir();
    const { recusarTrace } = await import("@/servidor/metodos");
    recusarTrace();
  }
}
