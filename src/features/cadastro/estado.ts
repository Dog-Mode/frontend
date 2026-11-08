/**
 * State of the individual registration screen: a reducer plus pure derivations, so the rules
 * (what blocks the duplicate check, what blocks the write) are testable without rendering.
 */

import type {
  Anexo,
  Cadastrado,
  CodigoUsado,
  Especificacao,
  MaterialBase,
  ProgressoBusca,
  ResultadoDuplicidade,
  Urgencia,
} from "@/lib/api/tipos";
import { atributosComEstado, nomeItem, obrigatoriosPendentes, subtipos, type AtributoEstado } from "@/lib/pdm/classe";
import { descricaoCurta, descricaoLonga, type DescricaoCurta } from "@/lib/pdm/descricao";
import { conferirFormato } from "@/lib/pdm/formato";
import { derivarNcm, type NcmDerivado } from "@/lib/pdm/ncm";
import { normalizar } from "@/lib/pdm/normaliza";
import type { ClassePdm, ValoresAtributos } from "@/lib/pdm/types";

export interface DadosSolicitacao {
  centro: string;
  area: string;
  urgencia: Urgencia | "";
  justificativa: string;
  anexo: Anexo | null;
}

export type Checagem =
  | { fase: "ocioso" }
  | { fase: "buscando"; chave: string; progresso: ProgressoBusca | null }
  | { fase: "resultado"; chave: string; resultado: ResultadoDuplicidade }
  | { fase: "erro"; chave: string; codigo: string; mensagem: string };

export type Desfecho =
  | { tipo: "cadastrado"; dados: Cadastrado }
  | { tipo: "codigo_usado"; dados: CodigoUsado; material: MaterialBase };

export interface EstadoCadastro {
  solicitacao: DadosSolicitacao;
  classe: ClassePdm | null;
  subtipo: string | null;
  /** Values exactly as typed or picked; the normalized form is derived, never stored over them. */
  originais: Record<string, string>;
  fabricante: string;
  referencia: string;
  checagem: Checagem;
  desfecho: Desfecho | null;
}

export const ESTADO_INICIAL: EstadoCadastro = {
  solicitacao: { centro: "", area: "", urgencia: "", justificativa: "", anexo: null },
  classe: null,
  subtipo: null,
  originais: {},
  fabricante: "",
  referencia: "",
  checagem: { fase: "ocioso" },
  desfecho: null,
};

export type Acao =
  | { tipo: "solicitacao"; campo: keyof DadosSolicitacao; valor: DadosSolicitacao[keyof DadosSolicitacao] }
  | { tipo: "classe"; classe: ClassePdm | null }
  | { tipo: "subtipo"; subtipo: string | null }
  | { tipo: "atributo"; nome: string; valor: string }
  | { tipo: "complemento"; campo: "fabricante" | "referencia"; valor: string }
  | { tipo: "checagem_inicio"; chave: string }
  | { tipo: "checagem_progresso"; chave: string; progresso: ProgressoBusca }
  | { tipo: "checagem_fim"; chave: string; resultado: ResultadoDuplicidade }
  | { tipo: "checagem_erro"; chave: string; codigo: string; mensagem: string }
  | { tipo: "desfecho"; desfecho: Desfecho }
  | { tipo: "recomecar" };

export function reducer(estado: EstadoCadastro, acao: Acao): EstadoCadastro {
  switch (acao.tipo) {
    case "solicitacao":
      return { ...estado, solicitacao: { ...estado.solicitacao, [acao.campo]: acao.valor } };
    case "classe":
      // A new class means a new schema: values of the old one would not mean the same thing.
      return { ...estado, classe: acao.classe, subtipo: null, originais: {}, checagem: { fase: "ocioso" } };
    case "subtipo":
      return { ...estado, subtipo: acao.subtipo, checagem: { fase: "ocioso" } };
    case "atributo": {
      const originais = { ...estado.originais };
      if (acao.valor) originais[acao.nome] = acao.valor;
      else delete originais[acao.nome];
      return { ...estado, originais, checagem: { fase: "ocioso" } };
    }
    case "complemento":
      return { ...estado, [acao.campo]: acao.valor, checagem: { fase: "ocioso" } };
    case "checagem_inicio":
      return { ...estado, checagem: { fase: "buscando", chave: acao.chave, progresso: null } };
    case "checagem_progresso":
      if (estado.checagem.fase !== "buscando" || estado.checagem.chave !== acao.chave) return estado;
      return { ...estado, checagem: { ...estado.checagem, progresso: acao.progresso } };
    case "checagem_fim":
      if (estado.checagem.fase !== "buscando" || estado.checagem.chave !== acao.chave) return estado;
      return { ...estado, checagem: { fase: "resultado", chave: acao.chave, resultado: acao.resultado } };
    case "checagem_erro":
      if (estado.checagem.fase !== "buscando" || estado.checagem.chave !== acao.chave) return estado;
      return { ...estado, checagem: { fase: "erro", chave: acao.chave, codigo: acao.codigo, mensagem: acao.mensagem } };
    case "desfecho":
      return { ...estado, desfecho: acao.desfecho };
    case "recomecar":
      return { ...ESTADO_INICIAL, solicitacao: estado.solicitacao };
  }
}

// ── Derivations ─────────────────────────────────────────────────────────────

