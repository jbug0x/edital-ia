import { gerar } from "../plano/acompanhar";
import { CENA_COMUM, ESTADOS, type Cena, type Guardado, type NomeDoEstado } from "./estados";

/** Mude o número quando `Guardado` mudar de forma: o que estava salvo é ignorado. */
const CHAVE = "edital:exemplo:2";

function lerDoNavegador(): Guardado | null {
  try {
    const lido = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Guardado | null;
    if (!lido) return null;
    gerar(lido); // o motor confere tudo e lança se algo não serve
    return lido;
  } catch {
    return null; // sem permissão ou dado estragado: começa do zero
  }
}
function guardarNoNavegador(valor: Guardado) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(valor));
  } catch {
    // Navegação privada ou sem espaço: segue só na memória, até fechar a página.
  }
}

function criarLoja(cena: Cena, persistente: boolean) {
  let atual: { situacao: Cena["situacao"]; guardado: Guardado } | null = null;
  let falhou = !cena.falhaUmaVez;
  const ouvintes = new Set<() => void>();
  const ler = () => (atual ??= { situacao: cena.situacao, guardado: (persistente && lerDoNavegador()) || cena.inicio });
  const trocar = (novo: Partial<NonNullable<typeof atual>>) => {
    atual = { ...ler(), ...novo };
    ouvintes.forEach((avisar) => avisar());
  };
  return {
    ler,
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte);
      return () => void ouvintes.delete(ouvinte);
    },
    /** `sempre`: ação da faixa de exemplo, que não passa pela falha forçada. */
    mudar(como: (g: Guardado) => Partial<Guardado>, sempre = false): { ok: boolean } {
      if (!falhou && !sempre) {
        falhou = true;
        return { ok: false };
      }
      const { guardado } = ler();
      const novo = { ...guardado, ...como(guardado) };
      try {
        gerar(novo);
      } catch {
        return { ok: false }; // passou de algum limite do motor: fica o que havia
      }
      if (persistente) guardarNoNavegador(novo);
      trocar({ guardado: novo });
      return { ok: true };
    },
    abrir: () => trocar({ situacao: "pronto" }),
  };
}

export type Loja = ReturnType<typeof criarLoja> & { cena: Cena };
const lojas = new Map<NomeDoEstado | null, Loja>();

/** `null`: o caminho comum, guardado no navegador. Um estado escolhido fica só na memória. */
export function lojaDe(estado: NomeDoEstado | null): Loja {
  let loja = lojas.get(estado);
  if (!loja) {
    const cena = estado ? ESTADOS[estado].cena() : CENA_COMUM;
    lojas.set(estado, (loja = { ...criarLoja(cena, estado === null), cena }));
  }
  return loja;
}
