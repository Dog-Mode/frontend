import { connection } from "next/server";

import { authConfig } from "@/lib/auth/config";

export async function GET(): Promise<Response> {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(authConfig(), { headers });
  } catch {
    return Response.json({ erro: "Login indisponível. Tente novamente mais tarde." }, { status: 503, headers });
  }
}
