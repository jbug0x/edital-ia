import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ErroDoLeitor, type RespostaExtrair, type RespostaPaginas, STATUS_POR_ERRO } from "./contrato.ts";
import { extrairPaginas, gerarImagens, inspecionar, type Trabalho } from "./pdf.ts";
import { receberPdf } from "./recebimento.ts";

export type Limites = {
  limiteMb: number;
  limitePaginas: number;
  limitePaginasOcr: number;
  /** Prazo do pedido inteiro, do recebimento ao fim do processamento. */
  tempoLimiteMs: number;
  /** Prazo do pedido com "?ocr=0", que só lê o texto digital. */
  tempoTextoMs: number;
  /** Prazo de todas as páginas de OCR, e de cada uma. */
  tempoOcrMs: number;
  tempoPaginaOcrMs: number;
  /** Prazo para o corpo chegar. Curto, porque um cliente lento ocupa a única vaga. */
  tempoRecebimentoMs: number;
  /** Prazo para o cliente ler a resposta, pelo mesmo motivo. */
  tempoRespostaMs: number;
};

export const LIMITES_PADRAO: Limites = {
  limiteMb: 50,
  limitePaginas: 300,
  limitePaginasOcr: 40,
  tempoLimiteMs: 420_000,
  tempoTextoMs: 60_000,
  tempoOcrMs: 360_000,
  tempoPaginaOcrMs: 20_000,
  tempoRecebimentoMs: 30_000,
  tempoRespostaMs: 30_000,
};

const MAXIMO_DE_IMAGENS = 10;

/** Prazo para descartar o resto do corpo depois de responder. */
const TEMPO_DE_DESCARTE_MS = 5_000;

/**
 * Responde e avisa em `enviada` quando a resposta saiu. Se o corpo do pedido ainda está chegando,
 * só encerra depois de descartar o resto: o Node fecha a conexão ao encerrar, e fechar com dados
 * por ler faz o sistema do cliente jogar fora a resposta que ele ainda não leu.
 */
function responder(pedido: IncomingMessage, resposta: ServerResponse, status: number, dados: unknown, enviada?: () => void) {
  const corpo = Buffer.from(JSON.stringify(dados));
  resposta.writeHead(status, { "content-type": "application/json", "content-length": corpo.length });
  resposta.write(corpo, enviada);
  if (pedido.complete || pedido.destroyed) {
    resposta.end();
    return;
  }
  const relogio = setTimeout(() => pedido.destroy(), TEMPO_DE_DESCARTE_MS);
  pedido.once("end", () => resposta.end());
  pedido.once("close", () => clearTimeout(relogio));
  pedido.resume();
}

/** Lê "numeros=1,5". Só dígitos passam daqui, porque os valores viram argumentos de um programa. */
export function lerNumeros(consulta: string): number[] {
  const [valor, ...repetidos] = new URLSearchParams(consulta).getAll("numeros");
  if (valor === undefined || repetidos.length > 0 || !/^\d{1,5}(,\d{1,5})*$/.test(valor)) {
    throw new ErroDoLeitor("pedido_invalido");
  }
  const numeros = valor.split(",").map(Number);
  if (numeros.length > MAXIMO_DE_IMAGENS || numeros.includes(0) || new Set(numeros).size !== numeros.length) {
    throw new ErroDoLeitor("pedido_invalido");
  }
  return numeros;
}

/** "ocr=0" pede para não fazer OCR. Sem nada, faz. */
export function lerOcr(consulta: string): boolean {
  const valores = new URLSearchParams(consulta).getAll("ocr");
  if (valores.length > 1 || (valores[0] !== undefined && valores[0] !== "0")) throw new ErroDoLeitor("pedido_invalido");
  return valores.length === 0;
}

type Medidas = { bytes?: number; paginas?: number; ocr?: number; naoLidas?: number };
type Rota = (trabalho: Trabalho, consulta: string, medidas: Medidas) => Promise<RespostaExtrair | RespostaPaginas>;

/** `limpar` roda depois de cada PDF, antes de a resposta sair e de a vaga ser liberada. */
export type Opcoes = Partial<Limites> & { limpar?: () => Promise<void> };

