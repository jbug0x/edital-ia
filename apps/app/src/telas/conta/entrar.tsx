"use client";

import Link from "next/link";

import { Campo } from "@/components/campo";
import { CampoDeSenha } from "@/components/campo-de-senha";
import { FormularioDeConta } from "@/components/formulario-de-conta";
import { avisarAbas } from "@/lib/aviso-entre-abas";
import { Titulo } from "@/components/titulo";

export const TelaEntrar = ({ destino }: { destino: string }) => (
  <>
    <Titulo>Entrar</Titulo>
    {/* Carrega a página inteira, para nada de antes da entrada ficar na memória. */}
    <FormularioDeConta rota="entrar" campos={["email", "senha"]} rotulo="Entrar" enviando="Entrando…" aoConseguir={() => (avisarAbas("entrou"), location.replace(destino))}>
      {(erros) => (
        <>
          <Campo id="email" rotulo="E-mail" type="email" autoComplete="email" erro={erros.email} />
          <CampoDeSenha id="senha" rotulo="Senha" erro={erros.senha} />
        </>
      )}
    </FormularioDeConta>
    <div className="acoes">
      <Link className="texto-acao" href="/esqueci-a-senha">
        Esqueci a senha
      </Link>
      <Link className="texto-acao" href="/cadastrar">
        Criar conta
      </Link>
    </div>
  </>
);
