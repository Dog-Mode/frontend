/**
 * API adapter: the individual registration through the cadastro-service, reached via the gateway.
 *
 * The browser calls the same-origin proxy (/api/gw/v1/...), which forwards to GATEWAY_URL; the
 * gateway authenticates and forwards /v1/* to cadastro-service. PDM schema and class search
 * use its authenticated PDM read routes, with Rag-Tools ranking on the server.
 */

import createClient from "openapi-fetch";

import type { components, paths } from "@/lib/api/gerado/cadastro-service";
import {
  lerCriado,
  lerErro,
  lerMaterial,
  lerPedido,
  type ComparacaoCandidatoApi,
  type MaterialApi,
  type PedidoApi,
} from "@/lib/api/respostas-cadastro";
import {
  ErroPorta,
  type Cadastrado,
  type Candidato,
  type Especificacao,
  type MaterialBase,
  type LinhaPlanilha,
  type PortaCadastro,
  type PortaLote,
  type Portas,
  type RegistroCadastrado,
  type Relacao,
  type ResultadoDuplicidade,
  type ResultadoLinha,
  type Solicitacao,
} from "@/lib/api/tipos";
import { obterToken } from "@/lib/auth/sessao";
import { criarPortasPdmApi } from "@/lib/api/pdm-api";
import { criarPortaSaneamento } from "@/lib/api/saneamento-api";
import { criarPortaPedidos } from "@/lib/api/pedidos-api";

// Step names the cadastro-service writes to execucao_etapa (orquestrador/pipeline.py); DECIDE closes it.
const ETAPAS = ["classifica", "busca_exemplos", "extrai_json", "normaliza", "enriquece", "busca_similares"];
const EM_ANDAMENTO = new Set(["RECEBIDO", "EM_PROCESSAMENTO"]);
const INTERVALO_MS = 1000;
const LIMITE_ESPERA_MS = 90_000;

const cliente = createClient<paths>({ baseUrl: "/api/gw" });

cliente.use({
  async onRequest({ request }) {
    const token = await obterToken();
    if (token) request.headers.set("Authorization", `Bearer ${token}`);
    return request;
  },
});

const RELACAO: Record<string, Relacao> = {
  IGUAL: "igual",
  DIFERENTE: "diverge",
  AUSENTE_NO_CANDIDATO: "ausente_candidato",
  PROPOSTO: "proposto",
};

function falha(status: number, corpo: unknown): ErroPorta {
  if (status === 401) return new ErroPorta("NAO_AUTENTICADO", "Sessão ausente ou vencida. Entre novamente para usar a base real.");
  if (status === 403) return new ErroPorta("PROIBIDO", "Seu usuário não tem permissão para esta operação.");
  if (status === 503 || status === 502 || status === 504) {
    return new ErroPorta("INDISPONIVEL", "O serviço de cadastro não respondeu. Tente de novo em instantes.");
  }
  const erro = lerErro(corpo);
  // The cadastro-service already writes user-facing Portuguese messages with a generic text.
  return new ErroPorta(erro?.codigo ?? "ERRO_API", erro?.mensagem ?? "A operação não foi concluída.");
}

function esperar(ms: number, sinal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    sinal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("cancelado", "AbortError"));
    });
  });
}

function textoDoPedido(e: Especificacao, s: Solicitacao): string {
  const linhas = [e.descricaoLonga];
  if (!e.classe.porReferencia && (e.fabricante || e.referenciaFabricante)) {
    linhas.push(`FABRICANTE: ${e.fabricante ?? "nao informado"}; REFERENCIA FABRICANTE: ${e.referenciaFabricante ?? "nao informada"}`);
  }
  if (s.justificativa.trim()) linhas.push(`Aplicação: ${s.justificativa.trim()}`);
  return linhas.join("\n");
}