export function criarServidor({ limpar, ...opcoes }: Opcoes = {}): Server {
  const limites: Limites = { ...LIMITES_PADRAO, ...opcoes };
  let ocupado = false;

  const rotas: Record<string, Rota> = {
    "/extrair": async (trabalho, consulta, medidas) => {
      const permitido = lerOcr(consulta);
      const documento = await inspecionar(trabalho, limites.limitePaginas);
      medidas.paginas = documento.total;
      const { limitePaginasOcr: limite, tempoPaginaOcrMs: paginaMs, tempoOcrMs: totalMs } = limites;
      const paginas = await extrairPaginas(trabalho, documento, { limite, paginaMs, totalMs, permitido });
      medidas.ocr = paginas.filter((p) => p.origem === "ocr").length;
      medidas.naoLidas = paginas.filter((p) => p.origem === "nao_lida").length;
      return { totalPaginas: documento.total, paginas };
    },
    "/paginas": async (trabalho, consulta, medidas) => {
      const numeros = lerNumeros(consulta);
      const { total } = await inspecionar(trabalho, limites.limitePaginas);
      medidas.paginas = total;
      if (numeros.some((n) => n > total)) throw new ErroDoLeitor("pedido_invalido");
      return { imagens: await gerarImagens(trabalho, numeros) };
    },
  };

  /** Recebe o PDF, processa e apaga a pasta, tudo dentro do prazo. */
  async function processar(pedido: IncomingMessage, rota: Rota, consulta: string, sinal: AbortSignal, medidas: Medidas) {
    const pasta = await mkdtemp(join(tmpdir(), "leitor-"));
    try {
      const pdf = join(pasta, "entrada.pdf");
      const recebimento = new AbortController();
      const relogio = setTimeout(() => recebimento.abort(), limites.tempoRecebimentoMs);
      try {
        medidas.bytes = await receberPdf(
          pedido,
          pdf,
          limites.limiteMb * 1024 * 1024,
          AbortSignal.any([sinal, recebimento.signal]),
        );
      } catch (erro) {
        if (recebimento.signal.aborted) throw new ErroDoLeitor("tempo_esgotado");
        throw erro;
      } finally {
        clearTimeout(relogio);
      }
      return await rota({ pdf, pasta, sinal }, consulta, medidas);
    } finally {
      // Primeiro os processos, para nenhum mexer na pasta enquanto ela é apagada.
      await limpar?.();
      await rm(pasta, { recursive: true, force: true, maxRetries: 3 });
    }
  }

  /** Espera a resposta sair. Quem não lê a tempo perde a conexão. */
  async function entregar(pedido: IncomingMessage, resposta: ServerResponse, status: number, corpo: unknown) {
    if (resposta.destroyed) return;
    await new Promise<void>((resolver) => {
      const relogio = setTimeout(() => resposta.destroy(), limites.tempoRespostaMs);
      const fim = () => {
        clearTimeout(relogio);
        resolver();
      };
      resposta.once("close", fim);
      responder(pedido, resposta, status, corpo, fim);
    });
  }

  async function atender(pedido: IncomingMessage, resposta: ServerResponse, caminho: string, rota: Rota, consulta: string) {
    const inicio = performance.now();
    const medidas: Medidas = {};
    const cancelar = new AbortController();
    const prazo = consulta === "ocr=0" ? Math.min(limites.tempoTextoMs, limites.tempoLimiteMs) : limites.tempoLimiteMs;
    const relogio = setTimeout(() => cancelar.abort(new ErroDoLeitor("tempo_esgotado")), prazo);
    resposta.once("close", () => cancelar.abort(new Error("cliente desconectou")));

    let status = 200;
    let corpo: unknown;
    let situacao = "ok";
    try {
      if (pedido.headers["content-type"]?.split(";")[0]?.trim().toLowerCase() !== "application/pdf") {
        throw new ErroDoLeitor("nao_e_pdf");
      }
      corpo = await processar(pedido, rota, consulta, cancelar.signal, medidas);
    } catch (erro) {
      // Com o sinal abortado, o erro que chega aqui pode ser só a consequência.
      const causa: unknown = cancelar.signal.aborted ? cancelar.signal.reason : erro;
      const codigo = causa instanceof ErroDoLeitor ? causa.codigo : "falha_interna";
      situacao = resposta.destroyed ? "cliente_desconectou" : codigo;
      if (situacao === "falha_interna") {
        const { code, message } = causa as NodeJS.ErrnoException;
        // Erro do sistema leva caminho na mensagem, então só o código dele vai para o log.
        console.error(`Falha interna do leitor: ${code ?? message}`);
      }
      status = STATUS_POR_ERRO[codigo];
      corpo = { erro: codigo };
    } finally {
      clearTimeout(relogio);
    }
    console.log(
      `${caminho} ${situacao} em ${Math.round(performance.now() - inicio)} ms` +
        ` (bytes: ${medidas.bytes ?? "-"}, páginas: ${medidas.paginas ?? "-"}, ocr: ${medidas.ocr ?? "-"}, não lidas: ${medidas.naoLidas ?? "-"})`,
    );
    await entregar(pedido, resposta, status, corpo);
  }

  const servidor = createServer({ headersTimeout: 10_000 }, (pedido, resposta) => {
    const [caminho = "", consulta = ""] = (pedido.url ?? "").split("?", 2);
    if (pedido.method === "GET" && caminho === "/saude") {
      responder(pedido, resposta, 200, { situacao: "ok" });
      return;
    }
    const rota = pedido.method === "POST" && Object.hasOwn(rotas, caminho) ? rotas[caminho] : undefined;
    if (!rota) {
      responder(pedido, resposta, 404, { situacao: "nao_encontrado" });
      return;
    }
    if (ocupado) {
      responder(pedido, resposta, STATUS_POR_ERRO.ocupado, { erro: "ocupado" });
      return;
    }
    ocupado = true;
    void atender(pedido, resposta, caminho, rota, consulta).finally(() => {
      ocupado = false;
    });
  });
  // Cada conexão recusada ainda gasta memória enquanto o corpo é descartado.
  servidor.maxConnections = 50;
  return servidor;
}
