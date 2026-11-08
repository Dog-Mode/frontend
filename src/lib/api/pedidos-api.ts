/** Assisted requests over the existing gateway surface; no component performs network access. */
import { obterToken } from "@/lib/auth/sessao";
import { ErroPorta } from "@/lib/api/tipos";
import { lerErro, lerMaterial, type MaterialApi } from "@/lib/api/respostas-cadastro";

export interface EvidenciaPedido {
  fonte: { tipo: string; documento: string; localizacao: string | null; versao_data: string | null };
  metodo: string;
  valor_original: string | null;
}
export interface AtributoPedido {
  atributo: string;
  valor_normalizado: string | null;
  estado: string;
  obrigatorio: boolean;
  evidencias: EvidenciaPedido[];
}
export interface EspecificacaoPedido {
  id_pdm: string | null;
  descricao_padrao: string | null;
  unidade: string | null;
  ncm: string | null;
  atributos: AtributoPedido[];
}
export interface ComparacaoPedido {
  chave: string;
  julgamento: string;
  motivo: string;
  atributos: Array<{ atributo: string; valor_pedido: string | null; valor_candidato: string | null; resultado: string }>;
}
export interface PedidoAssistido {
  pedido_id: string;
  status: string;
  rodada: number;
  saida: string | null;
  fila: string | null;
  codigo_material: string | null;
  pergunta_pendente: string | null;
  motivo: string | null;
  especificacao: EspecificacaoPedido | null;
  comparacoes: ComparacaoPedido[];
  etapas: Array<{ etapa: string; status: string; rodada: number }>;
}
export interface RevisaoPedido {
  atributos: Array<{ atributo: string; valor: string; fonte_documento?: string }>;
  rejeitar: string[];
  unidade: string;
  ncm: string;
  justificativa: string;
}
export interface PortaPedidos {
  enviar(texto: string, anexo: string, chave: string, sinal?: AbortSignal): Promise<string>;
  obter(id: string, sinal?: AbortSignal): Promise<PedidoAssistido>;
  responder(id: string, resposta: string, naoSei: boolean): Promise<void>;
  resolver(id: string, acao: "USAR_CODIGO" | "TRATAR_COMO_NOVO", codigo: string | null, justificativa: string): Promise<void>;
  cadastrar(id: string, revisao: RevisaoPedido): Promise<MaterialApi>;
}

const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const nullable = (v: unknown): string | null => typeof v === "string" ? v : null;
const STATES = new Set(["confirmado", "nao_informado", "nao_encontrado", "nao_se_aplica", "conflitante", "proposto_aguardando_validacao"]);
const invalid = (): never => { throw new ErroPorta("RESPOSTA_INESPERADA", "O cadastro respondeu em um formato inesperado. Atualize o pedido."); };