function paraMaterialBase(m: MaterialApi): MaterialBase {
  return {
    CODIGO_MATERIAL: m.codigo,
    DESCRICAO_CURTA: m.descricao_longa ? m.descricao_longa.slice(0, 40) : null,
    DESCRICAO_LONGA: m.descricao_longa,
    UNIDADE_MEDIDA: m.unidade,
    NCM: m.ncm,
    GRUPO_MERCADORIA: null,
    FABRICANTE: m.fabricante,
    REFERENCIA_FABRICANTE: m.referencia_fabricante,
    CENTRO: null,
    STATUS: m.status,
    DATA_CRIACAO: null,
    USUARIO_CRIACAO: null,
    ESTOQUE_ATUAL: null,
  };
}

async function obterMaterial(codigo: string): Promise<MaterialApi | null> {
  const { data, error, response } = await cliente.GET("/v1/materiais/{codigo}", { params: { path: { codigo } } });
  if (error || !response.ok) return null;
  return lerMaterial(data);
}

async function candidato(c: ComparacaoCandidatoApi): Promise<Candidato> {
  const m = await obterMaterial(c.chave);
  return {
    material: m ? paraMaterialBase(m) : { ...paraMaterialBase({ codigo: c.chave, descricao_longa: null, unidade: null, ncm: null, fabricante: null, referencia_fabricante: null, status: "ATIVO", id_pdm: null, atributos: [] }) },
    idPdm: m?.id_pdm ?? null,
    score: c.score,
    julgamento: c.julgamento,
    motivo: c.motivo,
    registroReal: false,
    comparacao: c.atributos.map((a) => ({
      atributo: a.atributo,
      pedido: a.valor_pedido,
      candidato: a.valor_candidato,
      relacao: RELACAO[a.resultado] ?? "ausente_candidato",
      decisivo: true,
    })),
  };
}

async function aguardarDecisao(
  pedidoId: string,
  aoProgredir: Parameters<PortaCadastro["checarDuplicidade"]>[2],
  sinal?: AbortSignal,
): Promise<PedidoApi> {
  const inicio = Date.now();
  for (;;) {
    const { data, error, response } = await cliente.GET("/v1/pedidos/{pedido_id}", {
      params: { path: { pedido_id: pedidoId } },
      signal: sinal,
    });
    if (error || !response.ok) throw falha(response.status, error);
    const pedido = lerPedido(data);
    if (!pedido) throw new ErroPorta("RESPOSTA_INESPERADA", "O serviço de cadastro respondeu num formato inesperado.");
    const feitas = new Set(pedido.etapas.filter((e) => e.status === "OK").map((e) => e.etapa));
    const atual = ETAPAS.find((e) => !feitas.has(e)) ?? "decide";
    aoProgredir({ consultados: feitas.size, total: ETAPAS.length, candidatos: 0, unidade: "etapas", rotulo: atual });
    if (!EM_ANDAMENTO.has(pedido.status)) return pedido;
    if (Date.now() - inicio > LIMITE_ESPERA_MS) {
      throw new ErroPorta("TEMPO_ESGOTADO", `O pedido ${pedidoId} segue em processamento. Consulte de novo pela fila.`);
    }
    await esperar(INTERVALO_MS, sinal);
  }
}

interface EstadoChecagem {
  pedidoId: string;
  saida: ResultadoDuplicidade["tipo"];
}

const checagens = new Map<string, EstadoChecagem>();

type CorpoPedido = components["schemas"]["NovoPedido"];

async function abrirPedido(corpo: CorpoPedido, sinal?: AbortSignal): Promise<string> {
  const { data, error, response } = await cliente.POST("/v1/pedidos", {
    body: corpo,
    params: { header: { "idempotency-key": crypto.randomUUID() } },
    signal: sinal,
  });
  if (error || !response.ok) throw falha(response.status, error);
  const criado = lerPedido({ status: "RECEBIDO", ...(data as object) });
  if (!criado) throw new ErroPorta("RESPOSTA_INESPERADA", "O serviço de cadastro respondeu num formato inesperado.");
  return criado.pedido_id;
}

