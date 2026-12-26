"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import { lerCampo } from "@/components/campo";
import { LinkComRecarga } from "@/components/link-com-recarga";
import { Button } from "@/components/ui/button";
import { dizerCampo, dizerFalha, pedir, type Falha, type NomeDoCampo, type Rota } from "@/lib/conta";
import { useFoco } from "@/lib/ganchos";
import { tamanhoErrado, type LimitesDeSenha } from "@/lib/senha";

type Erros = Partial<Record<NomeDoCampo, string>>;
type Props = {
  rota: Rota;
  /** Na ordem da tela, para o foco ir ao primeiro com erro. */
  campos: readonly NomeDoCampo[];
  /** Quando há senha nova. A atual não é medida. */
  limites?: LimitesDeSenha;
  token?: string;
  rotulo: string;
  enviando: string;
  /** Quando a senha que já existe não confere, o erro fica no campo. Entrar não usa: não diz qual dos dois errou. */
  errada?: { campo: NomeDoCampo; texto: string };
  /** Falha com tela própria. Devolva true para não mostrar o aviso comum. */
  aoFalhar?: (falha: Falha) => boolean;
  /** A tela muda depois disto, então o botão continua ocupado. */
  aoConseguir: (email: string) => void;
  children: (erros: Erros) => ReactNode;
};

/** Confere, envia e mostra o que falhou. O que a pessoa digitou fica no campo. */
export function FormularioDeConta({ rota, campos, limites, token, rotulo, enviando, errada, aoFalhar, aoConseguir, children }: Props) {
  const [ocupado, setOcupado] = useState(false);
  const [erros, setErros] = useState<Erros>({});
  const [falha, setFalha] = useState<Falha | null>(null);
  const focar = useFoco();

  function mostrar(novos: Erros) {
    setErros(novos);
    const primeiro = campos.find((c) => novos[c]);
    if (primeiro) focar(primeiro);
    return Boolean(primeiro);
  }
  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado) return;
    const valores = Object.fromEntries(campos.map((c) => [c, lerCampo(evento.currentTarget, c)])) as Record<NomeDoCampo, string>;
    const novos: Erros = {};
    for (const campo of campos) {
      const nova = limites && campo !== "email" && campo !== "senhaAtual";
      const erro = !valores[campo].trim() ? "vazio" : nova ? tamanhoErrado(valores[campo], limites) : null;
      if (erro) novos[campo] = dizerCampo(erro, campo, nova ? limites : undefined);
    }
    setFalha(null);
    if (mostrar(novos)) return;
    setOcupado(true);
    const nova = await pedir(rota, { ...valores, ...(token && { token }) });
    if (!nova) return aoConseguir(valores.email);
    setOcupado(false);
    if (errada && ["credenciais_invalidas", "senha_atual_incorreta"].includes(nova.codigo)) {
      mostrar({ [errada.campo]: errada.texto });
      return;
    }
    const doServidor: Erros = {};
    for (const campo of campos) {
      const erro = nova.campos[campo];
      if (erro) doServidor[campo] = dizerCampo(erro, campo, campo === "senhaAtual" ? undefined : limites);
    }
    if (mostrar(doServidor) || aoFalhar?.(nova)) return;
    setFalha(nova);
  }

  return (
    // method="post": se alguém enviar antes de a página ficar pronta, a senha não vai parar no endereço.
    <form method="post" noValidate className="pilha" onSubmit={(e) => void enviar(e)}>
      {children(erros)}
      {falha && <AvisoDeFalha falha={falha} />}
      <Button type="submit" largo ocupado={ocupado}>
        {ocupado ? enviando : rotulo}
      </Button>
    </form>
  );
}

export function AvisoDeFalha({ falha }: { falha: Falha }) {
  const { titulo, texto } = dizerFalha(falha);
  return (
    <Aviso tipo="erro" titulo={titulo}>
      <p>{texto}</p>
      {falha.codigo === "sem_sessao" && (
        <LinkComRecarga className="texto-acao" href="/entrar?volta=/conta">
          Entrar de novo
        </LinkComRecarga>
      )}
    </Aviso>
  );
}
