/**
 * Mock of the class search the busca-service (worker-service, Yuri) will serve semantically.
 *
 * Here it is lexical with prefixes, singular/plural stems and the abbreviations found in the real
 * requests ("rol", "valv", "paraf"), scored over the PDM itself: class name, umbrella nouns, group,
 * attribute names and allowed values. Weights favour the class name, so "luva de raspa" finds the
 * EPI glove before the pipe fitting "LUVA".
 */

import { rotuloClasse } from "@/lib/pdm/classe";
import { tokens } from "@/lib/pdm/normaliza";
import type { ClassePdm } from "@/lib/pdm/types";
import type { ClasseSugestao } from "@/lib/api/tipos";

const VAZIAS = new Set([
  "DE", "DA", "DO", "DAS", "DOS", "PARA", "PRA", "P/", "COM", "E", "EM", "A", "O", "UM", "UMA",
  "PRECISO", "PRECISAMOS", "CADASTRAR", "FAVOR", "ITEM", "NOVO", "TIPO",
]);

// Abbreviations seen in 02_pedidos_cadastro and in the legacy descriptions of the base.
const ABREVIACOES: Record<string, string> = {
  ROL: "ROLAMENTO",
  ESF: "ESFERAS",
  VALV: "VALVULA",
  PARAF: "PARAFUSO",
  ALLEN: "SEXTAVADO INTERNO",
  ORING: "O-RING",
  MANG: "MANGUEIRA",
  RET: "RETENTOR",
  CONEX: "CONEXAO",
};

function raiz(t: string): string {
  return t.length > 4 && t.endsWith("S") ? t.slice(0, -1) : t;
}

function termosConsulta(texto: string): string[] {
  return tokens(texto)
    .flatMap((t) => (ABREVIACOES[t] ?? t).split(" "))
    .filter((t) => !VAZIAS.has(t) && !/^\d+([.,]\d+)?$/.test(t));
}

interface Indice {
  classe: ClassePdm;
  campos: Array<{ termos: Set<string>; peso: number }>;
}

function indexar(classe: ClassePdm): Indice {
  const conj = (textos: string[]) => new Set(textos.flatMap((t) => tokens(t)).map(raiz));
  return {
    classe,
    campos: [
      { termos: conj([rotuloClasse(classe), classe.substantivo, classe.qualificador ?? ""]), peso: 3 },
      { termos: conj(classe.substantivos), peso: 2.5 },
      { termos: conj([classe.grupoDescricao ?? ""]), peso: 1.2 },
      { termos: conj(classe.atributos.flatMap((a) => a.valores)), peso: 0.9 },
      { termos: conj(classe.atributos.map((a) => a.nome)), peso: 0.5 },
    ],
  };
}

function pesoTermo(termo: string, indice: Indice): number {
  const r = raiz(termo);
  let melhor = 0;
  for (const campo of indice.campos) {
    if (campo.termos.has(r)) {
      melhor = Math.max(melhor, campo.peso);
      continue;
    }
    // Prefix match for words typed halfway ("rolam", "sextav"), never shorter than 3 letters.
    if (r.length >= 3) {
      for (const t of campo.termos) {
        if (t.startsWith(r)) {
          melhor = Math.max(melhor, campo.peso * 0.8);
          break;
        }
      }
    }
  }
  return melhor;
}

const cache = new WeakMap<ClassePdm[], Indice[]>();

export function buscarClasses(classes: ClassePdm[], texto: string, limite = 6): ClasseSugestao[] {
  const termos = [...new Set(termosConsulta(texto))];
  if (termos.length === 0) return [];
  let indices = cache.get(classes);
  if (!indices) {
    indices = classes.map(indexar);
    cache.set(classes, indices);
  }
  return indices
    .map((indice) => {
      const pesos = termos.map((t) => pesoTermo(t, indice));
      const casados = termos.filter((_, i) => pesos[i]! > 0);
      const similaridade = Math.min(1, pesos.reduce((s, p) => s + p, 0) / (3 * termos.length));
      return { classe: indice.classe, similaridade, termos: casados };
    })
    .filter((s) => s.similaridade >= 0.12)
    .sort((a, b) => b.similaridade - a.similaridade || a.classe.id.localeCompare(b.classe.id))
    .slice(0, limite);
}
