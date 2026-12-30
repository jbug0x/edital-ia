import { chamar, SEM_INTERNET, type Falha, type Resposta } from "../../lib/conta";
import { conferirArquivo } from "../../lib/erros-de-pdf";
import { acompanharLeitura, enviarPdf, estaLendo } from "../../lib/leitura";
import { LIMITES } from "../../lib/limites";
import type { DadosDoEdital } from "@/servidor/editais/formato";

import { juntarTextos, type RespostaCurta, type RespostaDoPlano } from "../plano/transporte";
import type { Andamento, EditalNaLista, EnvioDoPdf, Limites, Respostas, Resultado } from "../tipos";
import { comNome, comRespostas, lerRespostas, novosDados } from "./formato";
import { juntar } from "./juntar";

/*
 * O que está na conta, visto deste aparelho. Os pedidos saem um de cada vez, na ordem em que a pessoa mexeu: assim a
 * última resposta é sempre a mais nova. O dia de hoje e o plano vêm do servidor.
 */

type Aberto = Omit<RespostaDoPlano, "feitas"> & { id: string; dados: DadosDoEdital | null; feitas: string[] };
/** O que a pessoa marcou e o servidor ainda não respondeu. */
type Marca = { tarefa: string; feita: boolean };
export type EstadoDaLoja = {
  situacao: "carregando" | "erro" | "pronto";
  falha: Falha | null;
  lista: EditalNaLista[];
  aberto: Aberto | null;
  marcas: Marca[];
  /** O que a pessoa pediu para fazer antes. Só neste aparelho, e só hoje. */
  naFrente: string[];
  envio: EnvioDoPdf;
};
const PARADO: EnvioDoPdf = { situacao: "parado" };
export const INICIO: EstadoDaLoja = { situacao: "carregando", falha: null, lista: [], aberto: null, marcas: [], naFrente: [], envio: PARADO };

type Meios = {
  /** A sessão acabou antes de a tela abrir, a pessoa saiu em outra aba, ou quem entrou nela é outra. */
  aoSair: () => void;
  /** Qual edital este aparelho abriu por último. */
  memoria: { ler: () => string | null; guardar: (id: string) => void };
  /** Vazio quando o navegador não sabe dizer. */
  fuso: () => string;
};

const DESISTIR = 20_000;
/** Quantas vezes junta a mudança com a de outro aparelho antes de deixar para a pessoa. */
const TENTATIVAS = 3;
const CERTO: Resultado = { ok: true };
const errado = (falha: Falha): Resultado => ({ ok: false, falha });
const SUMIU: Falha = { ...SEM_INTERNET, codigo: "nao_encontrado" };
/** Quem está logado agora não é quem abriu a tela. */
const OUTRA_CONTA: Falha = { ...SEM_INTERNET, codigo: "sem_sessao" };
const CONFLITO: Falha = { ...SEM_INTERNET, codigo: "versao_antiga" };
const pedir = <T>(caminho: string, opcoes?: Parameters<typeof chamar>[1]): Promise<Resposta<T>> => chamar<T>(caminho, { desistirEm: DESISTIR, ...opcoes });

async function pedirPlano(caminho: string, opcoes?: Parameters<typeof chamar>[1]): Promise<Resposta<RespostaDoPlano>> {
  const resposta = await pedir<RespostaCurta>(caminho, opcoes);
  return resposta.ok ? { ok: true, dados: juntarTextos(resposta.dados) } : resposta;
}

