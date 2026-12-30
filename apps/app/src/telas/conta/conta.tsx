"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import { CampoDeSenha } from "@/components/campo-de-senha";
import { AvisoDeFalha } from "@/components/falha";
import { FormularioDeConta } from "@/components/formulario-de-conta";
import { LinkComRecarga } from "@/components/link-com-recarga";
import { Caderno, Palco } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import { Seta } from "@/components/sinais";
import { avisarAbas, ouvirAbas } from "@/lib/aviso-entre-abas";
import { chamar, paraEntrar, pedir, type Falha } from "@/lib/conta";
import { useFoco, useOutraTela } from "@/lib/ganchos";
import type { LimitesDeSenha } from "@/lib/senha";

export function TelaConta({ email, limites }: { email: string; limites: LimitesDeSenha }) {
  const [excluida, setExcluida] = useState(false);
  /** Um formulário por vez: os dois têm o campo da senha atual. */
  const [aberto, setAberto] = useState<"senha" | "excluir" | null>(null);
  const dobra = (nome: "senha" | "excluir") => ({
    aberto: aberto === nome,
    aoMudar: (abrir: boolean) => setAberto((atual) => (abrir ? nome : atual === nome ? null : atual)),
  });
  const router = useRouter();
  useEffect(() => {
    if (excluida) return;
    // Quem entrou pode ser outra pessoa: a página diz de quem é, e o que está digitado só some se a conta mudou.
    return ouvirAbas({ saiu: () => location.replace(paraEntrar("/conta")), entrou: () => router.refresh() });
  }, [excluida, router]);
  if (excluida) return <ContaExcluida />;
  return (
    <Caderno aba="/conta" cor="lilas" dupla abertura={<Titulo>Conta</Titulo>}>
      <div className="colunas iguais">
        <div className="corpo">
          <section>
            <h2>Seus dados</h2>
            <dl className="linhas">
              <div>
                <dt>E-mail</dt>
                <dd className="quebra">{email}</dd>
              </div>
            </dl>
            <BaixarDados />
          </section>
          <TrocarSenha {...dobra("senha")} email={email} limites={limites} />
        </div>
        <div className="corpo">
          <Sair />
          <ExcluirConta {...dobra("excluir")} email={email} aoExcluir={() => (avisarAbas("saiu"), setExcluida(true))} />
        </div>
      </div>
    </Caderno>
  );
}

/** Tudo que a pessoa pôs na conta, em um arquivo (LGPD). */
function BaixarDados() {
  const [ocupado, setOcupado] = useState(false);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [baixou, setBaixou] = useState(false);
  async function baixar() {
    setOcupado(true);
    setBaixou(false);
    const resposta = await chamar<unknown>("/api/conta/exportar");
    setOcupado(false);
    setFalha(resposta.ok ? null : resposta.falha);
    if (!resposta.ok) return;
    const endereco = URL.createObjectURL(new Blob([JSON.stringify(resposta.dados, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = endereco;
    link.download = "meus-dados.json";
    link.click();
    // Alguns navegadores só começam a baixar depois do clique.
    setTimeout(() => URL.revokeObjectURL(endereco), 60_000);
    setBaixou(true);
  }
  return (
    <div className="pilha-de-blocos">
      <p>Baixe um arquivo com o que está na sua conta: e-mail, editais, respostas e o que você marcou como feito.</p>
      <AvisoDeFalha falha={falha} />
      <Button variante="contorno" ocupado={ocupado} onClick={() => void baixar()}>
        Baixar meus dados
      </Button>
      <p role="status" className="suave pequeno">
        {baixou && "Pronto. O arquivo se chama meus-dados.json."}
      </p>
    </div>
  );
}

type PropsDaDobra = { aberto: boolean; aoMudar: (aberto: boolean) => void };
/** Um formulário que só abre quando a pessoa pede. */
function Dobra({ titulo, aberto, aoMudar, children }: PropsDaDobra & { titulo: string; children: ReactNode }) {
  const dobra = useRef<HTMLDetailsElement>(null);
  // O navegador abre a dobra sozinho: quem tocou antes de o React chegar também vê o formulário.
  const conferir = useEffectEvent(() => {
    if (dobra.current?.open) aoMudar(true);
  });
  useEffect(() => conferir(), []);
  return (
    <ul className="linhas">
      <li>
        <details ref={dobra} suppressHydrationWarning open={aberto} onToggle={(e) => aoMudar(e.currentTarget.open)}>
          <summary>
            <span>{titulo}</span>
            <Seta />
          </summary>
          {aberto && children}
        </details>
      </li>
    </ul>
  );
}

const ERRADA = { campo: "senhaAtual", texto: "Esta não é a sua senha atual. Confira e tente de novo." } as const;

function ExcluirConta({ email, aoExcluir, ...dobra }: PropsDaDobra & { email: string; aoExcluir: () => void }) {
  return (
    <section>
      <h2>Excluir a conta</h2>
      <Dobra titulo="Quero excluir minha conta" {...dobra}>
        <div className="dentro">
          <Aviso tipo="atencao">
            <p>A conta, os editais, os planos e o que você marcou como feito são apagados na hora, sem volta. Se quiser guardar algo, baixe seus dados antes.</p>
          </Aviso>
          <FormularioDeConta rota="excluir" campos={["senhaAtual"]} rotulo="Excluir minha conta para sempre" enviando="Excluindo…" errada={ERRADA} aoConseguir={aoExcluir}>
            {(erros) => (
              <>
                <input type="email" name="conta" autoComplete="username" value={email} readOnly hidden />
                <CampoDeSenha id="senhaAtual" rotulo="Digite sua senha para confirmar" erro={erros.senhaAtual} />
              </>
            )}
          </FormularioDeConta>
        </div>
      </Dobra>
    </section>
  );
}

const EXCLUIDA = "Conta excluída";
function ContaExcluida() {
  useOutraTela(EXCLUIDA);
  return (
    <Palco>
      <Titulo>{EXCLUIDA}</Titulo>
      <p className="frase">Seu e-mail, seus editais e seu progresso foram apagados.</p>
      {/* Carrega a página inteira, para nada da conta ficar na memória. */}
      <p>
        <LinkComRecarga className="texto-acao" href="/">
          Ir para o início
        </LinkComRecarga>
      </p>
    </Palco>
  );
}

function TrocarSenha({ email, limites, aberto, aoMudar }: PropsDaDobra & { email: string; limites: LimitesDeSenha }) {
  const [trocas, setTrocas] = useState(0);
  const focar = useFoco();
  return (
    <section>
      <h2>Senha</h2>
      {trocas > 0 && !aberto && (
        <Aviso id="trocada">
          <p>Senha trocada. Os outros aparelhos saíram da conta.</p>
        </Aviso>
      )}
      <Dobra titulo="Trocar a senha" aberto={aberto} aoMudar={aoMudar}>
        <div className="dentro">
          <FormularioDeConta
            rota="trocar-senha"
            campos={["senhaAtual", "senhaNova"]}
            limites={limites}
            rotulo="Trocar a senha"
            enviando="Trocando…"
            errada={ERRADA}
            aoConseguir={() => {
              setTrocas(trocas + 1);
              aoMudar(false);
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
      </Dobra>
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
    if (!nova) {
      avisarAbas("saiu");
      return location.replace("/");
    }
    setFalha(nova);
    setOcupado(false);
  }
  return (
    <section>
      <h2>Sair</h2>
      <AvisoDeFalha falha={falha} />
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