/** The duplicate-check outcome of a finished request, or null when DECIDE did not reach one. */
async function duplicidadeDe(pedido: PedidoApi): Promise<ResultadoDuplicidade | null> {
  const dados = pedido.decisao?.comparacoes ?? null;
  const comparacoes = dados?.comparacoes ?? [];
  const base = { checagem: pedido.pedido_id, consultados: comparacoes.length, motivo: dados?.motivo ?? "" };
  if (!["JA_EXISTE", "POSSIVEL_DUPLICATA", "ITEM_NOVO"].includes(pedido.saida ?? "")) return null;
  const descartados = await Promise.all(comparacoes.filter((c) => c.julgamento === "DIFERENTE").slice(0, 3).map(candidato));
  if (pedido.saida === "JA_EXISTE" && pedido.codigo_material) {
    const alvo = comparacoes.find((c) => c.chave === pedido.codigo_material);
    if (alvo) return { ...base, descartados, tipo: "JA_EXISTE", candidato: await candidato(alvo) };
  }
  if (pedido.saida === "ITEM_NOVO") return { ...base, descartados, tipo: "SEM_DUPLICATA" };
  const proximos = comparacoes.filter((c) => c.julgamento !== "DIFERENTE").slice(0, 3);
  return { ...base, descartados, tipo: "POSSIVEL_DUPLICATA", candidatos: await Promise.all(proximos.map(candidato)) };
}

