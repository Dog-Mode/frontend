/**
 * Same-origin proxy to the gateway, so the browser needs no CORS (still pending in the gateway,
 * contracts/identity.md). It forwards only the headers the gateway accepts and never adds identity:
 * the gateway authenticates the bearer token and sets X-User-* itself.
 */

import { testePdmLocal, urlGateway } from "@/lib/config";

const TIMEOUT_MS = 30_000;
const LIMITE_CORPO = 1024 * 1024;
const CABECALHOS = ["authorization", "content-type", "accept", "idempotency-key", "traceparent"];

function erro(status: number, codigo: string, mensagem: string): Response {
  return Response.json({ erro: { codigo, mensagem, detalhes: [] } }, { status, headers: { "Cache-Control": "no-store" } });
}

async function encaminhar(request: Request, contexto: { params: Promise<{ caminho: string[] }> }): Promise<Response> {
  const local = testePdmLocal();
  const base = local?.url ?? urlGateway();
  if (!base) return erro(503, "GATEWAY_NAO_CONFIGURADO", "O frontend está sem GATEWAY_URL configurada.");
  const { caminho } = await contexto.params;
  // Only the public /v1 API; the outbox (/v1/eventos) is a service-only route and stays blocked.
  if (caminho[0] !== "v1" || caminho[1] === "eventos" || caminho.some((p) => p === ".." || p.includes("\\"))) {
    return erro(404, "ROTA_INEXISTENTE", "Rota não encontrada.");
  }
  const origem = new URL(request.url);
  if (local && (request.method !== "GET" || !["localhost", "127.0.0.1"].includes(origem.hostname) ||
      !(caminho.join("/") === "v1/pdm" || caminho.join("/") === "v1/pdm/classes")))
    return erro(403, "TESTE_PDM_SOMENTE_LEITURA", "Este teste local permite apenas busca de classes e leitura do PDM.");
  const destino = `${base}/${caminho.map(encodeURIComponent).join("/")}${origem.search}`;
  const headers = new Headers();
  for (const nome of CABECALHOS) {
    const valor = request.headers.get(nome);
    if (valor) headers.set(nome, valor);
  }
  if (local) {
    headers.delete("authorization");
    headers.set("X-Internal-Token", local.token);
    headers.set("X-User-Id", "preview-local-pdm");
    headers.set("X-User-Role", "cadastrista");
  }
  let corpo: ArrayBuffer | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    corpo = await request.arrayBuffer();
    if (corpo.byteLength > LIMITE_CORPO) return erro(413, "CORPO_GRANDE_DEMAIS", "O pedido passa do limite de 1 MiB.");
  }
  try {
    const resposta = await fetch(destino, {
      method: request.method,
      headers,
      body: corpo,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const saida = new Headers({ "Cache-Control": "no-store" });
    const tipo = resposta.headers.get("content-type");
    if (tipo) saida.set("content-type", tipo);
    return new Response(resposta.body, { status: resposta.status, headers: saida });
  } catch (e) {
    console.error("Gateway call failed for %s %s: %s", request.method, caminho.join("/"), e instanceof Error ? e.name : "erro");
    return erro(502, "GATEWAY_INDISPONIVEL", "O gateway não respondeu.");
  }
}

export const GET = encaminhar;
export const POST = encaminhar;
export const PUT = encaminhar;
