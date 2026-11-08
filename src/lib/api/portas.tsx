"use client";

/**
 * Chooses the adapter at runtime from /api/config, so mock and API modes share one build. The
 * adapters are imported lazily: API mode never downloads the mock base unless a mocked port is used.
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import type { ConfigPublica } from "@/lib/config";
import type { Portas } from "@/lib/api/tipos";

let promessa: Promise<Portas> | null = null;

async function lerConfig(): Promise<ConfigPublica> {
  try {
    const r = await fetch("/api/config", { cache: "no-store" });
    if (r.ok) {
      const dados: unknown = await r.json();
      if (typeof dados === "object" && dados !== null && (dados as ConfigPublica).modo === "api") return { modo: "api", testePdmLocal: (dados as ConfigPublica).testePdmLocal === true };
    } else {
      console.warn("GET /api/config answered %d; using mock data", r.status);
    }
  } catch (e) {
    console.warn("GET /api/config failed; using mock data", e);
  }
  return { modo: "mock" };
}

export function obterPortas(): Promise<Portas> {
  promessa ??= lerConfig().then(async ({ modo, testePdmLocal }) => {
    if (modo === "api") return { ...(await import("@/lib/api/adaptador-api")).criarPortasApi(), testePdmLocal };
    return (await import("@/mocks/adaptador")).criarPortasMock();
  });
  return promessa;
}

const Contexto = createContext<Portas | null>(null);

export function PortasProvider({ children, portas: inicial }: { children: ReactNode; portas?: Portas }) {
  const [portas, setPortas] = useState<Portas | null>(inicial ?? null);
  useEffect(() => {
    if (inicial) return;
    let vivo = true;
    void obterPortas().then((p) => {
      if (vivo) setPortas(p);
    });
    return () => {
      vivo = false;
    };
  }, [inicial]);
  return <Contexto.Provider value={portas}>{children}</Contexto.Provider>;
}

/** Null until the configuration arrives (a few ms); screens render their static parts meanwhile. */
export function usePortas(): Portas | null {
  return useContext(Contexto);
}
