import type { Andamento, EditalNaLista } from "@/dados/tipos";

import { chamar, lerFalha, SEM_INTERNET, type Falha, type Resposta } from "./conta";

/* O PDF de quem está na conta: enviar, acompanhar a leitura e dizer em que pé ela está. */

export type EtapaNaLista = "fila" | "lendo" | "lida" | "falhou";

/** `null`: a pessoa já passou os dados, e ele é um edital como os outros. */
export function etapaDe({ versao, situacao }: Pick<EditalNaLista, "versao" | "situacao">): EtapaNaLista | null {
  if (versao > 0) return null;
  return ({ recebido: "fila", processando: "lendo", pronto: "lida", falhou: "falhou" } as const)[situacao];
}
export const estaLendo = (e: EditalNaLista) => ["fila", "lendo"].includes(etapaDe(e) ?? "");
/** O que está sendo lido e, sem ele, o PDF mais novo que ainda não tem os dados. A lista vem do mais novo para o mais antigo. */
export const pdfPendente = (lista: readonly EditalNaLista[]) => lista.find(estaLendo) ?? lista.find((e) => etapaDe(e) !== null);

/** O edital que veio no endereço da tela. Ele entra no caminho dos pedidos, então só passa um id de verdade. */
export const idDoEndereco = (valor: string | string[] | undefined): string | undefined =>
  typeof valor === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(valor) ? valor : undefined;

/** "PDF enviado em 30/12 às 14h20", na hora do aparelho. O nome do arquivo não vai para a conta. */
export function nomeDoPdf({ criadoEm }: Pick<EditalNaLista, "criadoEm">, fuso?: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: fuso }).formatToParts(new Date(criadoEm));
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `PDF enviado em ${parte("day")}/${parte("month")} às ${parte("hour")}h${parte("minute")}`;
}

/** Sem nenhum byte por este tempo, em ms, a conexão morreu, mesmo que o navegador não diga. O servidor desiste antes. */
const PARADO = 45_000;
const interrompido: Falha = { ...SEM_INTERNET, codigo: "interrompido" };

type Envio = { sinal: AbortSignal; /** `inteiro`: saiu tudo daqui. */ aoAndar: (enviados: number, inteiro: boolean) => void };

/** Manda o arquivo cru. É XMLHttpRequest porque o fetch não diz quanto já foi. Nunca lança erro. */
export function enviarPdf(arquivo: Blob, { sinal, aoAndar }: Envio): Promise<Resposta<{ id: string }>> {
  return new Promise((responder) => {
    const pedido = new XMLHttpRequest();
    let relogio: ReturnType<typeof setTimeout> | undefined;
    const parar = () => pedido.abort();
    const andou = () => {
      clearTimeout(relogio);
      relogio = setTimeout(parar, PARADO);
    };
    const acabar = (resposta: Resposta<{ id: string }>) => {
      clearTimeout(relogio);
      sinal.removeEventListener("abort", parar);
      responder(resposta);
    };
    pedido.upload.onprogress = (e) => {
      andou();
      aoAndar(e.loaded, false);
    };
    pedido.upload.onload = () => {
      andou();
      aoAndar(arquivo.size, true);
    };
    pedido.onabort = () => acabar({ ok: false, falha: interrompido });
    pedido.onerror = () => acabar({ ok: false, falha: SEM_INTERNET });
    pedido.onload = () => {
      if (pedido.status !== 202) return acabar({ ok: false, falha: lerFalha(pedido.responseText, pedido.getResponseHeader("Retry-After")) });
      acabar({ ok: true, dados: JSON.parse(pedido.responseText) as { id: string } });
    };
    pedido.open("POST", "/api/editais/pdf");
    pedido.setRequestHeader("Content-Type", "application/pdf");
    if (sinal.aborted) return acabar({ ok: false, falha: interrompido });
    sinal.addEventListener("abort", parar);
    andou();
    pedido.send(arquivo);
  });
}

/** De quanto em quanto tempo a tela pergunta, em ms. */
export const INTERVALO = 3_000;
/** Perguntar de novo não muda a resposta. */
const semVolta = (r: Resposta<Andamento>) => (r.ok ? ["pronta", "falhou"].includes(r.dados.etapa) : r.falha.codigo === "nao_encontrado");

/**
 * Pergunta em que pé está a leitura, até ela acabar. Com a aba escondida não pergunta, e ao voltar pergunta na hora.
 * Sem internet, continua tentando. Sem sessão, só tenta quando a pessoa volta para a aba.
 */
export function acompanharLeitura(id: string, aoReceber: (resposta: Resposta<Andamento>) => void): () => void {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  let [parou, perguntando, naoAntesDe] = [false, false, 0];
  const marcar = (ms: number) => {
    clearTimeout(relogio);
    if (!parou && !document.hidden) relogio = setTimeout(() => void perguntar(), ms);
  };
  async function perguntar() {
    if (perguntando) return;
    perguntando = true;
    const resposta = await chamar<Andamento>(`/api/editais/${id}/leitura`, { desistirEm: 20_000 });
    perguntando = false;
    if (parou) return;
    if (semVolta(resposta)) parar();
    else if (resposta.ok || resposta.falha.codigo !== "sem_sessao") {
      const espera = Math.max(INTERVALO, resposta.ok ? 0 : resposta.falha.esperarS * 1000);
      naoAntesDe = espera > INTERVALO ? Date.now() + espera : 0;
      marcar(espera);
    }
    aoReceber(resposta);
  }
  const aoTrocarDeAba = () => (document.hidden ? clearTimeout(relogio) : marcar(Math.max(0, naoAntesDe - Date.now())));
  function parar() {
    parou = true;
    clearTimeout(relogio);
    document.removeEventListener("visibilitychange", aoTrocarDeAba);
  }
  document.addEventListener("visibilitychange", aoTrocarDeAba);
  marcar(0);
  return parar;
}