function criarPortaCadastro(): PortaCadastro {
  return {
    async checarDuplicidade(e, s, aoProgredir, sinal) {
      const id = await abrirPedido({ canal: "PORTAL", texto: textoDoPedido(e, s), centro: s.centro, urgencia: s.urgencia }, sinal);
      const pedido = await aguardarDecisao(id, aoProgredir, sinal);
      const resultado = await duplicidadeDe(pedido);
      if (!resultado) {
        if (pedido.status === "AGUARDANDO_SOLICITANTE") {
          throw new ErroPorta("FALTA_INFORMACAO", pedido.pergunta_pendente ?? "O serviço de cadastro pediu mais informação.");
        }
        if (pedido.saida === "FORA_DO_PDM") {
          throw new ErroPorta("FORA_DO_PDM", "O serviço classificou o pedido fora do PDM. Ele foi para a fila sem PDM.");
        }
        throw new ErroPorta("FALHA_TECNICA", `O pedido ${pedido.pedido_id} terminou sem decisão (${pedido.status}).`);
      }
      checagens.set(resultado.checagem, { pedidoId: pedido.pedido_id, saida: resultado.tipo });
      return resultado;
    },

    async cadastrar(checagem, e, s, diferenteDe): Promise<Cadastrado> {
      const estado = checagens.get(checagem);
      if (!estado) throw new ErroPorta("CHECAGEM_DESCONHECIDA", "Refaça a checagem de duplicidade antes de cadastrar.");
      if (!e.ncm) throw new ErroPorta("NCM_PENDENTE", "O NCM depende do fiscal. Cadastro bloqueado até a definição.");
      if (estado.saida === "POSSIVEL_DUPLICATA") {
        if (!diferenteDe?.justificativa.trim()) {
          throw new ErroPorta("JUSTIFICATIVA_OBRIGATORIA", "Explique por que o material é diferente do candidato.");
        }
        const r = await cliente.POST("/v1/pedidos/{pedido_id}/resolucoes", {
          params: { path: { pedido_id: estado.pedidoId } },
          body: { acao: "TRATAR_COMO_NOVO", justificativa: `Diferente de ${diferenteDe.codigo}: ${diferenteDe.justificativa}` },
        });
        if (r.error || !r.response.ok) throw falha(r.response.status, r.error);
      }
      const { data, error, response } = await cliente.POST("/v1/materiais", {
        body: {
          pedido_id: estado.pedidoId,
          pdm_pendente: false,
          atributos: Object.entries(e.valores).map(([atributo, valor]) => ({
            atributo,
            valor,
            fonte_documento: "formulário de cadastro individual (portal)",
          })),
          unidade: e.unidade,
          ncm: e.ncm,
          fabricante: e.fabricante,
          referencia_fabricante: e.referenciaFabricante,
          justificativa: diferenteDe?.justificativa ?? (s.justificativa || null),
        },
      });
      if (error || !response.ok) throw falha(response.status, error);
      const criado = lerCriado(data);
      if (!criado) throw new ErroPorta("RESPOSTA_INESPERADA", "O serviço de cadastro respondeu num formato inesperado.");
      checagens.delete(checagem);
      const m = await obterMaterial(criado.codigo);
      const agora = new Date();
      const registro: RegistroCadastrado = {
        CODIGO_MATERIAL: { valor: criado.codigo, origem: "sistema", regra: "sequência do cadastro-service" },
        DESCRICAO_CURTA: {
          valor: (criado.descricao_padrao ?? "").slice(0, 40) || null,
          origem: "sistema",
          regra: "40 primeiros caracteres da descrição padrão (cadastro-service)",
        },
        DESCRICAO_LONGA: { valor: m?.descricao_longa ?? criado.descricao_padrao, origem: "sistema", regra: "descrição padrão gravada" },
        UNIDADE_MEDIDA: { valor: m?.unidade ?? e.unidade, origem: "pdm", regra: "UNIDADE_PADRAO da classe" },
        NCM: { valor: m?.ncm ?? e.ncm, origem: "pdm", regra: "aba NCM_REFERENCIA; validação fiscal pendente" },
        GRUPO_MERCADORIA: { valor: e.grupo, origem: "pdm", regra: "GRUPO_MERCADORIA da classe" },
        FABRICANTE: { valor: m?.fabricante ?? e.fabricante, origem: "formulario", regra: "informado no cadastro" },
        REFERENCIA_FABRICANTE: { valor: m?.referencia_fabricante ?? e.referenciaFabricante, origem: "formulario", regra: "informado no cadastro" },
        CENTRO: { valor: s.centro, origem: "formulario", regra: "centro solicitante do pedido" },
        STATUS: { valor: criado.status, origem: "sistema", regra: "status gravado" },
        DATA_CRIACAO: { valor: agora.toISOString().slice(0, 10), origem: "sistema", regra: "data local: a API não devolve a data" },
        USUARIO_CRIACAO: { valor: "usuário da sessão", origem: "identidade", regra: "sub do token, gravado pelo gateway" },
        ESTOQUE_ATUAL: { valor: "0", origem: "sistema", regra: "material sem movimentação" },
      };
      return {
        registro,
        decisao: {
          saida: "CADASTRADO",
          justificativa: diferenteDe?.justificativa ?? null,
          codigoComparado: diferenteDe?.codigo ?? null,
          responsavel: "usuário da sessão",
          registradoEm: agora.toISOString(),
        },
      };
    },

    async usarCodigo(checagem, codigo, justificativa) {
      const estado = checagens.get(checagem);
      if (!estado) throw new ErroPorta("CHECAGEM_DESCONHECIDA", "Refaça a checagem de duplicidade.");
      // JA_EXISTE already closed the request with this code in the cadastro-service.
      if (estado.saida === "POSSIVEL_DUPLICATA") {
        const r = await cliente.POST("/v1/pedidos/{pedido_id}/resolucoes", {
          params: { path: { pedido_id: estado.pedidoId } },
          body: { acao: "USAR_CODIGO", codigo, justificativa: justificativa || "É o mesmo material do candidato" },
        });
        if (r.error || !r.response.ok) throw falha(r.response.status, r.error);
      }
      checagens.delete(checagem);
      return { codigo, responsavel: "usuário da sessão", registradoEm: new Date().toISOString(), justificativa };
    },
  };
}

const CANAIS = new Set(["PORTAL", "EMAIL", "PLANILHA"]);
const URGENCIAS = new Set(["NORMAL", "ALTA", "EMERGENCIAL"]);

function anexoDaLinha(l: LinhaPlanilha): CorpoPedido["anexo"] {
  if (!l.conteudoAnexo.trim()) return null;
  const tipo = l.tipoAnexo === "CATALOGO FORNECEDOR" ? "CATALOGO FORNECEDOR" : "FICHA TECNICA";
  return { tipo, conteudo: l.conteudoAnexo.slice(0, 20_000) };
}

