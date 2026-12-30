"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Aviso } from "@/components/aviso";
import { Campo, lerCampo } from "@/components/campo";
import { ComDados } from "@/components/com-dados";
import { AvisoDeFalha } from "@/components/falha";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Dados, EditaisDaConta, Resultado } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import { useExigir, useFoco, useSalvar } from "@/lib/ganchos";
import { etapaDe, estaLendo, pdfPendente } from "@/lib/leitura";
import { CorrigirCargo, DigitarEdital } from "@/telas/digitar-edital";

const PASSO = { numero: 1, nome: "cargo" } as const;
const TITULO = "Para qual cargo você vai estudar?";
const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** `edital`: o que veio no endereço. É o id de um edital da conta, ou "novo". */
export const TelaCargo = ({ edital }: { edital: string | undefined }) => (
  <ComDados titulo={TITULO} caderno>
    {(dados) => (dados.conta ? <CargoDaConta key={edital} dados={dados} conta={dados.conta} pedido={edital} /> : <Cargo dados={dados} />)}
  </ComDados>
);

/** Sem a lista que sai do PDF, a pessoa escreve o cargo. O que veio de um PDF continua sendo o mesmo edital. */
function CargoDaConta({ dados: { edital, respostas }, conta, pedido }: { dados: Dados; conta: EditaisDaConta; pedido: string | undefined }) {
  /** Outra aba ou aparelho passou os dados antes. */
  const [chegouTarde, setChegouTarde] = useState(false);
  const alvo = pedido === "novo" ? undefined : pedido ? conta.lista.find((e) => e.id === pedido) : conta.aberto ? undefined : pdfPendente(conta.lista);
  const corrigir = conta.aberto !== null && (pedido === undefined || pedido === conta.aberto);
  const lendo = alvo !== undefined && estaLendo(alvo);
  useExigir(!lendo && (pedido === "novo" || corrigir || alvo !== undefined), lendo ? `/lendo?edital=${alvo.id}` : "/enviar");

  if (corrigir) return <CorrigirCargo conta={conta} cargo={respostas.cargo} orgao={edital.orgao} />;
  if (pedido === "novo") return <DigitarEdital conta={conta} gravar={conta.criar} />;
  if (!alvo || lendo) return null;
  if (chegouTarde || etapaDe(alvo) === null) return <JaTemDados abrir={() => conta.abrir(alvo.id)} />;
  return (
    <DigitarEdital
      conta={conta}
      gravar={async (cargo, orgao) => {
        const resultado = await conta.preencher(alvo.id, cargo, orgao);
        if (resultado.falha?.codigo === "versao_antiga") setChegouTarde(true);
        return resultado;
      }}
    />
  );
}

function JaTemDados({ abrir }: { abrir: () => Promise<Resultado> }) {
  const router = useRouter();
  const { falha, ocupado, salvar } = useSalvar();
  return (
    <Caderno passo={PASSO} abertura={<Titulo>Este edital já tem dados</Titulo>}>
      <Aviso>
        <p role="status">Você começou a digitar nele em outra aba ou aparelho. Nada foi trocado.</p>
      </Aviso>
      <AvisoDeFalha falha={falha} />
      <Button ocupado={ocupado} onClick={async () => (await salvar(abrir())) && router.push("/conferir")}>
        Abrir este edital
      </Button>
    </Caderno>
  );
}

function Cargo({ dados }: { dados: Dados }) {
  const { edital, respostas, responder } = dados;
  const router = useRouter();
  const focar = useFoco();
  const { falha, salvar } = useSalvar();
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string>();
  const [foraDaLista, setForaDaLista] = useState(false);

  const combina = (nome: string) => semAcento(nome).includes(semAcento(busca.trim()));
  const achados = edital.cargos.filter((c) => combina(c.nome)).length;

  function buscar(texto: string) {
    setBusca(texto);
    const n = edital.cargos.filter((c) => semAcento(c.nome).includes(semAcento(texto.trim()))).length;
    anunciar(`${n} ${n === 1 ? "cargo" : "cargos"}`);
  }
  function trocarModo(fora: boolean) {
    setForaDaLista(fora);
    setErro(undefined);
    focar("titulo");
  }
  async function usar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const cargo = lerCampo(evento.currentTarget, "cargo").trim();
    if (!cargo) {
      setErro(foraDaLista ? "Escreva o nome do cargo." : "Escolha um cargo para continuar.");
      focar(foraDaLista ? "cargo" : "busca");
      return;
    }
    if (await salvar(responder({ cargo }))) router.push("/lendo");
  }

  if (foraDaLista) {
    return (
      <Caderno
        passo={PASSO}
        abertura={
          <>
            <Titulo>Seu cargo não está na lista?</Titulo>
            <p>Escreva o nome como está no edital, e procuramos de novo.</p>
          </>
        }
      >
        <AvisoDeFalha falha={falha} aoSalvar />
        <form onSubmit={usar} noValidate className="pilha-de-blocos">
          <Campo id="cargo" rotulo="Nome do cargo" erro={erro} />
          <Button type="submit">Procurar</Button>
        </form>
        <p>
          <button type="button" className="texto-acao" onClick={() => trocarModo(false)}>
            Voltar à lista
          </button>
        </p>
      </Caderno>
    );
  }
  return (
    <Caderno
      passo={PASSO}
      abertura={
        <>
          <Titulo>{TITULO}</Titulo>
          <p>
            {edital.orgao}. Achamos {edital.cargos.length} cargos.
          </p>
        </>
      }
    >
      <form onSubmit={usar} noValidate className="pilha-de-blocos">
        <div className="campo">
          <label htmlFor="busca">Buscar cargo</label>
          <input id="busca" type="search" autoComplete="off" value={busca} onChange={(e) => buscar(e.target.value)} aria-describedby={erro ? "cargo-erro" : undefined} />
        </div>
        {erro && (
          <p className="erro-campo" id="cargo-erro" role="alert">
            {erro}
          </p>
        )}
        <fieldset>
          <legend className="sr-only">Cargos</legend>
          <div className="escolhas">
            {edital.cargos.map((c) => (
              // Escondido, e não removido, para a escolha não se perder ao buscar.
              <div key={c.nome} hidden={!combina(c.nome)}>
                <label className="escolha">
                  <input type="radio" name="cargo" value={c.nome} defaultChecked={respostas.cargo === c.nome} />
                  <span>
                    <strong>{c.nome}</strong>
                    <br />
                    <span className="suave pequeno">
                      {c.escolaridade}, {c.vagas} vagas
                    </span>
                  </span>
                </label>
              </div>
            ))}
          </div>
          {achados === 0 && <p>Nenhum cargo com esse nome.</p>}
        </fieldset>
        <p>
          <button type="button" className="texto-acao" onClick={() => trocarModo(true)}>
            Não achei meu cargo
          </button>
        </p>
        <AvisoDeFalha falha={falha} aoSalvar />
        <div className="fixo">
          <Button type="submit" largo>
            Usar este cargo
          </Button>
        </div>
      </form>
    </Caderno>
  );
}
