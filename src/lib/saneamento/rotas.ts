/**
 * Routes of the saneamento-service API that the cleansing screen uses. The /api/saneamento proxy lets
 * only these through, so the browser cannot reach anything else on that service.
 */

/** Session id written by the saneamento-service agent, e.g. 20261108T042132Z-a1f332. */
export const SESSAO_SANEAMENTO = /^\d{8}T\d{6}Z-[0-9a-f]{6}$/;

/** Output files of one cleansing run, in the order the service lists them. */
export const ARQUIVOS_SANEAMENTO = ["base_sanitizada.xlsx", "log_decisoes.jsonl.gz", "antes_depois.jsonl.gz", "manifest.json", "base_materiais.csv", "mapa_codigos.csv"] as const;

export type ArquivoSaneamento = (typeof ARQUIVOS_SANEAMENTO)[number];

const ARQUIVOS = new Set<string>(ARQUIVOS_SANEAMENTO);

/** True for GET saude, POST arquivos, GET/POST saneamentos and the GETs of one run. */
export function rotaSaneamentoPermitida(metodo: string, caminho: string[]): boolean {
  if (caminho.some((p) => p === "" || p === "." || p === ".." || p.includes("/") || p.includes("\\"))) return false;
  const [a, b, c, d, ...resto] = caminho;
  if (resto.length > 0) return false;
  if (metodo === "GET" && ["saude", "fontes", "vigente"].includes(a) && b === undefined) return true;
  if (metodo === "POST" && a === "consolidacoes" && b === undefined) return true;
  if (metodo === "POST" && a === "saneamentos" && b !== undefined && SESSAO_SANEAMENTO.test(b) && c === "aprovar" && d === undefined) return true;
  if (metodo === "POST" && a === "arquivos" && b === undefined) return true;
  if (a !== "saneamentos") return false;
  if (b === undefined) return metodo === "GET" || metodo === "POST";
  if (metodo !== "GET" || !SESSAO_SANEAMENTO.test(b)) return false;
  if (c === undefined) return true;
  if (c === "eventos") return d === undefined;
  return c === "arquivos" && d !== undefined && ARQUIVOS.has(d);
}
