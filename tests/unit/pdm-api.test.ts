import { afterEach, describe, expect, it, vi } from "vitest";
import { criarPortasPdmApi } from "@/lib/api/pdm-api";
import pdm from "@/mocks/dados/pdm.json";
vi.mock("@/lib/auth/sessao", () => ({ obterToken: async () => "test-access-token" }));
afterEach(() => vi.unstubAllGlobals());
describe("PDM API ports", () => {
  it("loads the server schema and encodes the query without mock fallback", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(pdm)))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ classe: pdm.classes[0], score: 4.2, termos: ["PARAFUSO"] }])));
    vi.stubGlobal("fetch", fetcher);
    const ports = criarPortasPdmApi();
    expect((await ports.pdm.carregar()).classes).toHaveLength(pdm.classes.length);
    const result = await ports.buscaClasses.buscar("a & b");
    expect(fetcher.mock.calls[1][0]).toBe("/api/gw/v1/pdm/classes?q=a%20%26%20b&limite=10");
    expect(result[0].score).toBe(4.2);
  });
  it("preserves semantic method and raw cosine instead of treating it as confidence", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify([
      { classe: pdm.classes[0], score: -0.1, termos: [], metodo: "semantic" }
    ]))));
    const result = await criarPortasPdmApi().buscaClasses.buscar("description");
    expect(result[0].metodo).toBe("semantic");
    expect(result[0].score).toBe(-0.1);
  });
  it("rejects unauthorized responses instead of returning mock data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    await expect(criarPortasPdmApi().pdm.carregar()).rejects.toMatchObject({ codigo: "NAO_AUTENTICADO" });
  });
  it("rejects malformed schemas", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ classes: [{id:"x"}], regras: [] }))));
    await expect(criarPortasPdmApi().pdm.carregar()).rejects.toMatchObject({codigo:"RESPOSTA_INESPERADA"});
  });
});
