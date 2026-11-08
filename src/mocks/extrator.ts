/**
 * Mock only: reads PDM attribute values out of the legacy free-text descriptions of the base.
 *
 * The real system gets attributes from the cadastro-service (Extrai JSON + evidence). The base sample
 * in this mock has only text, so this heuristic recognizes allowed values, a few legacy abbreviations
 * seen in the data and compact notations (M12X50). Anything it cannot read stays absent, and an
 * absent attribute never confirms nor denies identity (briefing, "Identidade").
 */

import { tokens } from "@/lib/pdm/normaliza";
import type { ClassePdm, ValoresAtributos } from "@/lib/pdm/types";

// Legacy abbreviations observed in materiais.json, mapped to the PDM value they unambiguously mean.
// "GALVANIZADO" alone is left out on purpose: it may be hot-dip or electro-zinc (briefing example).
const SINONIMOS: Record<string, Array<[RegExp, string]>> = {
  ACABAMENTO: [
    [/\b(ZINC(ADO)? BRANCO|ZB)\b/, "ZINCADO BRANCO"],
    [/\b(ZINC(ADO)? AMARELO|ZA)\b/, "ZINCADO AMARELO"],
    [/\b(GALV(ANIZADO)? (A )?FOGO|GF)\b/, "GALVANIZADO A FOGO"],
    [/\bOXIDADO\b/, "OXIDADO PRETO"],
    [/\bS\/ACAB(AMENTO)?\b/, "SEM ACABAMENTO"],
  ],
  MATERIAL: [
    [/\b(SS ?304|AISI 304|INOX 304)\b/, "ACO INOX 304"],
    [/\b(SS ?316|AISI 316|INOX 316)\b/, "ACO INOX 316"],
    [/\b(AC|ACO|MAT)? ?CARB(ONO)?\b/, "ACO CARBONO"],
  ],
  ROSCA: [
    [/\b(METRICA FINA|ROSCA FINA)\b/, "METRICA FINA"],
    [/\b(METRICA GROSSA|ROSCA GROSSA|ROSCA MA)\b/, "METRICA GROSSA"],
  ],
  "MATERIAL CORPO": [
    [/\bA182 F316\b|\bF316\b/, "ACO INOX FORJADO A182 F316"],
    [/\bCF8M\b|\bA351\b/, "ACO INOX FUNDIDO A351 CF8M"],
    [/\bA105\b/, "ACO CARBONO FORJADO A105"],
    [/\bWCB\b|\bA216\b/, "ACO CARBONO FUNDIDO A216 WCB"],
  ],
  CONEXAO: [
    [/\bNPT\b/, "ROSCA NPT"],
    [/\bBSP\b/, "ROSCA BSP"],
    [/\bBW\b|SOLDA TOPO/, "SOLDA TOPO BW"],
    [/\bSW\b|SOLDA ENCAIXE/, "SOLDA ENCAIXE SW"],
    [/FLANGES? RF\b/, "FLANGE RF"],
    [/FLANGES? FF\b/, "FLANGE FF"],
  ],
  PASSAGEM: [
    [/\b(PLENA|FULL BORE)\b/, "PLENA"],
    [/\bREDUZIDA\b/, "REDUZIDA"],
  ],
  "VEDACAO SEDE": [
    [/\b(RPTFE|PTFE REFORCADO)\b/, "RPTFE"],
    [/\b(PTFE|TEFLON)\b/, "PTFE"],
    [/\bMETAL-METAL\b/, "METAL-METAL"],
  ],
  ACIONAMENTO: [
    [/\bALAVANCA\b|\bMANOPLA\b/, "ALAVANCA"],
    [/\bPNEUMATICO\b/, "ATUADOR PNEUMATICO"],
    [/\bREDUTOR\b/, "REDUTOR"],
  ],
  VEDACAO: [
    [/\d(-|\s)?(2RSH?|2RS1|2HRS)\b|\dDDU|C-2HRS|VED(ACAO)? BORRACHA|2 VEDACOES BORRACHA|BORRACHA AMBOS/, "BORRACHA AMBOS LADOS"],
    [/\d(-|\s)?(ZZ|2Z)\b|C-2Z|METALICA AMBOS|VED:? ?2Z/, "METALICA AMBOS LADOS"],
    [/\bABERTO\b/, "ABERTO"],
  ],
  FOLGA: [
    [/C3\b/, "C3"],
    [/FOLGA (INTERNA )?NORMAL|\bNORMAL\b/, "NORMAL"],
  ],
};

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function porLista(texto: string, valores: string[]): string | undefined {
  return [...valores]
    .sort((a, b) => b.length - a.length)
    .find((v) => new RegExp(`(^|[^A-Z0-9])${escapar(v)}($|[^A-Z0-9])`).test(texto));
}

