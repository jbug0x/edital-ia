/** O Next chama uma vez, quando o servidor sobe. No build, não chama. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { conferirAmbienteAoSubir } = await import("@/servidor/banco");
    conferirAmbienteAoSubir();
    const { avisarSobreContas } = await import("@/servidor/conta/configuracao");
    avisarSobreContas();
    const { cuidarDosPdfs } = await import("@/servidor/editais/pasta");
    cuidarDosPdfs();
    const { vigiarPedidos } = await import("@/servidor/metodos");
    vigiarPedidos();
  }
}