export interface AtributoTela extends AtributoEstado {
  original: string;
  valor: string;
  transformacoes: string[];
  erroFormato: string | null;
}

export interface Derivado {
  atributos: AtributoTela[];
  valores: ValoresAtributos;
  pendentes: string[];
  errosFormato: string[];
  precisaSubtipo: boolean;
  curta: DescricaoCurta | null;
  longa: string;
  ncm: NcmDerivado | null;
  especificacao: Especificacao | null;
  /** Identity of the specification: a result is valid only for the key it was computed for. */
  chave: string;
  prontoParaChecar: boolean;
  solicitacaoCompleta: boolean;
  completude: { feitos: number; total: number };
}

function camposSolicitacao(s: DadosSolicitacao): Array<[string, boolean]> {
  return [
    ["Centro solicitante", Boolean(s.centro)],
    ["Área solicitante", Boolean(s.area)],
    ["Urgência", Boolean(s.urgencia)],
    ["Justificativa", s.justificativa.trim().length >= 10],
  ];
}

export function derivar(e: EstadoCadastro): Derivado {
  const solicitacao = camposSolicitacao(e.solicitacao);
  const solicitacaoCompleta = solicitacao.every(([, ok]) => ok);
  const vazio: Derivado = {
    atributos: [],
    valores: {},
    pendentes: [],
    errosFormato: [],
    precisaSubtipo: false,
    curta: null,
    longa: "",
    ncm: null,
    especificacao: null,
    chave: "",
    prontoParaChecar: false,
    solicitacaoCompleta,
    completude: { feitos: solicitacao.filter(([, ok]) => ok).length, total: solicitacao.length + 1 },
  };
  const classe = e.classe;
  if (!classe) return vazio;

  const valores: ValoresAtributos = {};
  const normalizados = new Map<string, ReturnType<typeof normalizar>>();
  for (const [nome, original] of Object.entries(e.originais)) {
    const n = normalizar(original);
    normalizados.set(nome, n);
    if (n.valor) valores[nome] = n.valor;
  }
  const atributos: AtributoTela[] = atributosComEstado(classe, valores, e.subtipo).map((a) => {
    const n = normalizados.get(a.atributo.nome);
    const valor = n?.valor ?? "";
    const formato = conferirFormato(a.atributo, valor);
    return {
      ...a,
      original: e.originais[a.atributo.nome] ?? "",
      valor,
      transformacoes: n?.transformacoes ?? [],
      erroFormato: formato.ok ? null : formato.exemplo ? `Fora do formato do PDM. Exemplo: ${formato.exemplo}` : "Valor fora da lista do PDM",
    };
  });
  // Values of attributes that no longer apply stay typed but leave the description and the check.
  const aplicaveis = Object.fromEntries(
    atributos.filter((a) => a.estado !== "nao_aplica" && a.valor).map((a) => [a.atributo.nome, a.valor]),
  );
  const sub = subtipos(classe);
  const precisaSubtipo = Boolean(sub) && !e.subtipo;
  const pendentes = obrigatoriosPendentes(classe, aplicaveis, e.subtipo).map((a) => a.nome);
  const errosFormato = atributos.filter((a) => a.estado !== "nao_aplica" && a.valor && a.erroFormato).map((a) => a.atributo.nome);
  const curta = descricaoCurta(classe, aplicaveis, e.subtipo);
  const longa = descricaoLonga(classe, aplicaveis, e.subtipo);
  const ncm = derivarNcm(classe, aplicaveis, e.subtipo);
  const fabricante = classe.porReferencia ? (aplicaveis.FABRICANTE ?? null) : normalizar(e.fabricante).valor || null;
  const referencia = classe.porReferencia
    ? (aplicaveis["REFERENCIA FABRICANTE"] ?? null)
    : normalizar(e.referencia).valor || null;
  const prontoParaChecar = !precisaSubtipo && pendentes.length === 0 && errosFormato.length === 0 && Boolean(nomeItem(classe, e.subtipo));
  const especificacao: Especificacao = {
    classe,
    subtipo: e.subtipo,
    valores: aplicaveis,
    fabricante,
    referenciaFabricante: referencia,
    descricaoCurta: curta.texto,
    descricaoLonga: longa,
    unidade: classe.unidade,
    grupo: classe.grupo,
    ncm: ncm.estado === "derivado" ? ncm.ncm : null,
  };
  const exigidos = atributos.filter((a) => a.exigido);
  const feitosAtributos = exigidos.filter((a) => a.valor && !a.erroFormato).length;
  return {
    atributos,
    valores: aplicaveis,
    pendentes,
    errosFormato,
    precisaSubtipo,
    curta,
    longa,
    ncm,
    especificacao,
    chave: JSON.stringify([classe.id, e.subtipo, aplicaveis, fabricante, referencia]),
    prontoParaChecar,
    solicitacaoCompleta,
    completude: {
      feitos: solicitacao.filter(([, ok]) => ok).length + 1 + (sub && e.subtipo ? 1 : 0) + feitosAtributos,
      total: solicitacao.length + 1 + (sub ? 1 : 0) + exigidos.length,
    },
  };
}

export function itensSolicitacao(s: DadosSolicitacao): Array<[string, boolean]> {
  return camposSolicitacao(s);
}
