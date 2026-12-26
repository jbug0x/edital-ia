/** Diz ao leitor de tela, pela região única do layout, o que mudou sem trocar de página. */
export function anunciar(texto: string) {
  const regiao = document.getElementById("aviso-vivo");
  if (!regiao) return;
  // Esvazia antes, para o mesmo texto ser lido de novo.
  regiao.textContent = "";
  setTimeout(() => (regiao.textContent = texto), 60);
}
