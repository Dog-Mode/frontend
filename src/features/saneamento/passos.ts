/**
 * Turns the audited steps of an agent session into lines a cadastrista can read. The audit itself
 * (event names, tools) belongs to saneamento-service; only the wording lives here.
 */

import type { PassoAgente, StatusSaneamento } from "@/lib/api/tipos";

export type TomPasso = "neutro" | "ok" | "erro";

export interface LinhaPasso {
  chave: string;
  hora: string;
  titulo: string;
  detalhe: string | null;
  tom: TomPasso;
}

const ACAO: Record<string, string> = {
  listar_arquivos: "listar os arquivos",
  listar_tabelas_athena: "listar as tabelas do Athena",
  sanear_arquivo: "sanear a base",
  verificar_saneamento: "conferir o resultado",
};

const FEITO: Record<string, string> = {
  listar_arquivos: "Arquivos listados",
  listar_tabelas_athena: "Tabelas do Athena listadas",
  sanear_arquivo: "Base saneada pela regra 10 da PDM",
  verificar_saneamento: "Hashes e log de decisões conferidos",
};

function acao(ferramenta: string): string {
  return ACAO[ferramenta] ?? ferramenta;
}

function lista(itens: string[]): string {
  if (itens.length <= 1) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

/** Local wall-clock time of an audit timestamp (the service writes UTC). */
export function hora(ts: string): string {
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function descreverPasso(p: PassoAgente): LinhaPasso {
  const base = { chave: `${p.seq}-${p.tipo}`, hora: hora(p.ts), detalhe: null, tom: "neutro" as TomPasso };
  switch (p.tipo) {
    case "inicio":
      return { ...base, titulo: "Sessão do agente iniciada; auditoria gravada antes de qualquer ação" };
    case "ferramentas_mcp":
      return { ...base, titulo: "Ferramentas do servidor MCP conectadas" };
    case "modelo":
      return p.chamadas.length > 0
        ? { ...base, titulo: `O modelo decidiu ${lista(p.chamadas.map(acao))}` }
        : { ...base, titulo: "O modelo escreveu a resposta final" };
    case "ferramenta": {
      const f = p.ferramenta ?? "ferramenta";
      if (p.erro) return { ...base, titulo: `Não foi possível ${acao(f)}`, detalhe: p.erro, tom: "erro" };
      return { ...base, titulo: FEITO[f] ?? `Ferramenta ${f} executada`, detalhe: p.justificativa, tom: "ok" };
    }
    case "verificacao_automatica":
      return { ...base, titulo: "Verificação automática do saneamento", tom: "ok" };
    case "bloqueio":
      return { ...base, titulo: "Chamada recusada pelo agente", detalhe: p.erro, tom: "erro" };
    case "erro":
      return { ...base, titulo: "Erro no agente", detalhe: p.erro, tom: "erro" };
    case "fim":
      return { ...base, titulo: "Sessão encerrada" };
    default:
      return { ...base, titulo: p.tipo };
  }
}

/**
 * What the agent is doing right now, while the run is open: the tools asked for in the last model
 * step that have not answered yet. The cleansing itself takes about two minutes on the full base.
 */
export function emAndamento(passos: PassoAgente[], status: StatusSaneamento): string | null {
  if (status !== "executando") return status === "na_fila" ? "Aguardando outro saneamento terminar" : null;
  const ultimo = passos[passos.length - 1];
  if (!ultimo) return "Iniciando a sessão do agente";
  if (ultimo.tipo === "modelo" && ultimo.chamadas.length > 0) {
    const nomes = ultimo.chamadas.map(acao);
    return ultimo.chamadas.includes("sanear_arquivo")
      ? `Executando: ${lista(nomes)}. Na base completa, leva cerca de 2 minutos`
      : `Executando: ${lista(nomes)}`;
  }
  if (ultimo.tipo === "fim") return null;
  return "Aguardando o modelo";
}
