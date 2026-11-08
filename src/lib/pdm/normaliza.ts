/**
 * Safe normalization (briefing, "Normalização segura"): upper case, no accents, collapsed spaces.
 * It never rewrites digits, hyphens, slashes or suffixes, and the original is always kept by the caller.
 */

export interface Normalizado {
  original: string;
  valor: string;
  /** Human-readable list of the transformations applied, for the evidence trail. */
  transformacoes: string[];
}

export function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function normalizar(original: string): Normalizado {
  const transformacoes: string[] = [];
  let valor = original;
  const aparado = valor.trim().replace(/\s+/g, " ");
  if (aparado !== valor) transformacoes.push("espaços extras removidos");
  valor = aparado;
  const maiusculo = valor.toUpperCase();
  if (maiusculo !== valor) transformacoes.push("maiúsculas (regra 3 do PDM)");
  valor = maiusculo;
  const plano = semAcento(valor).replace(/Ç/g, "C");
  if (plano !== valor) transformacoes.push("sem acento e sem cedilha (regra 3 do PDM)");
  return { original, valor: plano, transformacoes };
}

/** Tokens for search: normalized words without punctuation, keeping alphanumeric codes intact. */
export function tokens(texto: string): string[] {
  return normalizar(texto)
    .valor.replace(/[^A-Z0-9/.,\-# ]/g, " ")
    .split(" ")
    .map((t) => t.replace(/^[.,]+|[.,]+$/g, ""))
    .filter((t) => t.length > 0);
}
