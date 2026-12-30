import "server-only";
import { resumirErro, type Banco } from "@edital/banco";
import {
  abrirSessao, confirmarCadastro, contaParaEntrar, devolverTentativa, excluirConta, fecharSessao, lerLink, novaEntrada, novoToken, pedirCadastro,
  pedirRedefinicao, redefinirSenha, senhaDaSessao, tentar, trocarSenha, type Entrada, type Limite,
} from "@edital/banco/contas";
import { after, type NextResponse } from "next/server";
import { obterBanco } from "../banco";
import { apagarAparelho, apagarSessao, COOKIE_DA_SESSAO, COOKIE_DO_APARELHO, gravarAparelho, gravarSessao } from "./cookies";
import { mensagens, obterEnvio, type Envio, type Mensagem } from "./email";
import { enderecoDe, porEndereco } from "./endereco";
import { apagarPdfs, emLeitura } from "../editais/leitura";
import { calculos } from "../editais/vez";
import { ErroDaConta, type CodigoDeErro } from "./erros";
import { comCalculo, comContagem, comTentativa, exigirVaga, LIMITES } from "./limites";
import { acao, vazia } from "./rota";
import { conferirSenha, gerarHash } from "./senha";
import { comContaLogada, obterConta } from "./sessao";
import * as formatos from "./validacao";

/**
 * Roda depois de a resposta sair. O que depende de o e-mail ter conta acontece aqui, e assim o tempo
 * de resposta não conta nada. Se falhar, a pessoa não recebe a mensagem e pede de novo.
 */
function depois(tarefa: () => Promise<void>): void {
  after(async () => {
    try {
      await tarefa();
    } catch (erro) {
      console.error(`Falha ao preparar e-mail da conta (${resumirErro(erro)})`);
    }
  });
}

/**
 * Acima do limite por e-mail, não envia e não avisa: serve para não encher a caixa de alguém. Sem envio,
 * devolve a contagem, senão um estranho gastaria o limite e a dona do e-mail ficaria sem mensagem nenhuma.
 */
async function enviarComLimite(db: Banco, limite: Limite, janelaS: number, enviar: Envio, montar: () => Promise<Mensagem | undefined>) {
  if ((await tentar(db, [limite], janelaS)) > 0) return;
  let enviada = false;
  try {
    const mensagem = await montar();
    if (mensagem) await enviar(mensagem);
    enviada = mensagem !== undefined;
  } finally {
    if (!enviada) await devolverTentativa(db, [limite]);
  }
}

function comEntrada(resposta: NextResponse, entrada: Entrada): NextResponse {
  gravarSessao(resposta, entrada.sessao);
  gravarAparelho(resposta, entrada.aparelho);
  return resposta;
}

export const cadastrar = acao(formatos.cadastro, async ({ pedido, dados: { email, senha }, configuracao }) => {
  const enviar = obterEnvio(configuracao);
  const db = obterBanco();
  const { janelaS, ip, email: porEmail } = LIMITES.cadastrar;
  const endereco = enderecoDe(pedido.headers, configuracao);
  const senhaHash = await comContagem(db, porEndereco("cadastrar", endereco, ip), janelaS, () =>
    comCalculo(db, endereco, () => gerarHash(endereco, senha)),
  );
  depois(() =>
    enviarComLimite(db, { nome: `cadastrar:email:${email}`, maximo: porEmail }, janelaS, enviar, async () => {
      const token = novoToken();
      const nova = await pedirCadastro(db, email, senhaHash, token);
      return nova ? mensagens.confirmar(email, configuracao.origem, token) : mensagens.jaTemConta(email, configuracao.origem);
    }),
  );
  return vazia(202);
});

/**
 * Pede a senha escolhida no cadastro. Sem isso, um estranho cadastraria o e-mail de alguém com a própria
 * senha e ficaria com acesso quando a pessoa abrisse o link.
 */
