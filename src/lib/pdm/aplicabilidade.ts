/**
 * QUANDO_SE_APLICA (PDM rule 7): some attributes apply only to certain item types.
 *
 * Mirrors the hand-written table of the cadastro-service (src/cadastro/validacao/aplicabilidade.py)
 * so the form and the deterministic validation agree. A condition is "pendente" until the value it
 * depends on is chosen; an unknown row never blocks (optional, like the service does).
 */

import { semAcento } from "@/lib/pdm/normaliza";
import type { AtributoPdm, ValoresAtributos } from "@/lib/pdm/types";

export type Aplicabilidade = "aplica" | "nao_aplica" | "pendente" | "opcional";

interface Contexto {
  valores: ValoresAtributos;
  substantivo: string | null;
}

/** true / false, or null when the value it depends on is still empty. */
type Condicao = (c: Contexto) => boolean | null;

interface Regra {
  texto: string;
  /** Attribute (or "SUBSTANTIVO") the user must fill first; shown as "depende de ...". */
  depende: string;
  condicao: Condicao;
}

const subEm = (...nomes: string[]): Condicao => (c) => (c.substantivo ? nomes.includes(c.substantivo) : null);
const subComeca = (prefixo: string, negar = false): Condicao => (c) =>
  c.substantivo ? c.substantivo.startsWith(prefixo) !== negar : null;
const attrEm = (atributo: string, valores: string[], negar = false): Condicao => (c) => {
  const v = c.valores[atributo];
  return v ? valores.includes(v) !== negar : null;
};
const attrContem = (atributo: string, ...trechos: string[]): Condicao => (c) => {
  const v = c.valores[atributo];
  return v ? trechos.some((t) => v.includes(t)) : null;
};
const attrNumero = (atributo: string, numero: number): Condicao => (c) => {
  const v = c.valores[atributo];
  return v ? v.replace(/\D/g, "") === String(numero) : null;
};

const REGRAS: Record<string, Regra> = {
  "PDM050/TIPO": { texto: "somente FLANGE", depende: "SUBSTANTIVO", condicao: subComeca("FLANGE") },
  "PDM050/FACE": { texto: "somente FLANGE", depende: "SUBSTANTIVO", condicao: subComeca("FLANGE") },
  "PDM050/DIAMETRO REDUZIDO": {
    texto: "somente TE REDUCAO, LUVA REDUCAO e BUCHA REDUCAO",
    depende: "SUBSTANTIVO",
    condicao: subEm("TE REDUCAO", "LUVA REDUCAO", "BUCHA REDUCAO"),
  },
  "PDM050/CLASSE PRESSAO": {
    texto: "todas, exceto conexões para solda de topo (BW)",
    depende: "CONEXAO",
    condicao: attrEm("CONEXAO", ["SOLDA TOPO BW"], true),
  },
  "PDM050/SCHEDULE": {
    texto: "somente conexões para solda de topo (BW)",
    depende: "CONEXAO",
    condicao: attrEm("CONEXAO", ["SOLDA TOPO BW"]),
  },
  "PDM050/CONEXAO": { texto: "todas, exceto FLANGE", depende: "SUBSTANTIVO", condicao: subComeca("FLANGE", true) },
  "PDM060/COR": {
    texto: "somente cabos de 1 condutor",
    depende: "NUMERO CONDUTORES",
    condicao: attrNumero("NUMERO CONDUTORES", 1),
  },
  "PDM061/FURO": {
    texto: "somente terminais de OLHAL e FORQUILHA",
    depende: "TIPO",
    condicao: attrContem("TIPO", "OLHAL", "FORQUILHA"),
  },
  "PDM062/CORRENTE NOMINAL": {
    texto: "somente MINIDISJUNTOR DIN e CAIXA MOLDADA",
    depende: "TIPO",
    condicao: attrEm("TIPO", ["MINIDISJUNTOR DIN", "CAIXA MOLDADA"]),
  },
  "PDM062/CAPACIDADE INTERRUPCAO": {
    texto: "somente MINIDISJUNTOR DIN e CAIXA MOLDADA",
    depende: "TIPO",
    condicao: attrEm("TIPO", ["MINIDISJUNTOR DIN", "CAIXA MOLDADA"]),
  },
  "PDM062/FAIXA AJUSTE": { texto: "somente disjuntor MOTOR", depende: "TIPO", condicao: attrEm("TIPO", ["MOTOR"]) },
  "PDM062/CURVA": { texto: "somente MINIDISJUNTOR DIN", depende: "TIPO", condicao: attrEm("TIPO", ["MINIDISJUNTOR DIN"]) },
  "PDM070/CANO": { texto: "somente VAQUETA e RASPA", depende: "MATERIAL", condicao: attrContem("MATERIAL", "VAQUETA", "RASPA") },
  "PDM081/ESPESSURA": { texto: "somente CORTE e DESBASTE", depende: "TIPO", condicao: attrEm("TIPO", ["CORTE", "DESBASTE"]) },
  "PDM081/GRAO": { texto: "somente FLAP", depende: "TIPO", condicao: attrEm("TIPO", ["FLAP"]) },
};

function chave(texto: string): string {
  return semAcento(texto).toLowerCase().split(/\s+/).filter(Boolean).join(" ");
}

export interface EstadoAplicabilidade {
  estado: Aplicabilidade;
  /** Required for this item: decisive in DECIDE and blocking in the quality gate. */
  exigido: boolean;
  depende: string | null;
}

export function avaliarAtributo(
  idPdm: string,
  atributo: AtributoPdm,
  valores: ValoresAtributos,
  substantivo: string | null,
): EstadoAplicabilidade {
  const quando = chave(atributo.quando);
  if (quando === "" || quando === "sempre") return { estado: "aplica", exigido: atributo.obrigatorio, depende: null };
  if (quando === "quando informado pelo fabricante") return { estado: "opcional", exigido: false, depende: null };
  const regra = REGRAS[`${idPdm}/${atributo.nome}`];
  if (!regra || chave(regra.texto) !== quando) return { estado: "opcional", exigido: false, depende: null };
  const aplica = regra.condicao({ valores, substantivo });
  if (aplica === null) return { estado: "pendente", exigido: false, depende: regra.depende };
  return { estado: aplica ? "aplica" : "nao_aplica", exigido: aplica && atributo.obrigatorio, depende: regra.depende };
}