export function lerPedidoAssistido(raw: unknown): PedidoAssistido {
  if (!object(raw) || typeof raw.pedido_id !== "string" || typeof raw.status !== "string" ||
      typeof raw.rodada !== "number" || !Array.isArray(raw.etapas)) return invalid();
  if (!Number.isInteger(raw.rodada) || raw.rodada < 1 || !["RECEBIDO", "EM_PROCESSAMENTO", "AGUARDANDO_SOLICITANTE",
    "NA_FILA_CADASTRISTA", "CONCLUIDO", "CANCELADO", "DEVOLVIDO"].includes(raw.status)) return invalid();
  const decision = object(raw.decisao) ? raw.decisao : null;
  const spec = decision && object(decision.especificacao) ? decision.especificacao : null;
  const attrs: AtributoPedido[] = [];
  if (spec) {
    if (!Array.isArray(spec.atributos)) return invalid();
    for (const item of spec.atributos) {
      if (!object(item) || typeof item.atributo !== "string" || typeof item.estado !== "string" ||
          typeof item.obrigatorio !== "boolean" || !Array.isArray(item.evidencias)) return invalid();
      if (!STATES.has(item.estado) || (item.valor_normalizado !== null && typeof item.valor_normalizado !== "string")) return invalid();
      const evidence: EvidenciaPedido[] = [];
      for (const e of item.evidencias) {
        if (!object(e) || !object(e.fonte) || typeof e.fonte.tipo !== "string" ||
            typeof e.fonte.documento !== "string" || typeof e.metodo !== "string") return invalid();
        evidence.push({ fonte: { tipo: e.fonte.tipo, documento: e.fonte.documento,
          localizacao: nullable(e.fonte.localizacao), versao_data: nullable(e.fonte.versao_data) },
          metodo: e.metodo, valor_original: nullable(e.valor_original) });
      }
      attrs.push({ atributo: item.atributo, valor_normalizado: nullable(item.valor_normalizado),
        estado: item.estado, obrigatorio: item.obrigatorio, evidencias: evidence });
    }
  }
  const candidates: ComparacaoPedido[] = [];
  const comparisons = decision && object(decision.comparacoes) ? decision.comparacoes.comparacoes : null;
  if (comparisons !== null && comparisons !== undefined) {
    if (!Array.isArray(comparisons)) return invalid();
    for (const c of comparisons) {
      if (!object(c) || typeof c.chave !== "string" || typeof c.julgamento !== "string" ||
          typeof c.motivo !== "string" || !Array.isArray(c.atributos)) return invalid();
      if (!["MESMO", "DIFERENTE", "INSUFICIENTE"].includes(c.julgamento)) return invalid();
      const values: ComparacaoPedido["atributos"] = [];
      for (const a of c.atributos) {
        if (!object(a) || typeof a.atributo !== "string" || typeof a.resultado !== "string") return invalid();
        if (!["IGUAL", "DIFERENTE", "AUSENTE_NO_CANDIDATO", "PROPOSTO"].includes(a.resultado)) return invalid();
        values.push({ atributo: a.atributo, valor_pedido: nullable(a.valor_pedido),
          valor_candidato: nullable(a.valor_candidato), resultado: a.resultado });
      }
      candidates.push({ chave: c.chave, julgamento: c.julgamento, motivo: c.motivo, atributos: values });
    }
  }
  return { pedido_id: raw.pedido_id, status: raw.status, rodada: raw.rodada, saida: nullable(raw.saida),
    fila: nullable(raw.fila), codigo_material: nullable(raw.codigo_material), pergunta_pendente: nullable(raw.pergunta_pendente),
    especificacao: spec ? { id_pdm: nullable(spec.id_pdm), descricao_padrao: nullable(spec.descricao_padrao),
      unidade: nullable(spec.unidade), ncm: nullable(spec.ncm), atributos: attrs } : null,
    motivo: decision && object(decision.comparacoes) ? nullable(decision.comparacoes.motivo) : null,
    comparacoes: candidates, etapas: raw.etapas.map((e) => {
      if (!object(e) || typeof e.etapa !== "string" || typeof e.status !== "string" || typeof e.rodada !== "number") return invalid();
      return { etapa: e.etapa, status: e.status, rodada: e.rodada };
    }) };
}

async function call(path: string, method = "GET", body?: unknown, sinal?: AbortSignal, key?: string): Promise<unknown> {
  const token = await obterToken();
  const headers = new Headers({ Accept: "application/json" });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (key) headers.set("Idempotency-Key", key);
  let response: Response;
  try {
    response = await fetch(`/api/gw/v1/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: sinal, cache: "no-store" });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ErroPorta("INDISPONIVEL", "A conexão foi interrompida. Atualize o pedido antes de repetir a operação.");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) throw new ErroPorta("NAO_AUTENTICADO", "Sessão ausente ou vencida. Entre novamente para usar a base real.");
    if (response.status === 403) throw new ErroPorta("PROIBIDO", "Seu usuário não tem permissão para esta operação.");
    const error = lerErro(data);
    const detail = object(data) && object(data.erro) && Array.isArray(data.erro.detalhes)
      ? data.erro.detalhes.flatMap((d) => object(d) && typeof d.motivo === "string" ? [d.motivo] : []).join("; ") : "";
    throw new ErroPorta(error?.codigo ?? "ERRO_API", `${error?.mensagem ?? "O serviço não concluiu a operação."}${detail ? `: ${detail}` : ""}`);
  }
  return data;
}

export function criarPortaPedidos(): PortaPedidos {
  return {
    async enviar(texto, anexo, chave, sinal) {
      const result = await call("pedidos", "POST", { canal: "PORTAL", texto,
        anexo: anexo.trim() ? { tipo: "FICHA TECNICA", conteudo: anexo } : null }, sinal, chave);
      if (!object(result) || typeof result.pedido_id !== "string") return invalid();
      return result.pedido_id;
    },
    async obter(id, sinal) { return lerPedidoAssistido(await call(`pedidos/${encodeURIComponent(id)}`, "GET", undefined, sinal)); },
    async responder(id, resposta, naoSei) {
      await call(`pedidos/${encodeURIComponent(id)}/respostas`, "POST", { resposta: resposta || null, nao_sei: naoSei });
    },
    async resolver(id, acao, codigo, justificativa) {
      await call(`pedidos/${encodeURIComponent(id)}/resolucoes`, "POST", { acao, codigo, justificativa });
    },
    async cadastrar(id, revisao) {
      const created = await call("materiais", "POST", { pedido_id: id, pdm_pendente: false, ...revisao });
      if (!object(created) || typeof created.codigo !== "string") return invalid();
      const persisted = lerMaterial(await call(`materiais/${encodeURIComponent(created.codigo)}`));
      if (!persisted || persisted.codigo !== created.codigo) return invalid();
      return persisted;
    },
  };
}
