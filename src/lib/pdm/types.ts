/** PDM (Padrão Descritivo de Materiais) as delivered in the challenge workbook. */

export interface FonteRegistro {
  arquivo: string;
  aba: string;
  linha: number;
}

export interface AtributoPdm {
  nome: string;
  ordem: number;
  obrigatorio: boolean;
  /** QUANDO_SE_APLICA column: "sempre", "somente X e Y", "todas, exceto X", ... */
  quando: string;
  formato: string;
  /** VALORES_PERMITIDOS; empty for free-format attributes. */
  valores: string[];
}

export interface NcmOpcao {
  ncm: string;
  regra: string;
}

export interface ClassePdm {
  id: string;
  substantivo: string;
  qualificador: string | null;
  grupo: string;
  grupoDescricao: string | null;
  unidade: string;
  unidadeDescricao: string | null;
  /** NCM of the class when it is unique; null when it depends on subtype or attributes. */
  ncm: string | null;
  ncmOpcoes: NcmOpcao[];
  criterio: string;
  /** Reference classes (filters, spares): identity is manufacturer + part number. */
  porReferencia: boolean;
  /** Umbrella classes (PDM050, PDM110) list their nouns here. */
  substantivos: string[];
  atributos: AtributoPdm[];
  fonte: FonteRegistro;
}

export interface Pdm {
  classes: ClassePdm[];
  regras: string[];
}

/** Values typed or picked in the form, keyed by attribute name. */
export type ValoresAtributos = Record<string, string>;
