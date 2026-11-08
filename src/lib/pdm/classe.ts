/** Helpers on a PDM class: subtypes, item name, applicable and decisive attributes. */

import { avaliarAtributo, type EstadoAplicabilidade } from "@/lib/pdm/aplicabilidade";
import type { AtributoPdm, ClassePdm, ValoresAtributos } from "@/lib/pdm/types";

/** Pending item and answer key for the subtype (noun or qualifier) of classes that need one. */
export const CHAVE_SUBTIPO = "SUBTIPO";

export interface Subtipos {
  /** "QUALIFICADOR" for PDM100-like classes, "SUBSTANTIVO" for umbrella classes (PDM050, PDM110). */
  tipo: "QUALIFICADOR" | "SUBSTANTIVO";
  opcoes: string[];
}

/** Classes whose qualifier lists alternatives (FILTRO: AR | OLEO ...) or that list nouns need a subtype. */
export function subtipos(classe: ClassePdm): Subtipos | null {
  if (classe.substantivos.length > 0) return { tipo: "SUBSTANTIVO", opcoes: classe.substantivos };
  if (classe.qualificador?.includes("|")) {
    return { tipo: "QUALIFICADOR", opcoes: classe.qualificador.split("|").map((q) => q.trim()) };
  }
  return null;
}

/** The noun the applicability rules read: the chosen one in umbrella classes. */
export function substantivo(classe: ClassePdm, subtipo: string | null): string | null {
  return subtipos(classe)?.tipo === "SUBSTANTIVO" ? subtipo : classe.substantivo;
}

/** Item name (rule 1: SUBSTANTIVO QUALIFICADOR), resolved with the chosen subtype. */
export function nomeItem(classe: ClassePdm, subtipo: string | null): string | null {
  const s = subtipos(classe);
  if (!s) return [classe.substantivo, classe.qualificador].filter(Boolean).join(" ");
  if (!subtipo) return null;
  return s.tipo === "SUBSTANTIVO" ? subtipo : `${classe.substantivo} ${subtipo}`;
}

/** Display name for search results and headers. */
export function rotuloClasse(classe: ClassePdm): string {
  if (classe.id === "PDM110") return "SOBRESSALENTE";
  if (classe.id === "PDM050") return "CONEXAO DE TUBULACAO";
  if (classe.qualificador?.includes("|")) return classe.substantivo;
  return [classe.substantivo, classe.qualificador].filter(Boolean).join(" ");
}

export interface AtributoEstado extends EstadoAplicabilidade {
  atributo: AtributoPdm;
}

export function atributosComEstado(classe: ClassePdm, valores: ValoresAtributos, subtipo: string | null): AtributoEstado[] {
  const sub = substantivo(classe, subtipo);
  return [...classe.atributos]
    .sort((a, b) => a.ordem - b.ordem)
    .map((atributo) => ({ atributo, ...avaliarAtributo(classe.id, atributo, valores, sub) }));
}

/** Required attributes still empty for this item. */
export function obrigatoriosPendentes(classe: ClassePdm, valores: ValoresAtributos, subtipo: string | null): AtributoPdm[] {
  return atributosComEstado(classe, valores, subtipo)
    .filter((e) => e.exigido && !valores[e.atributo.nome])
    .map((e) => e.atributo);
}

/** Attributes that decide identity (PDM rule 10), as the cadastro-service DECIDE step reads them. */
export function atributosDecisivos(classe: ClassePdm, valores: ValoresAtributos, subtipo: string | null): string[] {
  if (classe.porReferencia) return ["FABRICANTE", "REFERENCIA FABRICANTE"];
  return atributosComEstado(classe, valores, subtipo)
    .filter((e) => e.exigido)
    .map((e) => e.atributo.nome);
}
