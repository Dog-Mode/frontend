import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const factories = vi.hoisted(() => ({
  api: vi.fn(() => ({ modo: "api" })),
  mock: vi.fn(() => ({ modo: "mock" })),
}));
vi.mock("@/lib/api/adaptador-api", () => ({ criarPortasApi: factories.api }));
vi.mock("@/mocks/adaptador", () => ({ criarPortasMock: factories.mock }));

beforeEach(() => { vi.resetModules(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("runtime data configuration", () => {
  it.each(["api", "mock"])("uses only the explicitly selected %s adapter", async (modo) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ modo }))));
    const { obterPortas } = await import("@/lib/api/portas");
    expect((await obterPortas()).modo).toBe(modo);
    expect(factories.mock).toHaveBeenCalledTimes(modo === "mock" ? 1 : 0);
  });

  it.each([new Response("unavailable", { status: 503 }), new Response('{}'), new Response('not-json')])(
    "rejects unavailable or malformed config without loading mock data", async (response) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
      const { obterPortas } = await import("@/lib/api/portas");
      await expect(obterPortas()).rejects.toThrow();
      expect(factories.mock).not.toHaveBeenCalled();
    },
  );

  it("shows a retryable error and recovers after a network failure", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(new Response('{"modo":"api"}'));
    vi.stubGlobal("fetch", fetcher);
    const { PortasProvider, usePortas } = await import("@/lib/api/portas");
    function Probe() { return <span>{usePortas()?.modo ?? "carregando"}</span>; }
    render(<PortasProvider><Probe /></PortasProvider>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível");
    expect(factories.mock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("api")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
