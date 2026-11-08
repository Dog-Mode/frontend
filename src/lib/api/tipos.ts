/**
 * Types the screens work with. Both adapters (mock and the cadastro-service API) return these, so a
 * screen never knows which one is behind it. Field names follow the materials base columns.
 */

import type { ClassePdm, Pdm, ValoresAtributos } from "@/lib/pdm/types";

export type Origem = "formulario" | "pedido" | "pdm" | "sistema" | "base" | "catalogo" | "identidade";

export type Urgencia = "NORMAL" | "ALTA" | "EMERGENCIAL";

export interface Anexo {
  nome: string;
  tipo: "FICHA TECNICA" | "CATALOGO FORNECEDOR";
  /** Text content when the file is a plain-text sheet; binary files keep only their name. */
  conteudo: string | null;
}

export interface Solicitacao {
  centro: string;
  area: string;
  urgencia: Urgencia;
  justificativa: string;
  anexo: Anexo | null;
}

/** What the form knows about the material once a class is chosen. */
export interface Especificacao {
  classe: ClassePdm;
  subtipo: string | null;
  valores: ValoresAtributos;
  fabricante: string | null;
  referenciaFabricante: string | null;
  descricaoCurta: string;
  descricaoLonga: string;
  unidade: string;
  grupo: string;
  /** Null while the NCM waits for an attribute or for the fiscal. */
  ncm: string | null;
}

export interface ClasseSugestao {
  /** Raw retrieval relevance, never a probability. Present for API search. */
  score?: number;
  metodo?: "textual" | "semantic" | "id";
  classe: ClassePdm;
  /** 0–1. Shown as a percentage next to a bar, never as the only cue. */
  similaridade: number;
  /** Which words matched, to explain the ranking. */
  termos: string[];
}

/** One row of the materials base (the 15 columns of the data dictionary). */
export interface MaterialBase {
  CODIGO_MATERIAL: string;
  DESCRICAO_CURTA: string | null;
  DESCRICAO_LONGA: string | null;
  UNIDADE_MEDIDA: string | null;
  NCM: string | null;
  GRUPO_MERCADORIA: string | null;
  FABRICANTE: string | null;
  REFERENCIA_FABRICANTE: string | null;
  CENTRO: string | null;
  STATUS: string | null;
  DATA_CRIACAO: string | null;
  USUARIO_CRIACAO: string | null;
  ESTOQUE_ATUAL: string | null;
}

export type ColunaBase = keyof MaterialBase;

/** Same vocabulary as the cadastro-service DECIDE step (IGUAL, DIFERENTE, AUSENTE_NO_CANDIDATO, PROPOSTO). */
export type Relacao = "igual" | "diverge" | "ausente_candidato" | "proposto";

export type Julgamento = "MESMO" | "DIFERENTE" | "INSUFICIENTE";

export interface LinhaComparacao {
  atributo: string;
  pedido: string | null;
  candidato: string | null;
  relacao: Relacao;
  decisivo: boolean;
  /** Why two different strings count as equal (e.g. same bearing series), shown with the row. */
  nota?: string;
}

export interface Candidato {
  material: MaterialBase;
  idPdm: string | null;
  /** Search score, 0–1: it orders candidates and never proves identity. */
  score: number;
  julgamento: Julgamento;
  motivo: string;
  comparacao: LinhaComparacao[];
  /** Records marked as real products in the challenge (the last 15 rows of the base). */
  registroReal: boolean;
}

interface ResultadoBase {
  /** Opaque id of this check (the cadastro-service request id in API mode). */
  checagem: string;
  consultados: number;
  motivo: string;
  /** Similar records separated by a decisive difference, shown so the user sees why. */
  descartados: Candidato[];
}

export type ResultadoDuplicidade =
  | (ResultadoBase & { tipo: "JA_EXISTE"; candidato: Candidato })
  | (ResultadoBase & { tipo: "POSSIVEL_DUPLICATA"; candidatos: Candidato[] })
  | (ResultadoBase & { tipo: "SEM_DUPLICATA" });

