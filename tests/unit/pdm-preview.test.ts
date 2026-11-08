import { afterEach, describe, expect, it, vi } from "vitest";
import { testePdmLocal } from "@/lib/config";
import { GET, POST } from "@/app/api/gw/[...caminho]/route";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
function preview() {
  vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("PDM_LOCAL_TEST", "1");
  vi.stubEnv("PDM_LOCAL_TEST_URL", "http://127.0.0.1:8001");
  vi.stubEnv("PDM_LOCAL_TEST_TOKEN", "preview-test-token");
}
describe("local PDM preview isolation", () => {
  it("cannot enable preview in production or against an external host", () => {
    preview(); vi.stubEnv("NODE_ENV", "production"); expect(testePdmLocal()).toBeNull();
    vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("PDM_LOCAL_TEST_URL", "https://example.com");
    expect(testePdmLocal()).toBeNull();
  });
  it("blocks writes and unrelated routes before any upstream request", async () => {
    preview(); const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    const result = await POST(new Request("http://127.0.0.1:3000/api/gw/v1/pedidos", { method: "POST" }),
      { params: Promise.resolve({ caminho: ["v1", "pedidos"] }) });
    expect(result.status).toBe(403); expect(fetcher).not.toHaveBeenCalled();
  });
  it("injects only the local server identity for an allowed read", async () => {
    preview(); const fetcher = vi.fn().mockResolvedValue(new Response("[]")); vi.stubGlobal("fetch", fetcher);
    const result = await GET(new Request("http://127.0.0.1:3000/api/gw/v1/pdm/classes?q=a"),
      { params: Promise.resolve({ caminho: ["v1", "pdm", "classes"] }) });
    expect(result.status).toBe(200);
    const headers = fetcher.mock.calls[0][1].headers as Headers;
    expect(headers.get("X-Internal-Token")).toBe("preview-test-token");
    expect(headers.get("Authorization")).toBeNull();
  });
});