/** Writes an ITEM_NOVO row with the values the pipeline extracted (the batch is the cadastrista's). */
async function gravarLinha(pedido: PedidoApi): Promise<string> {
  const spec = pedido.decisao?.especificacao;
  if (!spec?.unidade || !spec.ncm) throw new ErroPorta("NCM_PENDENTE", "Unidade ou NCM pendente na especificação.");
  const { data, error, response } = await cliente.POST("/v1/materiais", {
    body: {
      pedido_id: pedido.pedido_id,
      pdm_pendente: false,
      atributos: (spec.atributos ?? [])
        .filter((a) => a.valor_normalizado)
        .map((a) => ({ atributo: a.atributo, valor: a.valor_normalizado as string })),
      unidade: spec.unidade,
      ncm: spec.ncm,
      justificativa: "Lote de planilha aprovado por quem enviou",
    },
  });
  if (error || !response.ok) throw falha(response.status, error);
  const criado = lerCriado(data);
  if (!criado) throw new ErroPorta("RESPOSTA_INESPERADA", "O serviço de cadastro respondeu num formato inesperado.");
  return criado.codigo;
}

function criarPortaLote(): PortaLote {
  return {
    async processar(l, complemento, sinal): Promise<ResultadoLinha> {
      // An answer becomes part of the text of a new request; the cadastro-service's own answer
      // route (/respostas) needs the original author, which a spreadsheet row does not carry.
      const extra = complemento ? Object.entries(complemento).map(([k, v]) => `${k}: ${v}`) : [];
      const id = await abrirPedido(
        {
          canal: (CANAIS.has(l.canal) ? l.canal : "PLANILHA") as "PLANILHA",
          texto: [l.texto || "ver anexo", ...extra].join("\n").slice(0, 5000),
          centro: l.centro || null,
          urgencia: (URGENCIAS.has(l.urgencia) ? l.urgencia : "NORMAL") as "NORMAL",
          anexo: anexoDaLinha(l),
        },
        sinal,
      );
      const pedido = await aguardarDecisao(id, () => {}, sinal);
      const base: ResultadoLinha = {
        linha: l,
        status: "FALTA_INFORMACAO",
        classe: null,
        subtipo: null,
        valores: {},
        pendentes: [],
        mensagem: "",
        checagem: null,
        especificacao: null,
        codigo: null,
        familia: null,
        resolucao: null,
      };
      if (pedido.saida === "SERVICO") return { ...base, status: "SERVICO", mensagem: pedido.decisao?.pergunta ?? "Pedido de serviço" };
      if (pedido.saida === "FORA_DO_PDM") return { ...base, status: "FORA_DO_PDM", mensagem: "Fila sem PDM", familia: pedido.id_pdm };
      const checagem = await duplicidadeDe(pedido);
      if (checagem) checagens.set(checagem.checagem, { pedidoId: pedido.pedido_id, saida: checagem.tipo });
      if (checagem?.tipo === "JA_EXISTE") {
        const codigo = checagem.candidato.material.CODIGO_MATERIAL;
        return { ...base, status: "JA_EXISTE", checagem, codigo, mensagem: `Usar ${codigo}` };
      }
      if (checagem?.tipo === "POSSIVEL_DUPLICATA") {
        return { ...base, status: "POSSIVEL_DUPLICATA", checagem, mensagem: `Pedido ${pedido.pedido_id} na fila da cadastrista` };
      }
      if (checagem?.tipo === "SEM_DUPLICATA") {
        try {
          const codigo = await gravarLinha(pedido);
          return { ...base, status: "CADASTRADO", checagem, codigo, mensagem: `Código ${codigo}` };
        } catch (e) {
          return { ...base, status: "FALTA_INFORMACAO", checagem, mensagem: e instanceof ErroPorta ? e.message : "Gravação recusada" };
        }
      }
      return { ...base, mensagem: pedido.pergunta_pendente ?? `Pedido ${pedido.pedido_id}: ${pedido.status}` };
    },
    // There is no sample sheet behind the API: the user uploads the file.
    exemplo: () => null,
  };
}

export function criarPortasApi(): Portas {
  return {
    pedidos: criarPortaPedidos(),
    modo: "api",
    ...criarPortasPdmApi(),
    cadastro: criarPortaCadastro(),
    lote: criarPortaLote(),
    saneamento: criarPortaSaneamento(),
  };
}