export function criarLoja({ aoSair, memoria, fuso }: Meios) {
  let estado = INICIO;
  let saiu = false;
  let envioAtual: AbortController | null = null;
  const ouvintes = new Set<() => void>();
  function trocar(parte: Partial<EstadoDaLoja>) {
    // Um pedido que ainda estava a caminho não traz de volta o que era da conta.
    estado = saiu ? INICIO : { ...estado, ...parte };
    ouvintes.forEach((avisar) => avisar());
  }

  /** Nada da conta continua na tela nem na memória, mesmo antes de a página trocar. */
  function sair() {
    if (saiu) return;
    saiu = true;
    envioAtual?.abort();
    trocar(INICIO);
    aoSair();
  }

  let fila: Promise<unknown> = Promise.resolve();
  let naEspera = 0;
  let comecou = false;
  /** De quem é o que está na tela. */
  let dona: string | null = null;
  function naFila<T>(fn: () => Promise<T>): Promise<T> {
    naEspera++;
    const vez = fila.then(fn).finally(() => naEspera--);
    fila = vez.catch(() => undefined);
    return vez;
  }

  function mostrar(aberto: Aberto | null, parte: Partial<EstadoDaLoja> = {}) {
    if (aberto) memoria.guardar(aberto.id);
    const mesmoDia = aberto?.id === estado.aberto?.id && aberto?.hoje === estado.aberto?.hoje;
    const lista = (parte.lista ?? estado.lista).map((e) => {
      const d = e.id === aberto?.id ? aberto.dados : null;
      return d && aberto ? { ...e, inicio: aberto.inicio, orgao: d.orgao.valor, cargo: d.cargo?.nome.valor ?? null, prova: d.prova.data.valor, versao: aberto.versao } : e;
    });
    trocar({ naFrente: mesmoDia ? estado.naFrente : [], ...parte, situacao: "pronto", falha: null, aberto, lista });
  }

  /** A lista de agora. Se quem está logado é outra pessoa, a tela esvazia. */
  async function pedirLista(): Promise<Resposta<EditalNaLista[]>> {
    const lido = await pedir<{ conta: string; editais: EditalNaLista[] }>("/api/editais");
    if (!lido.ok) return lido;
    dona ??= lido.dados.conta;
    if (dona === lido.dados.conta) return { ok: true, dados: lido.dados.editais };
    sair();
    return { ok: false, falha: OUTRA_CONTA };
  }

  /**
   * Busca a lista e um edital. Se ele não existe mais, a tela não troca para outro sem avisar. Com `null`, vale o que
   * este aparelho abriu por último e, depois, o mais novo com plano. PDF de que ninguém passou os dados não abre sozinho.
   */
  async function buscar(id = estado.aberto?.id ?? null): Promise<Falha | null> {
    const lido = await pedirLista();
    if (!lido.ok) return lido.falha;
    const lista = lido.dados;
    const comDados = lista.filter((e) => e.versao > 0);
    const procurado = id ?? memoria.ler();
    const achado = comDados.find((e) => e.id === procurado);
    if (id && !achado) return SUMIU;
    const edital = achado ?? comDados.find((e) => e.inicio !== null) ?? comDados[0];
    if (!edital) {
      mostrar(null, { lista });
      return null;
    }
    const [visto, plano] = await Promise.all([
      pedir<Pick<Aberto, "id" | "versao" | "dados">>(`/api/editais/${edital.id}`),
      pedirPlano(`/api/plano/${edital.id}`),
    ]);
    if (!visto.ok) return visto.falha;
    if (!plano.ok) return plano.falha;
    // Se outro aparelho gravou entre os dois, fica a versão dos dados: a próxima gravação recebe o aviso.
    mostrar({ ...plano.dados, id: edital.id, versao: visto.dados.versao, dados: visto.dados.dados }, { lista });
    return null;
  }

  async function buscarDona() {
    const lido = await pedir<{ conta: string }>("/api/editais");
    if (lido.ok && dona !== null && lido.dados.conta !== dona) sair();
  }

  function abrirTela(id?: string): Promise<Resultado> {
    return naFila(async () => {
      const falha = await buscar(id);
      if (!falha) return CERTO;
      // Com a tela já aberta, fica o que ela mostra e o que a pessoa digitou. O aviso vem quando ela salvar.
      if (estado.situacao !== "pronto") {
        if (falha.codigo === "sem_sessao") sair();
        else trocar({ situacao: "erro", falha });
      }
      return errado(falha);
    });
  }

  /** Outro aparelho mudou algo: traz o de agora antes de avisar. */
  async function recusado(falha: Falha): Promise<Resultado> {
    if (["versao_antiga", "tarefa_fora_do_plano", "plano_incompleto"].includes(falha.codigo)) await buscar();
    return errado(falha);
  }

  const comFuso = (d: DadosDoEdital): DadosDoEdital => ({ ...d, fuso: fuso() || d.fuso });
  /** `mudar` devolve `null` quando a mudança não combina com o que está guardado agora. */
  function gravar(id: string, mudar: (d: DadosDoEdital) => DadosDoEdital | null): Promise<Resultado> {
    return naFila(async () => {
      for (let vez = 1; ; vez++) {
        const { aberto } = estado;
        if (aberto?.id !== id) return errado(SUMIU);
        const mudados = mudar(aberto.dados ?? novosDados("", null));
        if (!mudados) return errado(CONFLITO);
        const dados = comFuso(mudados);
        if (JSON.stringify(dados) === JSON.stringify(aberto.dados)) return CERTO;
        const gravado = await pedir<{ versao: number }>(`/api/editais/${id}`, { metodo: "PUT", corpo: { versao: aberto.versao, dados } });
        if (gravado.ok) return mostrarGravado({ ...aberto, dados, versao: gravado.dados.versao });
        if (gravado.falha.codigo !== "versao_antiga") return errado(gravado.falha);
        const falha = await buscar();
        if (falha || vez === TENTATIVAS) return errado(falha ?? CONFLITO);
      }
    });
  }
  async function mostrarGravado(novo: Aberto): Promise<Resultado> {
    if (novo.inicio === null) {
      mostrar(novo);
      return CERTO;
    }
    const plano = await pedirPlano(`/api/plano/${novo.id}`);
    // Se outro aparelho gravou entre os dois, fica a versão dos dados daqui: a próxima gravação recebe o aviso.
    if (plano.ok) mostrar({ ...novo, ...plano.dados, versao: novo.versao });
    // Já está salvo. Falta só ver o plano novo, e a tela oferece tentar de novo.
    else trocar({ situacao: "erro", falha: plano.falha });
    return CERTO;
  }

  function anotar(acao: "marcar" | "marcar_antigas" | "desmarcar", tarefas: string[], marcas: Marca[] = []): Promise<Resultado> {
    const id = estado.aberto?.id;
    if (marcas.length) trocar({ marcas: [...estado.marcas, ...marcas] });
    return naFila(async () => {
      let resposta: Resposta<RespostaDoPlano> = { ok: false, falha: SUMIU };
      for (let i = 0; id && i < tarefas.length; i += LIMITES.tarefasPorPedido) {
        const corpo = { acao, tarefas: tarefas.slice(i, i + LIMITES.tarefasPorPedido) };
        resposta = await pedirPlano(`/api/plano/${id}/tarefas`, { metodo: "PUT", corpo, manter: true });
        if (!resposta.ok) break;
      }
      // Tira a marca junto com a resposta, para a tela não piscar.
      const restantes = estado.marcas.filter((m) => !marcas.includes(m));
      const { aberto } = estado;
      if (!resposta.ok || !aberto || aberto.id !== id) {
        trocar({ marcas: restantes });
        return resposta.ok ? CERTO : recusado(resposta.falha);
      }
      const { versao, ...plano } = resposta.dados;
      mostrar({ ...aberto, ...plano }, { marcas: restantes });
      // O edital mudou em outro aparelho: as respostas daqui ficaram velhas.
      if (versao !== aberto.versao) await buscar();
      return CERTO;
    });
  }

  const naFrente = (id: string) => trocar({ naFrente: [id, ...estado.naFrente.filter((x) => x !== id)] });

  /** Com `id`, os primeiros dados vão para um edital que veio de um PDF. Sem ele, nasce um edital. */
  function comecarEdital(cargo: string, orgao: string | null, id?: string): Promise<Resultado> {
    return naFila(async () => {
      const dados = comFuso(novosDados(cargo, orgao));
      const novo = await (id
        ? pedir<{ id: string }>(`/api/editais/${id}`, { metodo: "PUT", corpo: { versao: 0, dados } })
        : pedir<{ id: string }>("/api/editais", { metodo: "POST", corpo: { dados } }));
      if (!novo.ok) return errado(novo.falha);
      const falha = await buscar(novo.dados.id);
      // Já está salvo: tentar de novo não pode criar outro.
      if (falha) {
        memoria.guardar(novo.dados.id);
        trocar({ situacao: "erro", falha, aberto: null });
      }
      return CERTO;
    });
  }

  /** Só a lista, sem mexer no edital aberto. */
  const atualizarLista = () =>
    naFila(async () => {
      const lido = await pedirLista();
      if (lido.ok && estado.situacao === "pronto") trocar({ lista: lido.dados });
      return lido;
    });

  /** Fora da fila dos outros pedidos, que continuam andando. Devolve o id do edital novo. */
  async function enviar(arquivo: File, limites: Limites): Promise<string | null> {
    if (envioAtual) return null;
    const controle = new AbortController();
    const { signal: sinal } = controle;
    envioAtual = controle;
    const parar = (falha: Falha | null) => {
      if (envioAtual !== controle) return null; // a pessoa cancelou
      envioAtual = null;
      trocar({ envio: falha ? { situacao: "falhou", falha } : PARADO });
      return null;
    };
    const recusa = await conferirArquivo(arquivo, limites);
    if (recusa) return parar({ ...SEM_INTERNET, codigo: recusa });
    if (sinal.aborted) return null;
    trocar({ envio: { situacao: "enviando", enviados: 0, total: arquivo.size, inteiro: false } });
    // Antes de gastar a internet da pessoa: a sessão vale, e nenhum PDF dela está sendo lido.
    const antes = await atualizarLista();
    if (!antes.ok) return parar(antes.falha);
    if (antes.dados.some(estaLendo)) return parar({ ...SEM_INTERNET, codigo: "leitura_em_andamento" });
    const enviado = await enviarPdf(arquivo, {
      sinal,
      aoAndar: (enviados, inteiro) => sinal.aborted || trocar({ envio: { situacao: "enviando", enviados, total: arquivo.size, inteiro } }),
    });
    // Se foi só a resposta que se perdeu, ou se outra aba enviou antes, a leitura já aparece na lista.
    const depois = await atualizarLista();
    if (sinal.aborted) return null;
    const id = enviado.ok ? enviado.dados.id : ["sem_internet", "interrompido"].includes(enviado.falha.codigo) && depois.ok ? depois.dados.find(estaLendo)?.id : undefined;
    parar(enviado.ok || id ? null : enviado.falha);
    return id ?? null;
  }

  return {
    ler: () => estado,
    enviar,
    cancelarEnvio() {
      envioAtual?.abort();
      envioAtual = null;
      trocar({ envio: PARADO });
    },
    /** Quando a leitura acaba, as outras telas também ficam sabendo. */
    acompanhar: (id: string, aoReceber: (resposta: Resposta<Andamento>) => void) =>
      acompanharLeitura(id, (resposta) => {
        const naLista = estado.lista.find((e) => e.id === id);
        const agora = resposta.ok ? ({ fila: "recebido", lendo: "processando", pronta: "pronto", falhou: "falhou" } as const)[resposta.dados.etapa] : undefined;
        if (resposta.ok ? agora !== naLista?.situacao : resposta.falha.codigo === "nao_encontrado") void atualizarLista();
        aoReceber(resposta);
      }),
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte);
      return () => void ouvintes.delete(ouvinte);
    },
    /** No desenvolvimento, o React chama duas vezes. */
    comecar() {
      if (comecou) return;
      comecou = true;
      void abrirTela();
    },
    tentarDeNovo() {
      trocar({ situacao: "carregando", falha: null, aberto: null });
      void abrirTela();
    },
    /** Ao voltar para a aba: outro aparelho pode ter mexido, ou o dia virou. Não disputa com o que está sendo gravado. */
    atualizar: () => (naEspera || estado.situacao !== "pronto" ? undefined : void abrirTela()),

    sair,
    /** Alguém entrou em outra aba. Se for a mesma pessoa, nada muda, e o que ela digitou continua na tela. */
    conferirConta: () => void naFila(() => buscarDona()),

    criar: (cargo: string, orgao: string | null) => comecarEdital(cargo, orgao),
    preencher: (id: string, cargo: string, orgao: string | null) => comecarEdital(cargo, orgao, id),
    renomear(id: string, cargo: string, orgao: string | null) {
      const nomes = (d?: DadosDoEdital | null) => JSON.stringify([d?.cargo?.nome.valor, d?.orgao.valor]);
      const vistos = nomes(estado.aberto?.dados);
      return gravar(id, (d) => (nomes(d) === vistos ? comNome(d, cargo, orgao) : null));
    },
    abrir: (id: string) => abrirTela(id),
    apagar: (id: string) =>
      naFila(async () => {
        const apagado = await pedir(`/api/editais/${id}`, { metodo: "DELETE" });
        if (!apagado.ok && apagado.falha.codigo !== "nao_encontrado") return errado(apagado.falha);
        const falha = await buscar(estado.aberto?.id === id ? null : undefined);
        if (falha) trocar({ situacao: "erro", falha, aberto: null });
        return CERTO;
      }),

    responder: (id: string, parte: Partial<Respostas>, visto: Respostas) =>
      gravar(id, (d) => {
        const junta = juntar(parte, visto, lerRespostas(d));
        return junta && comRespostas(d, junta);
      }),
    montarPlano: () =>
      naFila(async () => {
        const { aberto } = estado;
        if (!aberto) return errado(SUMIU);
        const montado = await pedirPlano(`/api/plano/${aberto.id}`, { metodo: "POST" });
        if (!montado.ok) return recusado(montado.falha);
        const { versao, ...plano } = montado.dados;
        mostrar({ ...aberto, ...plano });
        if (versao !== aberto.versao) await buscar();
        return CERTO;
      }),
    marcar: (id: string) => anotar("marcar", [id], [{ tarefa: id, feita: true }]),
    desfazer(id: string) {
      naFrente(id);
      return anotar("desmarcar", [id], [{ tarefa: id, feita: false }]);
    },
    fazerAgora(id: string) {
      naFrente(id);
      return Promise.resolve(CERTO);
    },
    marcarAntigas: (ids: string[]) => anotar("marcar_antigas", ids),
  };
}
export type Loja = ReturnType<typeof criarLoja>;

/** O que o servidor disse, com o que a pessoa acabou de tocar por cima. */
export const comMarcas = (feitas: string[], marcas: Marca[]): string[] =>
  marcas.reduce((lista, { tarefa, feita }) => [...lista.filter((x) => x !== tarefa), ...(feita ? [tarefa] : [])], feitas);
