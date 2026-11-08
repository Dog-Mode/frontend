/**
 * Format checks for free-format PDM attributes (rules 4–6 of the PDM).
 *
 * The check only reports; it never rewrites the value. "1,25" stays "1,25" and "1/2" never becomes
 * "12" (briefing, "Armadilhas").
 */

import type { AtributoPdm } from "@/lib/pdm/types";

interface Padrao {
  regex: RegExp;
  exemplo: string;
}

const DECIMAL = String.raw`\d+(,\d+)?`;
const POLEGADA = String.raw`(\d+\.\d+\/\d+|\d+\/\d+|\d+)POL`;

// Ordered: the first unit mentioned in the PDM format text wins the example.
const UNIDADES: Array<{ marca: RegExp; padrao: Padrao }> = [
  { marca: /\+ MM2\b/, padrao: { regex: new RegExp(`^${DECIMAL}MM2$`), exemplo: "2,5MM2" } },
  { marca: /\+ MM\b/, padrao: { regex: new RegExp(`^${DECIMAL}MM$`), exemplo: "16,25MM" } },
  { marca: /\+ POL\b/, padrao: { regex: new RegExp(`^${POLEGADA}$`), exemplo: "1.1/4POL" } },
  { marca: /\+ BAR\b/, padrao: { regex: new RegExp(`^${DECIMAL}BAR$`), exemplo: "210BAR" } },
  { marca: /\+ A\b/, padrao: { regex: new RegExp(`^${DECIMAL}A$`), exemplo: "32A" } },
  { marca: /\+ W\b/, padrao: { regex: new RegExp(`^${DECIMAL}W$`), exemplo: "40W" } },
  { marca: /\+ M\b(?!M)/, padrao: { regex: new RegExp(`^${DECIMAL}M$`), exemplo: "6M" } },
];

function padroes(formato: string): Padrao[] {
  const f = formato.toUpperCase();
  const lista = UNIDADES.filter((u) => u.marca.test(f)).map((u) => u.padrao);
  if (/5 D[IÍ]GITOS/.test(f)) lista.push({ regex: /^\d{5}$/, exemplo: "40377" });
  if (/^INTEIRO$/.test(f.trim())) lista.push({ regex: /^\d+$/, exemplo: "3" });
  if (/0- SEGUIDO/.test(f)) lista.push({ regex: new RegExp(`^0-${DECIMAL}BAR$`), exemplo: "0-16BAR" });
  return lista;
}

export interface ResultadoFormato {
  ok: boolean;
  /** Example taken from the PDM format text, shown next to the error. */
  exemplo?: string;
}

/** Check a normalized value against the attribute format; list attributes check membership. */
export function conferirFormato(atributo: AtributoPdm, valor: string): ResultadoFormato {
  if (!valor) return { ok: true };
  if (atributo.valores.length > 0) return { ok: atributo.valores.includes(valor) };
  const lista = padroes(atributo.formato);
  if (lista.length === 0) return { ok: true };
  if (lista.some((p) => p.regex.test(valor))) return { ok: true };
  return { ok: false, exemplo: lista[0]?.exemplo };
}
