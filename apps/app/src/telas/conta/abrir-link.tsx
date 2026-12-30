"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

import { CampoDeSenha } from "@/components/campo-de-senha";
import { FormularioDeConta } from "@/components/formulario-de-conta";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import { avisarAbas } from "@/lib/aviso-entre-abas";
import type { Falha } from "@/lib/conta";
import { useOutraTela, useTokenDoLink } from "@/lib/ganchos";
import type { LimitesDeSenha } from "@/lib/senha";

const linkRecusado = ({ codigo, campos }: Falha) => codigo === "link_invalido" || "token" in campos;

type ComToken = { token: string; aoRecusar: (falha: Falha) => boolean };

/** Espera o token, mostra o formulário e troca pela explicação quando o link não vale. */
function AbrirLink({ titulo, vencido, children }: { titulo: string; vencido: ReactNode; children: (link: ComToken) => ReactNode }) {
  const lido = useTokenDoLink();
  const [recusado, setRecusado] = useState<number>();
  if (!lido) {
    return (
      <>
        <Titulo>{titulo}</Titulo>
        <p className="espera-tela" role="status">
          Abrindo o link
        </p>
        <noscript>Para continuar, ligue o JavaScript do navegador e abra o link de novo.</noscript>
      </>
    );
  }
  if (!lido.token || recusado === lido.vez) return <LinkVencido>{vencido}</LinkVencido>;
  const aoRecusar = (falha: Falha) => {
    if (!linkRecusado(falha)) return false;
    setRecusado(lido.vez);
    return true;
  };
  return <div key={lido.vez} className="corpo">{children({ token: lido.token, aoRecusar })}</div>;
}

const NAO_VALE = "Este link não vale mais";
function LinkVencido({ children }: { children: ReactNode }) {
  useOutraTela(NAO_VALE);
  return (
    <>
      <Titulo>{NAO_VALE}</Titulo>
      {children}
    </>
  );
}

const CONFIRMAR = "Confirme seu e-mail";
export const TelaConfirmar = () => (
  <AbrirLink
    titulo={CONFIRMAR}
    vencido={
      <>
        <p>Ele venceu, já foi usado ou veio incompleto. Se você já confirmou o e-mail, é só entrar. Se não, crie a conta de novo.</p>
        <div className="acoes">
          <Button asChild>
            <Link href="/entrar">Entrar</Link>
          </Button>
          <Link className="texto-acao" href="/cadastrar">
            Criar conta
          </Link>
        </div>
      </>
    }
  >
    {({ token, aoRecusar }) => (
      <>
        <div className="junto">
          <Titulo>{CONFIRMAR}</Titulo>
          <p>Digite a senha que você escolheu no cadastro. Assim, ninguém abre uma conta no seu lugar.</p>
        </div>
        <FormularioDeConta
          rota="confirmar"
          campos={["senha"]}
          token={token}
          rotulo="Confirmar e entrar"
          enviando="Confirmando…"
          errada={{ campo: "senha", texto: "Esta não é a senha do cadastro. Confira e tente de novo." }}
          aoFalhar={aoRecusar}
          aoConseguir={() => (avisarAbas("entrou"), location.replace("/hoje"))}
        >
          {(erros) => <CampoDeSenha id="senha" rotulo="Senha do cadastro" erro={erros.senha} />}
        </FormularioDeConta>
        <Link className="texto-acao" href="/esqueci-a-senha">
          Não lembro da senha
        </Link>
      </>
    )}
  </AbrirLink>
);

const REDEFINIR = "Crie uma nova senha";
export function TelaRedefinir({ limites }: { limites: LimitesDeSenha }) {
  const [trocada, setTrocada] = useState(false);
  if (trocada) return <SenhaTrocada />;
  return (
    <AbrirLink
      titulo={REDEFINIR}
      vencido={
        <>
          <p>Ele venceu, já foi usado ou veio incompleto. O link vale por pouco tempo e só funciona uma vez.</p>
          <Button asChild>
            <Link href="/esqueci-a-senha">Pedir outro link</Link>
          </Button>
        </>
      }
    >
      {({ token, aoRecusar }) => (
        <>
          <div className="junto">
            <Titulo>{REDEFINIR}</Titulo>
            <p>Ao trocar, todos os aparelhos saem da conta. Depois, entre com a senha nova.</p>
          </div>
          <FormularioDeConta
            rota="redefinir-senha"
            campos={["senha"]}
            limites={limites}
            token={token}
            rotulo="Trocar a senha"
            enviando="Trocando…"
            aoFalhar={aoRecusar}
            aoConseguir={() => (avisarAbas("saiu"), setTrocada(true))}
          >
            {(erros) => <CampoDeSenha id="senha" rotulo="Nova senha" limites={limites} erro={erros.senha} />}
          </FormularioDeConta>
        </>
      )}
    </AbrirLink>
  );
}

const TROCADA = "Senha trocada";
function SenhaTrocada() {
  useOutraTela(TROCADA);
  return (
    <>
      <Titulo>{TROCADA}</Titulo>
      <p>Agora é só entrar com a senha nova.</p>
      <Button asChild>
        <Link href="/entrar">Entrar</Link>
      </Button>
    </>
  );
}
