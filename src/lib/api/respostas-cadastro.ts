/**
 * Response bodies of the cadastro-service.
 *
 * Its openapi.json declares every 2xx body as a free object (additionalProperties), so the request
 * side comes from the generated types and the response side is transcribed here from the service
 * code (src/cadastro/servicos/pedidos.py and materiais.py, commit in openapi/cadastro-service.commit).
 * Every body is checked at runtime before use: an unexpected shape becomes an explicit error.
 */

export type StatusPedido =
  | "RECEBIDO"
  | "EM_PROCESSAMENTO"
  | "AGUARDANDO_SOLICITANTE"
  | "NA_FILA_CADASTRISTA"
  | "CONCLUIDO"
  | "CANCELADO"
  | "FALHA_TECNICA";

export interface ComparacaoAtributoApi {
  atributo: string;
  valor_pedido: string | null;
  valor_candidato: string | null;
  resultado: "IGUAL" | "DIFERENTE" | "AUSENTE_NO_CANDIDATO" | "PROPOSTO";
}

export interface ComparacaoCandidatoApi {
  chave: string;
  julgamento: "MESMO" | "DIFERENTE" | "INSUFICIENTE";
  motivo: string;
  atributos: ComparacaoAtributoApi[];
  score: number;
}

/** Especificacao (cadastro-service dominio/especificacao.py), only the fields the screens read. */
export interface EspecificacaoApi {
  id_pdm?: string | null;
  unidade?: string | null;
  ncm?: string | null;
  descricao_padrao?: string | null;
  atributos?: Array<{ atributo: string; valor_normalizado: string | null; estado: string }>;
}

export interface DecisaoApi {
  saida: string;
  especificacao?: EspecificacaoApi | null;
  comparacoes: { saida?: string; motivo?: string; codigo?: string | null; comparacoes?: ComparacaoCandidatoApi[] } | null;
  pergunta: string | null;
}

export interface PedidoApi {
  pedido_id: string;
  status: StatusPedido;
  fila: string | null;
  saida: string | null;
  codigo_material: string | null;
  id_pdm: string | null;
  pergunta_pendente: string | null;
  decisao: DecisaoApi | null;
  etapas: Array<{ etapa: string; status: string }>;
}

export interface MaterialApi {
  codigo: string;
  descricao_longa: string | null;
  unidade: string | null;
  ncm: string | null;
  fabricante: string | null;
  referencia_fabricante: string | null;
  status: string;
  id_pdm: string | null;
  atributos: Array<{ atributo: string; valor_normalizado: string | null; estado: string }>;
}

export interface CriadoApi {
  codigo: string;
  status: string;
  descricao_padrao: string | null;
}

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function lerPedido(v: unknown): PedidoApi | null {
  if (!objeto(v) || typeof v.pedido_id !== "string" || typeof v.status !== "string") return null;
  return {
    pedido_id: v.pedido_id,
    status: v.status as StatusPedido,
    fila: typeof v.fila === "string" ? v.fila : null,
    saida: typeof v.saida === "string" ? v.saida : null,
    codigo_material: typeof v.codigo_material === "string" ? v.codigo_material : null,
    id_pdm: typeof v.id_pdm === "string" ? v.id_pdm : null,
    pergunta_pendente: typeof v.pergunta_pendente === "string" ? v.pergunta_pendente : null,
    decisao: objeto(v.decisao) ? (v.decisao as unknown as DecisaoApi) : null,
    etapas: Array.isArray(v.etapas) ? (v.etapas as PedidoApi["etapas"]) : [],
  };
}

export function lerMaterial(v: unknown): MaterialApi | null {
  if (!objeto(v) || typeof v.codigo !== "string") return null;
  return {
    codigo: v.codigo,
    descricao_longa: typeof v.descricao_longa === "string" ? v.descricao_longa : null,
    unidade: typeof v.unidade === "string" ? v.unidade : null,
    ncm: typeof v.ncm === "string" ? v.ncm : null,
    fabricante: typeof v.fabricante === "string" ? v.fabricante : null,
    referencia_fabricante: typeof v.referencia_fabricante === "string" ? v.referencia_fabricante : null,
    status: typeof v.status === "string" ? v.status : "DESCONHECIDO",
    id_pdm: typeof v.id_pdm === "string" ? v.id_pdm : null,
    atributos: Array.isArray(v.atributos) ? (v.atributos as MaterialApi["atributos"]) : [],
  };
}

export function lerCriado(v: unknown): CriadoApi | null {
  if (!objeto(v) || typeof v.codigo !== "string") return null;
  return {
    codigo: v.codigo,
    status: typeof v.status === "string" ? v.status : "ATIVO",
    descricao_padrao: typeof v.descricao_padrao === "string" ? v.descricao_padrao : null,
  };
}

/** {"erro": {"codigo", "mensagem", "detalhes"}}, the error shape of every cadastro-service route. */
export function lerErro(v: unknown): { codigo: string; mensagem: string } | null {
  if (!objeto(v) || !objeto(v.erro)) return null;
  const { codigo, mensagem } = v.erro;
  return typeof codigo === "string" && typeof mensagem === "string" ? { codigo, mensagem } : null;
}
