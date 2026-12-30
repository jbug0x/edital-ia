/*
 * Quando a pessoa sai ou entra em uma aba, as outras deste navegador ficam sabendo. Sem BroadcastChannel, elas só
 * descobrem no próximo pedido.
 */
type Aviso = "saiu" | "entrou";

let canal: BroadcastChannel | null | undefined;
/** Um só por aba: quem avisa não recebe o próprio aviso. */
const obterCanal = () => (canal ??= typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("conta"));

export const avisarAbas = (aviso: Aviso) => obterCanal()?.postMessage(aviso);

/** Devolve como parar de ouvir. */
export function ouvirAbas(aoAvisar: Record<Aviso, () => void>): () => void {
  const canal = obterCanal();
  const ouvir = ({ data }: MessageEvent<unknown>) => {
    if (data === "saiu" || data === "entrou") aoAvisar[data]();
  };
  canal?.addEventListener("message", ouvir);
  return () => canal?.removeEventListener("message", ouvir);
}
