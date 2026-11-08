/**
 * Cleansing port: the saneamento-service HTTP API through the same-origin proxy /api/saneamento.
 *
 * The service runs the LLM agent (or the direct pipeline) in the background; the screen uploads the
 * two spreadsheets, starts a run and polls it. Bodies are validated here, field by field, so a change
 * in the service shows up as a clear error instead of a broken screen.
 */

import {
  ErroPorta,
  type ArquivoEnviado,
  type FontesSaneamento,
  type ArquivoSaida,
  type ModoSaneamento,
  type NumerosSaneamento,
  type PassoAgente,
  type PedidoSaneamento,
  type PortaSaneamento,
  type Saneamento,
  type SaudeSaneamento,
  type StatusSaneamento,
} from "@/lib/api/tipos";
import { ARQUIVOS_SANEAMENTO, rotaSaneamentoPermitida } from "@/lib/saneamento/rotas";
import { obterToken } from "@/lib/auth/sessao";

const BASE = "/api/saneamento";
const STATUS: readonly StatusSaneamento[] = ["na_fila", "executando", "concluido", "interrompido", "erro"];

type Json = Record<string, unknown>;

function objeto(v: unknown): Json | null {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null;
}

function texto(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function numero(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function invalida(o: string): ErroPorta {
  return new ErroPorta("RESPOSTA_INVALIDA", `O serviço de saneamento respondeu num formato inesperado (${o}).`);
}

export function urlArquivo(id: string, nome: string): string {
  return `${BASE}/saneamentos/${encodeURIComponent(id)}/arquivos/${encodeURIComponent(nome)}`;
}

export function lerSaude(corpo: unknown): SaudeSaneamento {
  const o = objeto(corpo);
  if (!o || o.status !== "ok") throw invalida("saude");
  return {
    versao: texto(o.versao) ?? "",
    provedorPadrao: texto(o.provedor_padrao) ?? "",
    chaveConfigurada: o.chave_configurada === true,
  };
}

export function lerArquivoEnviado(corpo: unknown): ArquivoEnviado {
  const o = objeto(corpo);
  const caminho = texto(o?.caminho);
  if (!o || !caminho) throw invalida("arquivo");
  return { caminho, nome: texto(o.nome) ?? caminho.split("/").pop() ?? caminho, bytes: numero(o.bytes) };
}

function lerNumeros(saneamentos: unknown): NumerosSaneamento | null {
  if (!Array.isArray(saneamentos) || saneamentos.length === 0) return null;
  // The agent may sanitize more than once in a session; the last run is the result.
  const ultimo = objeto(saneamentos[saneamentos.length - 1]);
  const antes = objeto(ultimo?.antes);
  const depois = objeto(ultimo?.depois);
  const verificacao = objeto(ultimo?.verificacao);
  if (!antes || !depois) return null;
  return {
    materiaisAntes: numero(antes.materiais),
    materiaisDepois: numero(depois.materiais),
    gruposConsolidados: numero(depois.grupos_consolidados),
    codigosAbsorvidos: numero(depois.codigos_absorvidos),
    paresParaRevisao: numero(depois.pares_para_revisao),
    verificacaoValida: verificacao?.valido === true,
    problemas: Array.isArray(verificacao?.problemas) ? verificacao.problemas.filter((p): p is string => typeof p === "string") : [],
    saida: texto(depois.saida) ?? "",
  };
}

export function lerSaneamento(corpo: unknown): Saneamento {
  const o = objeto(corpo);
  const id = texto(o?.id);
  const status = texto(o?.status) as StatusSaneamento | null;
  if (!o || !id || !status || !STATUS.includes(status)) throw invalida("saneamento");
  const nomes = Array.isArray(o.arquivos) ? o.arquivos.map((a) => texto(objeto(a)?.nome)) : [];
  const arquivos: ArquivoSaida[] = ARQUIVOS_SANEAMENTO.filter((n) => nomes.includes(n)).map((nome) => ({ nome, url: urlArquivo(id, nome) }));
  return {
    id,
    modo: (o.modo === "direto" ? "direto" : "agente") satisfies ModoSaneamento,
    pedido: texto(o.pedido) ?? "",
    status,
    criadoEm: texto(o.criado_em) ?? "",
    iniciadoEm: texto(o.iniciado_em),
    terminadoEm: texto(o.terminado_em),
    resposta: texto(o.resposta),
    erro: texto(o.erro),
    numeros: lerNumeros(o.saneamentos),
    arquivos,
  };
}

export function lerPassos(corpo: unknown): PassoAgente[] {
  if (!Array.isArray(corpo)) throw invalida("eventos");
  return corpo.flatMap((item) => {
    const e = objeto(item);
    const tipo = texto(e?.tipo);
    if (!e || !tipo) return [];
    return [{
      seq: numero(e.seq),
      ts: texto(e.ts) ?? "",
      tipo,
      ferramenta: texto(e.ferramenta),
      justificativa: texto(e.justificativa),
      chamadas: Array.isArray(e.chamadas) ? e.chamadas.filter((c): c is string => typeof c === "string") : [],
      erro: texto(e.erro) ?? texto(e.motivo),
    }];
  });
}

/** Turns a failed response into a message the user can act on. */
async function falha(resposta: Response): Promise<ErroPorta> {
  let corpo: unknown = null;
  try {
    corpo = await resposta.json();
  } catch {
    // Not JSON (e.g. a proxy page): fall through to the generic messages below.
  }
  const proprio = objeto(objeto(corpo)?.erro);
  if (proprio?.codigo === "SANEAMENTO_NAO_CONFIGURADO") {
    return new ErroPorta("NAO_CONFIGURADO", "O serviço de saneamento ainda não está disponível. Contate o administrador.");
  }
  if (resposta.status === 401) return new ErroPorta("NAO_AUTENTICADO", "Sessão ausente ou vencida. Entre novamente.");
  if (resposta.status === 403) return new ErroPorta("PROIBIDO", "Seu usuário não tem permissão para esta operação.");
  if (resposta.status === 502 || resposta.status === 503 || resposta.status === 504) {
    return new ErroPorta("INDISPONIVEL", "O serviço de saneamento não respondeu. Confira se ele está no ar e tente de novo.");
  }
  // FastAPI errors: {"detail": "texto"} for the service's own checks, a list for invalid bodies.
  const detalhe = objeto(corpo)?.detail;
  if (typeof detalhe === "string") return new ErroPorta(`HTTP_${resposta.status}`, detalhe.charAt(0).toUpperCase() + detalhe.slice(1) + ".");
  const mensagem = texto(proprio?.mensagem);
  return new ErroPorta(texto(proprio?.codigo) ?? `HTTP_${resposta.status}`, mensagem ?? "O serviço de saneamento recusou o pedido.");
}

async function chamar<T>(caminho: string, ler: (corpo: unknown) => T, init?: RequestInit): Promise<T> {
  let resposta: Response;
  try {
    resposta = await requisitar(`${BASE}/${caminho}`, init);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ErroPorta("INDISPONIVEL", "Sem conexão com o servidor do frontend.");
  }
  if (!resposta.ok) throw await falha(resposta);
  return ler(await resposta.json());
}

async function requisitar(url: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  const token = await obterToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { cache: "no-store", ...init, headers });
}

export function criarPortaSaneamento(): PortaSaneamento {
  return {
    fontes: (sinal) => chamar("fontes", (body): FontesSaneamento => {
      const value = objeto(body);
      if (!value || !Array.isArray(value.bases) || !value.bases.every(x => typeof x === "string") ||
          !Array.isArray(value.pdms) || !value.pdms.every(x => typeof x === "string") ||
          !(value.base === null || typeof value.base === "string") || !(value.pdm === null || typeof value.pdm === "string") ||
          typeof value.envio_permitido !== "boolean") throw invalida("fontes");
      return value as unknown as FontesSaneamento;
    }, { signal: sinal }),
    aprovar: (id, observacao) => chamar(`saneamentos/${encodeURIComponent(id)}/aprovar`, (body) => {
      const value = objeto(body);
      if (!value || typeof value.versao !== "number") throw invalida("aprovacao");
      return { versao: value.versao };
    }, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ observacao }) }),
    async consolidar() {
      const current = await chamar("vigente", (body) => objeto(body));
      const etag = current?.etag;
      return chamar("consolidacoes", (body) => {
        const value = objeto(body);
        if (!value || typeof value.versao !== "number") throw invalida("consolidacao");
        return { versao: value.versao };
      }, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ etag }) });
    },
    async baixar(arquivo) {
      const path = arquivo.url.slice(BASE.length + 1).split("/");
      if (!arquivo.url.startsWith(`${BASE}/`) || !rotaSaneamentoPermitida("GET", path)
          || path[2] !== "arquivos" || path[3] !== arquivo.nome)
        throw invalida("arquivo");
      const response = await requisitar(arquivo.url);
      if (!response.ok) throw await falha(response);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = arquivo.nome;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    saude: (sinal) => chamar("saude", lerSaude, { signal: sinal }),
    enviarArquivo(arquivo, sinal) {
      const form = new FormData();
      form.append("arquivo", arquivo, arquivo.name);
      return chamar("arquivos", lerArquivoEnviado, { method: "POST", body: form, signal: sinal });
    },
    iniciar: (pedido: PedidoSaneamento) =>
      chamar("saneamentos", lerSaneamento, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pedido),
      }),
    consultar: (id, sinal) => chamar(`saneamentos/${encodeURIComponent(id)}`, lerSaneamento, { signal: sinal }),
    passos: (id, sinal) => chamar(`saneamentos/${encodeURIComponent(id)}/eventos`, lerPassos, { signal: sinal }),
  };
}
