"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Aviso } from "@/components/aviso";
import { AvisoDeFalha } from "@/components/falha";
import { Caderno } from "@/components/tela";
import { Titulo } from "@/components/titulo";
import { Button } from "@/components/ui/button";
import type { Andamento, EditaisDaConta } from "@/dados/tipos";
import { anunciar } from "@/lib/anunciar";
import type { Falha } from "@/lib/conta";
import { explicarLeitura, explicarNaoLidas } from "@/lib/erros-de-pdf";
import { useExigir, useFoco, useSalvar } from "@/lib/ganchos";
import { etapaDe, pdfPendente } from "@/lib/leitura";

const PASSO = { numero: 1, nome: "leitura" } as const;

/** `pedido`: o id que veio no endereço. Sem ele, vale a leitura que está andando e, depois, o último PDF. */
export function LeituraDaConta({ conta, pedido }: { conta: EditaisDaConta; pedido: string | undefined }) {
  // Fica o mesmo até a pessoa sair: cancelar tira o edital da lista.
  const [id] = useState(() => pedido ?? pdfPendente(conta.lista)?.id);
  useExigir(id !== undefined, "/enviar");
  return id && <Leitura conta={conta} id={id} />;
}

function Leitura({ conta, id }: { conta: EditaisDaConta; id: string }) {
  const { acompanhar, pdf } = conta;
  // O que a lista já diz aparece na hora. O número de páginas só vem com a resposta.
  const [andamento, setAndamento] = useState<Andamento | null>(() => {
    const naLista = conta.lista.find((e) => e.id === id);
    const etapa = naLista && etapaDe(naLista);
    if (etapa === "falhou") return { etapa, codigo: naLista?.falha ?? "falha_interna" };
    return etapa === "fila" || etapa === "lendo" ? { etapa } : null;
  });
  const [falha, setFalha] = useState<Falha | null>(null);
  const cancelando = useRef(false);
  const etapa = andamento?.etapa;
  const ultima = useRef(etapa);

  useEffect(
    () =>
      acompanhar(id, (resposta) => {
        if (cancelando.current) return;
        if (resposta.ok) setAndamento(resposta.dados);
        setFalha(resposta.ok ? null : resposta.falha);
      }),
    [acompanhar, id],
  );
  // Só quando a etapa muda, e nunca a cada consulta. No fim, o botão que a pessoa via some: o foco vai para o título.
  useEffect(() => {
    const antes = ultima.current;
    ultima.current = etapa;
    if (!antes || !etapa || antes === etapa) return;
    if (etapa === "fila" || etapa === "lendo") anunciar(TITULOS[etapa]);
    else document.getElementById("titulo")?.focus();
  }, [etapa]);

  if (falha?.codigo === "nao_encontrado") {
    return (
      <Pagina titulo="Esta leitura não existe mais">
        <p>Ela foi cancelada, talvez em outra aba ou aparelho, ou passou de 7 dias.</p>
        <Saidas principal={["Enviar um PDF", "/enviar"]} outra={["Ver seus editais", "/edital"]} />
      </Pagina>
    );
  }
  if (!andamento) {
    return (
      <Pagina titulo="Leitura do edital">
        {falha ? <SemResposta falha={falha} /> : <div className="espera-tela"><p role="status">Abrindo</p></div>}
      </Pagina>
    );
  }
  if (andamento.etapa === "pronta") {
    const { naoLidas = [] } = andamento;
    const n = andamento.paginas - naoLidas.length;
    return (
      <Pagina titulo={`Lemos ${n} ${n === 1 ? "página" : "páginas"}`}>
        <p>O texto do edital está guardado na sua conta.</p>
        {naoLidas.length > 0 && <p>{explicarNaoLidas(naoLidas)}</p>}
        <p>A parte que separa as matérias e a data da prova ainda está em construção. Por enquanto, quem digita esses dados é você.</p>
        <Button asChild>
          <Link href={`/cargo?edital=${id}`}>Digitar os dados</Link>
        </Button>
        <p className="pequeno suave">Se você não passar os dados em 7 dias, este edital sai da sua conta.</p>
      </Pagina>
    );
  }
  if (andamento.etapa === "falhou") {
    const { titulo, texto } = explicarLeitura(andamento.codigo, pdf.limites);
    return (
      <Pagina titulo={titulo}>
        <p>{texto}</p>
        <p>Se preferir, digite os dados do edital, sem PDF.</p>
        {pdf.ligado ? (
          <Saidas principal={["Enviar outro PDF", "/enviar"]} outra={["Digitar os dados", `/cargo?edital=${id}`]} />
        ) : (
          <Saidas principal={["Digitar os dados", `/cargo?edital=${id}`]} />
        )}
      </Pagina>
    );
  }
  return (
    <Pagina titulo={TITULOS[andamento.etapa]}>
      <p>{andamento.etapa === "fila" ? "Lemos um edital por vez. O seu começa sozinho, sem precisar enviar de novo. Edital escaneado pode demorar mais." : "Edital escaneado demora mais: pode levar alguns minutos."}</p>
      <p>
        <strong>Pode fechar esta página.</strong> A leitura continua, e o resultado fica na sua conta.
      </p>
      {falha && <SemResposta falha={falha} />}
      <Cancelar conta={conta} id={id} aoTentar={(sim) => void (cancelando.current = sim)} />
    </Pagina>
  );
}