export interface ProgressoBusca {
  consultados: number;
  total: number;
  candidatos: number;
  /** Mock walks base records of the class; the API reports pipeline steps of the request. */
  unidade: "registros" | "etapas";
  /** Class or step being processed, for the progress line. */
  rotulo: string;
}

export interface CelulaRegistro {
  valor: string | null;
  origem: Origem;
  regra: string;
}

export type RegistroCadastrado = Record<ColunaBase, CelulaRegistro>;

export interface Cadastrado {
  registro: RegistroCadastrado;
  /** Decision trail: what was compared and who decided. */
  decisao: {
    saida: "CADASTRADO";
    justificativa: string | null;
    codigoComparado: string | null;
    responsavel: string;
    registradoEm: string;
  };
}

export interface CodigoUsado {
  codigo: string;
  responsavel: string;
  registradoEm: string;
  justificativa: string | null;
}

export interface DiferenteDe {
  codigo: string;
  justificativa: string;
}

export interface PortaPdm {
  carregar(): Promise<Pdm>;
}

export interface PortaBuscaClasses {
  buscar(texto: string, sinal?: AbortSignal): Promise<ClasseSugestao[]>;
}

export interface PortaCadastro {
  checarDuplicidade(
    especificacao: Especificacao,
    solicitacao: Solicitacao,
    aoProgredir: (p: ProgressoBusca) => void,
    sinal?: AbortSignal,
  ): Promise<ResultadoDuplicidade>;
  cadastrar(
    checagem: string,
    especificacao: Especificacao,
    solicitacao: Solicitacao,
    diferenteDe: DiferenteDe | null,
  ): Promise<Cadastrado>;
  usarCodigo(checagem: string, codigo: string, justificativa: string | null): Promise<CodigoUsado>;
}

// ── Batch ───────────────────────────────────────────────────────────────────

/** One request row of the spreadsheet (02_pedidos_cadastro layout). */
export interface LinhaPlanilha {
  linha: number;
  id: string;
  centro: string;
  area: string;
  canal: string;
  urgencia: string;
  texto: string;
  tipoAnexo: string;
  conteudoAnexo: string;
}

export type StatusLote = "CADASTRADO" | "JA_EXISTE" | "POSSIVEL_DUPLICATA" | "FALTA_INFORMACAO" | "FORA_DO_PDM" | "SERVICO";

export interface ResultadoLinha {
  linha: LinhaPlanilha;
  status: StatusLote;
  classe: ClassePdm | null;
  subtipo: string | null;
  /** Attribute values read from the text and the attachment (normalized). */
  valores: ValoresAtributos;
  /** Required attributes still missing (FALTA_INFORMACAO). */
  pendentes: string[];
  /** Question, code or reason shown in the "Resultado" column. */
  mensagem: string;
  checagem: ResultadoDuplicidade | null;
  especificacao: Especificacao | null;
  /** Code written or reused, when there is one. */
  codigo: string | null;
  /** FORA_DO_PDM family key; the screen counts repeats in the batch (notebook 4×, cadeira 4×). */
  familia: string | null;
  /** Set when the user resolved the row in the side panel. */
  resolucao: string | null;
}

export interface PortaLote {
  /** Runs one row through the registration pipeline; `complemento` answers a FALTA_INFORMACAO. */
  processar(linha: LinhaPlanilha, complemento: ValoresAtributos | null, sinal?: AbortSignal): Promise<ResultadoLinha>;
  /** The 520 requests of the challenge, as a ready-made sheet (mock mode only). */
  exemplo(): Promise<LinhaPlanilha[]> | null;
}

export interface Portas {
  testePdmLocal?: boolean;
  modo: "mock" | "api";
  pdm: PortaPdm;
  buscaClasses: PortaBuscaClasses;
  cadastro: PortaCadastro;
  lote: PortaLote;
}

/** Error with a message safe to show to the user; never carries a raw exception text. */
export class ErroPorta extends Error {
  constructor(
    public readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroPorta";
  }
}
