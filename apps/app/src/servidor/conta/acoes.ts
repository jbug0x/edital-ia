import "server-only";
import { resumirErro, type Banco } from "@edital/banco";
import {
  abrirSessao, confirmarCadastro, contaParaEntrar, fecharSessao, lerLink, novaEntrada, novoToken, pedirCadastro,
  pedirRedefinicao, redefinirSenha, senhaDaSessao, tentar, trocarSenha, type Entrada, type Limite,
} from "@edital/banco/contas";
import { after, type NextResponse } from "next/server";
import { obterBanco } from "../banco";
import { enderecoDe } from "./configuracao";
import { apagarSessao, COOKIE_DA_SESSAO, COOKIE_DO_APARELHO, gravarAparelho, gravarSessao } from "./cookies";
import { mensagens, obterEnvio, type Envio, type Mensagem } from "./email";
import { ErroDaConta } from "./erros";
import { comTentativa, exigirVaga, LIMITES } from "./limites";
import { acao, vazia } from "./rota";
import { conferirSenha, gerarHash } from "./senha";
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

/** Acima do limite por e-mail, não envia e não avisa: serve para não encher a caixa de alguém. */
async function enviarComLimite(db: Banco, limite: Limite, janelaS: number, enviar: Envio, montar: () => Promise<Mensagem | undefined>) {
  if ((await tentar(db, [limite], janelaS)) > 0) return;
  const mensagem = await montar();
  if (mensagem) await enviar(mensagem);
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
  await exigirVaga(db, [{ nome: `cadastrar:ip:${enderecoDe(pedido.headers, configuracao)}`, maximo: ip }], janelaS);
  const senhaHash = await gerarHash(senha);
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
  const limites = [
    { nome: `link:ip:${enderecoDe(pedido.headers, configuracao)}`, maximo: ip },
    { nome: `link:token:${token}`, maximo: porLink },
  ];
  const entrada = await comTentativa(db, limites, janelaS, async () => {
    const link = await lerLink(db, token, "cadastro");
    if (!link) throw new ErroDaConta("link_invalido");
    if (!(await conferirSenha(senha, link.senhaHash))) return undefined;
    const nova = novaEntrada();
    if (!(await confirmarCadastro(db, token, nova))) throw new ErroDaConta("link_invalido");
    return nova;
  });
  if (!entrada) throw new ErroDaConta("credenciais_invalidas");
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
  const limites = conta?.aparelhoConhecido
    ? [{ nome: `entrar:aparelho:${anterior.aparelho}`, maximo: aparelho }]
    : [
        { nome: `entrar:ip:${endereco}`, maximo: ip },
        { nome: `entrar:par:${endereco}:${email}`, maximo: par },
        { nome: `entrar:conta:${email}`, maximo: porConta },
      ];
  const entrada = await comTentativa(db, limites, janelaS, async () => {
    // Sem conta, calcula do mesmo jeito, para o tempo ser igual.
    if (!(await conferirSenha(senha, conta?.senhaHash)) || !conta) return undefined;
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
  await exigirVaga(db, [{ nome: `esqueci:ip:${enderecoDe(pedido.headers, configuracao)}`, maximo: ip }], janelaS);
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
  await exigirVaga(db, [{ nome: `link:ip:${enderecoDe(pedido.headers, configuracao)}`, maximo: ip }], janelaS);
  const link = await lerLink(db, token, "redefinicao");
  if (!link) throw new ErroDaConta("link_invalido");
  if (senha.trim().toLowerCase() === link.email) throw new ErroDaConta("dados_invalidos", { campos: { senha: "senha_obvia" } });
  const aparelho = novoToken();
  const email = await redefinirSenha(db, token, await gerarHash(senha), aparelho);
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
  // Por sessão: quem tomou uma não impede a pessoa de trocar a senha em outra.
  const { janelaS, sessao: porSessao } = LIMITES.trocar;
  const entrada = await comTentativa(db, [{ nome: `trocar:sessao:${sessao}`, maximo: porSessao }], janelaS, async () => {
    if (!(await conferirSenha(senhaAtual, conta.senhaHash))) return undefined;
    const nova = novaEntrada();
    if (!(await trocarSenha(db, sessao, conta.senhaHash, await gerarHash(senhaNova), nova))) throw new ErroDaConta("sem_sessao");
    return nova;
  });
  if (!entrada) throw new ErroDaConta("senha_atual_incorreta");
  avisarTroca(conta.email, configuracao);
  return comEntrada(vazia(204), entrada);
});
