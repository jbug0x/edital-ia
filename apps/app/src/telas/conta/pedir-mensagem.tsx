"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { Campo } from "@/components/campo";
import { CampoDeSenha } from "@/components/campo-de-senha";
import { FormularioDeConta } from "@/components/formulario-de-conta";
import { Titulo } from "@/components/titulo";
import { useFoco } from "@/lib/ganchos";
import type { LimitesDeSenha } from "@/lib/senha";

import { VejaSeuEmail } from "./veja-seu-email";

type Etapa = { email: string; enviado: boolean };

/** Guarda o e-mail digitado, para a pessoa poder voltar e corrigir. */
function useEtapa() {
  const [etapa, setEtapa] = useState<Etapa>({ email: "", enviado: false });
  const focar = useFoco();
  return {
    ...etapa,
    enviar: (email: string) => setEtapa({ email: email.trim(), enviado: true }),
    voltar: () => {
      setEtapa({ ...etapa, enviado: false });
      focar("email");
    },
  };
}

const Email = ({ erro, valor }: { erro: string | undefined; valor: string }) => (
  <Campo id="email" rotulo="E-mail" type="email" autoComplete="email" defaultValue={valor} erro={erro} />
);

export function TelaCadastrar({ limites, aviso }: { limites: LimitesDeSenha; aviso: ReactNode }) {
  const { email, enviado, enviar, voltar } = useEtapa();
  if (enviado) return <VejaSeuEmail email={email} aviso={aviso} aoVoltar={voltar} />;
  return (
    <>
      <div className="junto">
        <Titulo>Crie sua conta</Titulo>
        <p>Com a conta, você sai e volta sem perder nada.</p>
      </div>
      <FormularioDeConta rota="cadastrar" campos={["email", "senha"]} limites={limites} rotulo="Criar conta" enviando="Criando…" aoConseguir={enviar}>
        {(erros) => (
          <>
            <Email erro={erros.email} valor={email} />
            <CampoDeSenha id="senha" rotulo="Senha" limites={limites} erro={erros.senha} />
          </>
        )}
      </FormularioDeConta>
      <p>
        Já tem conta?{" "}
        <Link className="texto-acao" href="/entrar">
          Entrar
        </Link>
      </p>
    </>
  );
}

export function TelaEsqueci({ aviso }: { aviso: ReactNode }) {
  const { email, enviado, enviar, voltar } = useEtapa();
  if (enviado) return <VejaSeuEmail email={email} aviso={aviso} aoVoltar={voltar} />;
  return (
    <>
      <div className="junto">
        <Titulo>Esqueci a senha</Titulo>
        <p>Informe o e-mail da sua conta. O link para criar uma nova senha vai para ele.</p>
      </div>
      <FormularioDeConta rota="esqueci-a-senha" campos={["email"]} rotulo="Pedir nova senha" enviando="Pedindo…" aoConseguir={enviar}>
        {(erros) => <Email erro={erros.email} valor={email} />}
      </FormularioDeConta>
      <p>
        Lembrou?{" "}
        <Link className="texto-acao" href="/entrar">
          Entrar
        </Link>
      </p>
    </>
  );
}
