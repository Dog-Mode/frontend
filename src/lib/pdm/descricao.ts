/**
 * Standard descriptions built from the PDM (rules 1, 2, 7, 8, 9).
 *
 * Long: "SUBSTANTIVO QUALIFICADOR; ATRIBUTO: VALOR; ..." in the PDM attribute order, only applicable
 * attributes with a value. Manufacturer and reference stay out of technical classes (rule 8) and are
 * part of the description in reference classes (rule 9), where they already are PDM attributes.
 * Short: the item name followed by the values, up to 40 characters, cut at a word boundary and flagged.
 */

import { atributosComEstado, nomeItem } from "@/lib/pdm/classe";
import type { ClassePdm, ValoresAtributos } from "@/lib/pdm/types";

export const LIMITE_DESCRICAO_CURTA = 40;

export interface SegmentoEspec {
  /** Attribute name, or null for the item-name segment. */
  atributo: string | null;
  valor: string | null;
  obrigatorio: boolean;
  /** Waiting for the value it depends on (QUANDO_SE_APLICA). */
  pendente: boolean;
}

/** Segments of the spec strip: name first, then every applicable attribute, filled or open. */
export function segmentos(classe: ClassePdm, valores: ValoresAtributos, subtipo: string | null): SegmentoEspec[] {
  const nome = nomeItem(classe, subtipo);
  const lista: SegmentoEspec[] = [{ atributo: null, valor: nome, obrigatorio: true, pendente: false }];
  for (const { atributo, estado, exigido } of atributosComEstado(classe, valores, subtipo)) {
    if (estado === "nao_aplica") continue;
    lista.push({
      atributo: atributo.nome,
      valor: valores[atributo.nome] || null,
      obrigatorio: exigido || (estado === "pendente" && atributo.obrigatorio),
      pendente: estado === "pendente",
    });
  }
  return lista;
}

export function descricaoLonga(classe: ClassePdm, valores: ValoresAtributos, subtipo: string | null): string {
  const partes = segmentos(classe, valores, subtipo).filter((s) => s.valor);
  return partes.map((s) => (s.atributo ? `${s.atributo}: ${s.valor}` : s.valor)).join("; ");
}

export interface DescricaoCurta {
  texto: string;
  truncada: boolean;
  /** Full text before the 40-character cut, to show what was left out. */
  completa: string;
}

export function descricaoCurta(classe: ClassePdm, valores: ValoresAtributos, subtipo: string | null): DescricaoCurta {
  const partes = segmentos(classe, valores, subtipo)
    .map((s) => s.valor)
    .filter((v): v is string => Boolean(v));
  const completa = partes.join(" ");
  if (completa.length <= LIMITE_DESCRICAO_CURTA) return { texto: completa, truncada: false, completa };
  const corte = completa.slice(0, LIMITE_DESCRICAO_CURTA + 1);
  const espaco = corte.lastIndexOf(" ");
  const texto = (espaco > 0 ? corte.slice(0, espaco) : completa.slice(0, LIMITE_DESCRICAO_CURTA)).trimEnd();
  return { texto, truncada: true, completa };
}