const TITULOS = { fila: "Seu edital está na fila", lendo: "Lendo seu edital" } as const;
const Pagina = ({ titulo, children }: { titulo: string; children: ReactNode }) => (
  <Caderno passo={PASSO} abertura={<Titulo>{titulo}</Titulo>}>
    {children}
  </Caderno>
);
const Saidas = ({ principal: [texto, href], outra }: { principal: [string, string]; outra?: [string, string] }) => (
  <div className="acoes">
    <Button asChild>
      <Link href={href}>{texto}</Link>
    </Button>
    {outra && (
      <Button asChild variante="contorno">
        <Link href={outra[1]}>{outra[0]}</Link>
      </Button>
    )}
  </div>
);

/** A etapa na tela pode estar velha. Só a sessão vencida pede algo da pessoa: o resto se resolve sozinho. */
const SemResposta = ({ falha }: { falha: Falha }) =>
  falha.codigo === "sem_sessao" ? (
    <AvisoDeFalha falha={falha} />
  ) : (
    <Aviso>
      <p role="status">
        {falha.codigo === "sem_internet" ? "Sem internet agora. Quando ela voltar, esta tela se atualiza sozinha." : "Não deu para ver a leitura agora. Vamos tentar de novo sozinhos."}
      </p>
    </Aviso>
  );

/** `aoTentar`: enquanto cancela, a resposta de uma consulta não troca a tela. */
function Cancelar({ conta, id, aoTentar }: { conta: EditaisDaConta; id: string; aoTentar: (sim: boolean) => void }) {
  const router = useRouter();
  const focar = useFoco();
  const { falha, ocupado, salvar } = useSalvar();
  const [perguntando, setPerguntando] = useState(false);

  async function cancelar() {
    aoTentar(true);
    if (await salvar(conta.apagar(id))) {
      anunciar("Leitura cancelada.");
      router.push("/enviar");
    } else aoTentar(false);
  }
  if (!perguntando) {
    return (
      <Button
        id="cancelar"
        variante="contorno"
        onClick={() => {
          setPerguntando(true);
          focar("confirmar-cancelar");
        }}
      >
        Cancelar a leitura
      </Button>
    );
  }
  return (
    <>
      <AvisoDeFalha falha={falha} aoSalvar />
      <Aviso tipo="atencao" id="confirmar-cancelar">
        <p>Cancelar a leitura? O PDF é apagado. O envio continua contando nos {conta.pdf.limites.porDia} por dia.</p>
        <div className="acoes">
          <Button variante="contorno" ocupado={ocupado} onClick={() => void cancelar()}>
            Sim, cancelar
          </Button>
          <button
            type="button"
            className="texto-acao"
            onClick={() => {
              setPerguntando(false);
              focar("cancelar");
            }}
          >
            Não cancelar
          </button>
        </div>
      </Aviso>
    </>
  );
}
