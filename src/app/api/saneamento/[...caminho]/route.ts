/** Same-origin cleansing proxy; the gateway authenticates callers and sets trusted identity. */

import { urlGateway } from "@/lib/config";
import { rotaSaneamentoPermitida } from "@/lib/saneamento/rotas";

// The full base takes a few seconds to upload; the cleansing itself runs in the background.
const TIMEOUT_MS = 120_000;
// saneamento-service accepts 50 MiB per file; the margin covers the multipart envelope.
const LIMITE_CORPO = 51 * 1024 * 1024;
const CABECALHOS = ["authorization", "content-type", "accept", "traceparent"];
const CABECALHOS_RESPOSTA = ["content-type", "content-disposition", "content-length"];

function erro(status: number, codigo: string, mensagem: string): Response {
  return Response.json({ erro: { codigo, mensagem, detalhes: [] } }, { status, headers: { "Cache-Control": "no-store" } });
}

async function encaminhar(request: Request, contexto: { params: Promise<{ caminho: string[] }> }): Promise<Response> {
  const base = urlGateway();
  if (!base) return erro(503, "SANEAMENTO_NAO_CONFIGURADO", "O gateway não está configurado.");
  const { caminho } = await contexto.params;
  if (!rotaSaneamentoPermitida(request.method, caminho)) return erro(404, "ROTA_INEXISTENTE", "Rota não encontrada.");
  const headers = new Headers();
  for (const nome of CABECALHOS) {
    const valor = request.headers.get(nome);
    if (valor) headers.set(nome, valor);
  }
  let corpo: ArrayBuffer | undefined;
  if (request.method === "POST") {
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > LIMITE_CORPO) {
          await reader.cancel();
          return erro(413, "CORPO_GRANDE_DEMAIS", "O arquivo passa do limite de 50 MB.");
        }
        chunks.push(value);
      }
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    corpo = bytes.buffer;
  }
  try {
    const resposta = await fetch(`${base}/saneamento/api/${caminho.map(encodeURIComponent).join("/")}`, {
      method: request.method,
      headers,
      body: corpo,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (resposta.status >= 300 && resposta.status < 400) {
      await resposta.body?.cancel();
      return erro(502, "SANEAMENTO_INDISPONIVEL", "O serviço respondeu de forma inesperada.");
    }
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
