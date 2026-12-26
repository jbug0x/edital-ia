"use client";

import { useState } from "react";

import { Aviso } from "@/components/aviso";
import { CampoDeSenha } from "@/components/campo-de-senha";
import { AvisoDeFalha, FormularioDeConta } from "@/components/formulario-de-conta";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import { Seta } from "@/components/sinais";
import { pedir, type Falha } from "@/lib/conta";
import { useFoco } from "@/lib/ganchos";
import type { LimitesDeSenha } from "@/lib/senha";

export const TelaConta = ({ email, limites }: { email: string; limites: LimitesDeSenha }) => (
  <>
    <Titulo>Conta</Titulo>
    <section>
      <h2>Seus dados</h2>
      <dl className="linhas">
        <div>
          <dt>E-mail</dt>
          <dd className="quebra">{email}</dd>
        </div>
      </dl>
    </section>
    <TrocarSenha email={email} limites={limites} />
    <Sair />
  </>
);

function TrocarSenha({ email, limites }: { email: string; limites: LimitesDeSenha }) {
  const [trocas, setTrocas] = useState(0);
  const [aberto, setAberto] = useState(false);
  const focar = useFoco();
  return (
    <section>
      <h2>Senha</h2>
      {trocas > 0 && !aberto && (
        <Aviso id="trocada" className="respiro">
          <p>Senha trocada. Os outros aparelhos saíram da conta.</p>
        </Aviso>
      )}
      <ul className="linhas">
        <li>
          <details open={aberto} onToggle={(e) => setAberto(e.currentTarget.open)}>
            <summary>
              <span>Trocar a senha</span>
              <Seta />
            </summary>
            {/* A key esvazia o formulário depois da troca. */}
            <div className="dentro" key={trocas}>
              <FormularioDeConta
                rota="trocar-senha"
                campos={["senhaAtual", "senhaNova"]}
                limites={limites}
                rotulo="Trocar a senha"
                enviando="Trocando…"
                errada={{ campo: "senhaAtual", texto: "Esta não é a sua senha atual. Confira e tente de novo." }}
                aoConseguir={() => {
                  setTrocas(trocas + 1);
                  setAberto(false);
                  focar("trocada");
                }}
              >
                {(erros) => (
                  <>
                    {/* Diz ao gerenciador de senhas de quem é a senha nova. */}
                    <input type="email" name="conta" autoComplete="username" value={email} readOnly hidden />
                    <CampoDeSenha id="senhaAtual" rotulo="Senha atual" erro={erros.senhaAtual} />
                    <CampoDeSenha id="senhaNova" rotulo="Nova senha" limites={limites} erro={erros.senhaNova} />
                  </>
                )}
              </FormularioDeConta>
            </div>
          </details>
        </li>
      </ul>
    </section>
  );
}

function Sair() {
  const [ocupado, setOcupado] = useState(false);
  const [falha, setFalha] = useState<Falha | null>(null);
  async function sair(rota: "sair" | "sair-de-todos") {
    setOcupado(true);
    setFalha(null);
    const nova = await pedir(rota);
    // Carrega a página inteira, para o que era da conta não ficar na memória.
    if (!nova) return location.replace("/");
    setFalha(nova);
    setOcupado(false);
  }
  return (
    <section className="pilha">
      <h2>Sair</h2>
      {falha && <AvisoDeFalha falha={falha} />}
      <Button variante="contorno" ocupado={ocupado} onClick={() => void sair("sair")}>
        Sair deste aparelho
      </Button>
      <div className="junto">
        <p>Perdeu um aparelho ou entrou em um que não é seu? Saia de todos, inclusive deste.</p>
        <Button variante="contorno" ocupado={ocupado} onClick={() => void sair("sair-de-todos")}>
          Sair de todos os aparelhos
        </Button>
      </div>
    </section>
  );
}