export const confirmar = acao(formatos.confirmacao, async ({ pedido, dados: { token, senha }, configuracao }) => {
  const db = obterBanco();
  const { janelaS, ip, link: porLink } = LIMITES.link;
  const endereco = enderecoDe(pedido.headers, configuracao);
  let falha: CodigoDeErro = "link_invalido";
  const entrada = await comTentativa(db, porEndereco("link", endereco, ip), janelaS, async () => {
    const link = await lerLink(db, token, "cadastro");
    if (!link) return undefined;
    // Só link que existe ganha contador: quem inventa tokens não cria linhas no banco.
    return comTentativa(db, [{ nome: `link:token:${token}`, maximo: porLink }], janelaS, async () => {
      if (!(await comCalculo(db, endereco, () => conferirSenha(endereco, senha, link.senhaHash)))) {
        falha = "credenciais_invalidas";
        return undefined;
      }
      const nova = novaEntrada();
      return (await confirmarCadastro(db, token, nova)) ? nova : undefined;
    });
  });
  if (!entrada) throw new ErroDaConta(falha);
  return comEntrada(vazia(204), entrada);
});

export const entrar = acao(formatos.entrada, async ({ pedido, dados: { email, senha }, configuracao }) => {
  const db = obterBanco();
  const anterior = {
    sessao: pedido.cookies.get(COOKIE_DA_SESSAO)?.value,
    aparelho: pedido.cookies.get(COOKIE_DO_APARELHO)?.value,
  };
  const endereco = enderecoDe(pedido.headers, configuracao);
  const conta = await contaParaEntrar(db, email, anterior.aparelho);
  const { janelaS, ip, par, conta: porConta, aparelho } = LIMITES.entrar;
  const conhecido = conta?.aparelhoConhecido === true;
  // O endereço vem primeiro: bloqueado, ele não cria contadores com e-mails inventados.
  const limites = conhecido
    ? [{ nome: `entrar:aparelho:${anterior.aparelho}`, maximo: aparelho }]
    : [
        ...porEndereco("entrar", endereco, ip),
        ...porEndereco(`entrar:par:${email}`, endereco, par),
        { nome: `entrar:conta:${email}`, maximo: porConta },
      ];
  const entrada = await comTentativa(db, limites, janelaS, async () => {
    // Sem conta, calcula do mesmo jeito, para o tempo ser igual.
    const certa = await comCalculo(db, endereco, () => conferirSenha(endereco, senha, conta?.senhaHash), conhecido);
    if (!certa || !conta) return undefined;
    const nova = novaEntrada();
    return (await abrirSessao(db, conta, nova, anterior)) ? nova : undefined;
  });
  if (!entrada) throw new ErroDaConta("credenciais_invalidas");
  return comEntrada(vazia(204), entrada);
});

const encerrar = (todas: boolean) =>
  acao(null, async ({ pedido }) => {
    await fecharSessao(obterBanco(), pedido.cookies.get(COOKIE_DA_SESSAO)?.value, todas);
    const resposta = vazia(204);
    apagarSessao(resposta);
    return resposta;
  });
export const sair = encerrar(false);
export const sairDeTodos = encerrar(true);

export const esqueciASenha = acao(formatos.pedidoDeRedefinicao, async ({ pedido, dados: { email }, configuracao }) => {
  const enviar = obterEnvio(configuracao);
  const db = obterBanco();
  const { janelaS, ip, email: porEmail } = LIMITES.esqueci;
  await exigirVaga(db, porEndereco("esqueci", enderecoDe(pedido.headers, configuracao), ip), janelaS);
  depois(() =>
    enviarComLimite(db, { nome: `esqueci:email:${email}`, maximo: porEmail }, janelaS, enviar, async () => {
      const token = novoToken();
      return (await pedirRedefinicao(db, email, token)) ? mensagens.redefinir(email, configuracao.origem, token) : undefined;
    }),
  );
  return vazia(202);
});

/** Avisa a pessoa, para ela reagir se não foi ela. Sem envio configurado, a troca vale assim mesmo. */
function avisarTroca(email: string, configuracao: Parameters<typeof obterEnvio>[0]) {
  depois(() => obterEnvio(configuracao)(mensagens.senhaMudou(email, configuracao.origem)));
}

