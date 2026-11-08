import { connection } from "next/server";
import { configAuthServidor } from "@/lib/auth/config";
export async function GET(): Promise<Response> {
  await connection();
  const config = configAuthServidor();
  return Response.json(config ?? { erro: { codigo: "LOGIN_NAO_CONFIGURADO" } }, {
    status: config ? 200 : 503, headers: { "Cache-Control": "no-store" },
  });
}
