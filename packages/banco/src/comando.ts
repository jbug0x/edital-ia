/** Roda um comando de terminal. Mostra só a mensagem da causa, sem consulta nem parâmetros. */
export async function executarComando(nome: string, comando: () => Promise<void>): Promise<void> {
  try {
    await comando();
  } catch (erro) {
    console.error(`${nome} falhou: ${mensagem(erro)}`);
    process.exitCode = 1;
  }
}

function mensagem(erro: unknown): string {
  if (!(erro instanceof Error)) return "erro desconhecido";
  if (erro.cause instanceof Error) return mensagem(erro.cause);
  // Falha de conexão com mais de um endereço vem com a mensagem vazia.
  return erro.message || ("code" in erro ? String(erro.code) : erro.name);
}
