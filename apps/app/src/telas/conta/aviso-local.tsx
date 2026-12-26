import { Aviso } from "@/components/aviso";
import { examinarConfiguracao } from "@/servidor/conta/configuracao";

/** Só no `next dev`: no build, NODE_ENV é "production", e o texto não vai para o pacote. */
export const avisoLocal = () =>
  process.env.NODE_ENV === "development" && examinarConfiguracao().configuracao?.emailEmArquivo ? (
    <Aviso tipo="atencao">
      <p>Você está no desenvolvimento, e nenhum e-mail sai daqui. A mensagem está na pasta apps/app/emails-locais.</p>
    </Aviso>
  ) : null;
