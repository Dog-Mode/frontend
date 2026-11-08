/** Liveness only: no gateway, no data, no configuration is read here. */
export function GET(): Response {
  return Response.json({ status: "ok" });
}