function bitolaComprimento(texto: string, valores: ValoresAtributos): void {
  const m = texto.match(/\bM[ -]?(\d{1,2})(?:X(\d+(?:,\d+)?))?\b/);
  if (!m) return;
  const [, diametro, segundo] = m;
  // M12X1,5 is a fine-thread pitch; M12X50 is gauge × length (PDM rule 2, compact notation).
  if (segundo && (segundo.includes(",") || Number(segundo) <= 3)) {
    valores.BITOLA = `M${diametro}X${segundo}`;
  } else {
    valores.BITOLA = `M${diametro}`;
    if (segundo) valores.COMPRIMENTO = `${segundo}MM`;
  }
  const comp = texto.match(/\bCOMP(?:R|RIMENTO)?:? ?(\d+(?:,\d+)?) ?MM\b/);
  if (comp && !valores.COMPRIMENTO) valores.COMPRIMENTO = `${comp[1]}MM`;
}

/** Best-effort PDM attributes of a base record, from its normalized text. */
export function extrairAtributos(classe: ClassePdm, textoBusca: string): ValoresAtributos {
  const texto = tokens(textoBusca).join(" ");
  const valores: ValoresAtributos = {};
  for (const atributo of classe.atributos) {
    const sinonimos = SINONIMOS[atributo.nome];
    const viaLista = atributo.valores.length > 0 ? porLista(texto, atributo.valores) : undefined;
    const viaSinonimo = sinonimos?.find(([re]) => re.test(texto))?.[1];
    const valor = viaLista ?? viaSinonimo;
    if (valor && (atributo.valores.length === 0 || atributo.valores.includes(valor))) valores[atributo.nome] = valor;
  }
  if (classe.atributos.some((a) => a.nome === "BITOLA")) bitolaComprimento(texto, valores);
  if (classe.id === "PDM020") {
    // Keep the reference as written ("6205-2RSH/C3"); comparison reads only its series below.
    const ref = texto.match(/\b(6\d{3}(?:[A-Z0-9/-]*))/);
    if (ref) valores.REFERENCIA = ref[1]!;
  }
  if (classe.atributos.some((a) => a.nome === "DIAMETRO NOMINAL")) {
    const dn = texto.match(/\b(\d+\.\d+\/\d+|\d+\/\d+|\d+) ?(POL|IN|")(?![A-Z])/);
    if (dn) valores["DIAMETRO NOMINAL"] = `${dn[1]}POL`;
  }
  const pressao = texto.match(/\b(\d{3,4}#)|\b(PN \d{2})\b/);
  if (pressao && classe.atributos.some((a) => a.nome === "CLASSE PRESSAO")) {
    const v = pressao[1] ?? pressao[2]!;
    const atributo = classe.atributos.find((a) => a.nome === "CLASSE PRESSAO");
    if (!atributo || atributo.valores.length === 0 || atributo.valores.includes(v)) valores["CLASSE PRESSAO"] = v;
  }
  return valores;
}

/**
 * Comparable form of a value. PDM020 REFERENCIA compares the bearing series only, because the seal
 * and clearance suffixes are their own decisive attributes (VEDACAO, FOLGA) in the PDM.
 */
export function formaComparavel(classe: ClassePdm, atributo: string, valor: string): string {
  if (classe.id === "PDM020" && atributo === "REFERENCIA") return valor.match(/^\d{4}/)?.[0] ?? valor;
  return valor;
}