export const redefinir = acao(formatos.redefinicao, async ({ pedido, dados: { token, senha }, configuracao }) => {
  const db = obterBanco();
  const { janelaS, ip } = LIMITES.link;
  const endereco = enderecoDe(pedido.headers, configuracao);
  await exigirVaga(db, porEndereco("link", endereco, ip), janelaS);
  const link = await lerLink(db, token, "redefinicao");
  if (!link) throw new ErroDaConta("link_invalido");
  if (senha.trim().toLowerCase() === link.email) throw new ErroDaConta("dados_invalidos", { campos: { senha: "senha_obvia" } });
  const aparelho = novoToken();
  const senhaHash = await comCalculo(db, endereco, () => gerarHash(endereco, senha));
  const email = await redefinirSenha(db, token, senhaHash, aparelho);
  if (!email) throw new ErroDaConta("link_invalido");
  avisarTroca(email, configuracao);
  const resposta = vazia(204);
  apagarSessao(resposta);
  gravarAparelho(resposta, aparelho);
  return resposta;
});

export const trocar = acao(formatos.trocaDeSenha, async ({ pedido, dados: { senhaAtual, senhaNova }, configuracao }) => {
  const db = obterBanco();
  const sessao = pedido.cookies.get(COOKIE_DA_SESSAO)?.value;
  const conta = await senhaDaSessao(db, sessao);
  if (!sessao || !conta) throw new ErroDaConta("sem_sessao");
  if (senhaNova.trim().toLowerCase() === conta.email) throw new ErroDaConta("dados_invalidos", { campos: { senhaNova: "senha_obvia" } });
  const endereco = enderecoDe(pedido.headers, configuracao);
  // Por sessão: quem tomou uma não impede a pessoa de trocar a senha em outra.
  const { janelaS, sessao: porSessao } = LIMITES.trocar;
  const entrada = await comTentativa(db, [{ nome: `trocar:sessao:${sessao}`, maximo: porSessao }], janelaS, async () => {
    if (!(await comCalculo(db, endereco, () => conferirSenha(endereco, senhaAtual, conta.senhaHash), true))) return undefined;
    const novaHash = await comCalculo(db, endereco, () => gerarHash(endereco, senhaNova), true);
    const nova = novaEntrada();
    if (!(await trocarSenha(db, sessao, conta.senhaHash, novaHash, nova))) throw new ErroDaConta("sem_sessao");
    return nova;
  });
  if (!entrada) throw new ErroDaConta("senha_atual_incorreta");
  avisarTroca(conta.email, configuracao);
  return comEntrada(vazia(204), entrada);
});

/** Apaga a conta e tudo que é dela, na hora e sem volta. */
export const excluir = acao(formatos.exclusao, async ({ pedido, dados: { senhaAtual }, configuracao }) => {
  const db = obterBanco();
  const sessao = pedido.cookies.get(COOKIE_DA_SESSAO)?.value;
  const conta = await senhaDaSessao(db, sessao);
  if (!sessao || !conta) throw new ErroDaConta("sem_sessao");
  const endereco = enderecoDe(pedido.headers, configuracao);
  // O mesmo contador da troca: quem tomou a sessão não ganha mais palpites de senha por ter duas rotas.
  const { janelaS, sessao: porSessao } = LIMITES.trocar;
  const quem = await obterConta();
  let pdfs: string[] = [];
  const excluida = await comTentativa(db, [{ nome: `trocar:sessao:${sessao}`, maximo: porSessao }], janelaS, async () => {
    if (!(await comCalculo(db, endereco, () => conferirSenha(endereco, senhaAtual, conta.senhaHash), true))) return undefined;
    pdfs = await comContaLogada(emLeitura);
    if (!(await excluirConta(db, sessao, conta.senhaHash))) throw new ErroDaConta("sem_sessao");
    return true;
  });
  if (!excluida) throw new ErroDaConta("senha_atual_incorreta");
  await apagarPdfs(pdfs);
  if (quem) calculos().prontos.esquecer(quem.id);
  const resposta = vazia(204);
  apagarSessao(resposta);
  apagarAparelho(resposta);
  return resposta;
});
