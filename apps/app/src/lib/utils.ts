import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes));
}

/** A lista guardada em `chave`, criada na primeira vez. */
export function listaDe<K, V>(mapa: Map<K, V[]>, chave: K): V[] {
  let lista = mapa.get(chave);
  if (!lista) mapa.set(chave, (lista = []));
  return lista;
}
