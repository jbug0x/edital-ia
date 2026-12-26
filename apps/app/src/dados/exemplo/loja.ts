import type { NomeDoEstado } from "./estados";
import { CENA_COMUM, ESTADOS, type Cena, type Guardado } from "./estados";

/** Mude o número quando `Guardado` mudar de forma: o que estava salvo é ignorado. */
const CHAVE = "edital:exemplo:1";

function lerDoNavegador(): Guardado | null {
  try {
    const lido = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as Guardado | null;
    return Array.isArray(lido?.respostas?.materias) && Array.isArray(lido.progresso?.feitas) ? lido : null;
  } catch {
    return null; // sem permissão ou texto estragado: começa do zero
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
    mudar(como: (g: Guardado) => Partial<Guardado>): { ok: boolean } {
      if (!falhou) {
        falhou = true;
        return { ok: false };
      }
      const { guardado } = ler();
      const novo = { ...guardado, ...como(guardado) };
      if (persistente) guardarNoNavegador(novo);
      trocar({ guardado: novo });
      return { ok: true };
    },
    abrir: () => trocar({ situacao: "pronto" }),
  };
}

export type Loja = ReturnType<typeof criarLoja>;
const lojas = new Map<NomeDoEstado | null, Loja>();

/** `null`: o caminho comum, guardado no navegador. Um estado escolhido fica só na memória. */
export function lojaDe(estado: NomeDoEstado | null): Loja {
  let loja = lojas.get(estado);
  if (!loja) lojas.set(estado, (loja = criarLoja(estado ? ESTADOS[estado].cena : CENA_COMUM, estado === null)));
  return loja;
}
