/**
 * Same-origin proxy to the saneamento-service API (SANEAMENTO_URL), so the browser needs no CORS and
 * never learns where the service runs. Only the routes the cleansing screen uses pass
 * (src/lib/saneamento/rotas.ts); anything else is 404 before leaving this server.
 */

import { urlGateway } from "@/lib/config";
import { rotaSaneamentoPermitida } from "@/lib/saneamento/rotas";

// The full base takes a few seconds to upload; the cleansing itself runs in the background.
const TIMEOUT_MS = 120_000;
// saneamento-service accepts 50 MiB per file; the margin covers the multipart envelope.
const LIMITE_CORPO = 51 * 1024 * 1024;
const CABECALHOS = ["content-type", "accept", "authorization"];
const CABECALHOS_RESPOSTA = ["content-type", "content-disposition", "content-length", "location"];

function erro(status: number, codigo: string, mensagem: string): Response {
  return Response.json({ erro: { codigo, mensagem, detalhes: [] } }, { status, headers: { "Cache-Control": "no-store" } });
}

async function encaminhar(request: Request, contexto: { params: Promise<{ caminho: string[] }> }): Promise<Response> {
  const base = urlGateway();
  if (!base) return erro(503, "SANEAMENTO_NAO_CONFIGURADO", "O frontend está sem GATEWAY_URL configurada.");
  const { caminho } = await contexto.params;
  if (!rotaSaneamentoPermitida(request.method, caminho)) return erro(404, "ROTA_INEXISTENTE", "Rota não encontrada.");
  const headers = new Headers();
  for (const nome of CABECALHOS) {
    const valor = request.headers.get(nome);
    if (valor) headers.set(nome, valor);
  }
  let corpo: ArrayBuffer | undefined;
  if (request.method === "POST") {
    corpo = await request.arrayBuffer();
    if (corpo.byteLength > LIMITE_CORPO) return erro(413, "CORPO_GRANDE_DEMAIS", "O arquivo passa do limite de 50 MB.");
  }
  try {
    const resposta = await fetch(`${base}/api/saneamento/${caminho.map(encodeURIComponent).join("/")}`, {
      method: request.method,
      headers,
      body: corpo,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const saida = new Headers({ "Cache-Control": "no-store" });
    for (const nome of CABECALHOS_RESPOSTA) {
      const valor = resposta.headers.get(nome);
      if (valor) saida.set(nome, valor);
    }
    return new Response(resposta.body, { status: resposta.status, headers: saida });
  } catch (e) {
    console.error("saneamento-service call failed for %s %s: %s", request.method, caminho.join("/"), e instanceof Error ? e.name : "erro");
    return erro(502, "SANEAMENTO_INDISPONIVEL", "O serviço de saneamento não respondeu.");
  }
}

export const GET = encaminhar;
export const POST = encaminhar;
