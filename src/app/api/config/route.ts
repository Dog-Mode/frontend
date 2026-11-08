import { connection } from "next/server";

import { configPublica } from "@/lib/config";

/** Runtime configuration for the browser (data mode). Read per request, never baked into the build. */
export async function GET(): Promise<Response> {
  await connection();
  return Response.json(configPublica(), { headers: { "Cache-Control": "no-store" } });
}
