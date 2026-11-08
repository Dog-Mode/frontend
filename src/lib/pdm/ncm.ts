/**
 * NCM derived from the PDM (rule 12, sheet NCM_REFERENCIA).
 *
 * The product proposes; the fiscal decides (briefing, "NCM"). When the class has one NCM it is
 * derived directly. When the sheet ties the NCM to a subtype or an attribute, the mapping below
 * transcribes that rule by hand, citing it; when the rule needs data the form does not have
 * (belt circumference, pipe-fitting geometry), the NCM stays "aguardando fiscal" with the candidates.
 */

import type { ClassePdm, ValoresAtributos } from "@/lib/pdm/types";

export type NcmDerivado =
  | { estado: "derivado"; ncm: string; regra: string }
  | { estado: "pendente_atributo"; atributo: string; candidatos: string[]; regra: string }
  | { estado: "fiscal"; candidatos: string[]; regra: string };

type Regra = (valores: ValoresAtributos, subtipo: string | null) => string | null;

const inclui = (v: string | undefined | null, ...termos: string[]) => !!v && termos.some((t) => v.includes(t));

// Each entry transcribes the REGRA text of NCM_REFERENCIA for that class (see pdm.json, ncmOpcoes).
const REGRAS: Record<string, { atributo: string; regra: Regra }> = {
  PDM012: {
    atributo: "MATERIAL",
    regra: (v) => {
      if (v.MATERIAL === "PVC") return "3917.39.00";
      if (!v.MATERIAL || !v.REFORCO) return null;
      return v.REFORCO.includes("ESPIRAL") ? "4009.41.00" : "4009.31.00";
    },
  },
  PDM014: {
    atributo: "MATERIAL",
    regra: (v) => (inclui(v.MATERIAL, "BORRACHA") ? "4009.41.00" : inclui(v.MATERIAL, "PVC") ? "3917.39.00" : null),
  },
  PDM034: {
    atributo: "MATERIAL",
    regra: (v) => (inclui(v.MATERIAL, "PTFE") ? "3926.90.90" : inclui(v.MATERIAL, "EPDM", "NBR") ? "4016.93.00" : null),
  },
  PDM051: {
    atributo: "MATERIAL",
    regra: (v) => {
      if (inclui(v.MATERIAL, "API 5L")) return "7304.19.00";
      if (inclui(v.MATERIAL, "NBR 5580")) return "7306.30.00";
      if (inclui(v.MATERIAL, "A312")) return "7306.40.00";
      if (inclui(v.MATERIAL, "A106")) {
        const dn = v["DIAMETRO NOMINAL"];
        if (!dn) return null;
        return dn === "10POL" || dn === "12POL" ? "7304.39.90" : "7304.39.10";
      }
      return null;
    },
  },
  PDM070: {
    atributo: "MATERIAL",
    regra: (v) => {
      if (inclui(v.MATERIAL, "VAQUETA", "RASPA")) return "4203.29.00";
      if (inclui(v.MATERIAL, "LATEX", "NITRILICA")) return "4015.19.00";
      if (inclui(v.MATERIAL, "MALHA REVESTIDA")) return "6116.10.00";
      return null;
    },
  },
  PDM071: {
    atributo: "BIQUEIRA",
    regra: (v) => (v.BIQUEIRA === "ACO" ? "6403.40.00" : v.BIQUEIRA === "COMPOSITE" ? "6403.99.90" : null),
  },
  PDM081: {
    atributo: "TIPO",
    regra: (v) => (v.TIPO === "FLAP" ? "6805.10.00" : v.TIPO === "CORTE" || v.TIPO === "DESBASTE" ? "6804.22.11" : null),
  },
  PDM100: {
    atributo: "SUBTIPO",
    regra: (_v, s) => {
      if (!s) return null;
      if (s === "SEPARADOR AR/OLEO") return "8421.39.90";
      if (s === "AR") return "8421.31.00";
      if (s === "HIDRAULICO") return "8421.29.90";
      if (s === "OLEO LUBRIFICANTE" || s === "COMBUSTIVEL") return "8421.23.00";
      return null;
    },
  },
  PDM110: {
    atributo: "APLICACAO",
    regra: (v, s) => {
      if (s === "PASTILHA FREIO") return "8708.30.11";
      if (s === "DISCO FREIO") return "8708.30.90";
      return v.APLICACAO ?? null;
    },
  },
};

// PDM110: "segue o equipamento de aplicação" — one row per equipment in NCM_REFERENCIA.
const PDM110_POR_EQUIPAMENTO: Record<string, string> = {
  "BRITADOR CONICO": "8474.90.00",
  "BRITADOR MANDIBULA": "8474.90.00",
  "PENEIRA VIBRATORIA": "8474.90.00",
  "MOINHO BOLAS": "8474.90.00",
  "BOMBA CENTRIFUGA": "8413.91.90",
  "BOMBA POLPA": "8413.91.90",
  "CORREIA TRANSPORTADORA": "8431.39.00",
  "ESCAVADEIRA HIDRAULICA": "8431.49.29",
  "CAMINHAO FORA DE ESTRADA": "8708.99.90",
  PERFURATRIZ: "8431.43.90",
  COMPRESSOR: "8414.90.39",
  REDUTOR: "8483.90.00",
  "TURBINA HIDRAULICA": "8410.90.00",
};

export function derivarNcm(classe: ClassePdm, valores: ValoresAtributos, subtipo: string | null): NcmDerivado {
  const regraTexto = classe.ncmOpcoes[0]?.regra ?? "";
  if (classe.ncm) return { estado: "derivado", ncm: classe.ncm, regra: regraTexto || "único para a classe" };
  const candidatos = [...new Set(classe.ncmOpcoes.map((o) => o.ncm))];
  const entrada = REGRAS[classe.id];
  if (!entrada) return { estado: "fiscal", candidatos, regra: regraTexto };
  let ncm = entrada.regra(valores, subtipo);
  if (classe.id === "PDM110" && ncm && !ncm.includes(".")) ncm = PDM110_POR_EQUIPAMENTO[ncm] ?? null;
  if (ncm) return { estado: "derivado", ncm, regra: regraTexto };
  return { estado: "pendente_atributo", atributo: entrada.atributo, candidatos, regra: regraTexto };
}
