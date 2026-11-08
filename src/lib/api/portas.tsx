"use client";

/**
 * Chooses the adapter at runtime from /api/config, so mock and API modes share one build. The
 * adapters are imported lazily: API mode never downloads the mock base unless a mocked port is used.
 */

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import type { ConfigPublica } from "@/lib/config";
import type { Portas } from "@/lib/api/tipos";

let promessa: Promise<Portas> | null = null;

async function lerConfig(): Promise<ConfigPublica> {
  const r = await fetch("/api/config", { cache: "no-store" });
  if (!r.ok) throw new Error("Application configuration unavailable");
  const dados: unknown = await r.json();
  if (typeof dados !== "object" || dados === null ||
      !["api", "mock"].includes(String((dados as ConfigPublica).modo))) {
    throw new Error("Invalid application configuration");
  }
  return { modo: (dados as ConfigPublica).modo, testePdmLocal: (dados as ConfigPublica).testePdmLocal === true };
}

export function obterPortas(): Promise<Portas> {
  promessa ??= lerConfig().then(async ({ modo, testePdmLocal }) => {
    if (modo === "api") return { ...(await import("@/lib/api/adaptador-api")).criarPortasApi(), testePdmLocal };
    return (await import("@/mocks/adaptador")).criarPortasMock();
  }).catch((error: unknown) => {
    promessa = null;
    console.warn("Application configuration unavailable");
    throw error;
  });
  return promessa;
}

const Contexto = createContext<Portas | null>(null);

export function PortasProvider({ children, portas: inicial }: { children: ReactNode; portas?: Portas }) {
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const [portas, setPortas] = useState<Portas | null>(inicial ?? null);
  useEffect(() => {
    if (inicial) return;
    let vivo = true;
    void obterPortas().then((p) => {
      if (vivo) setPortas(p);
    }).catch(() => {
      if (vivo) setErro(true);
    });
    return () => {
      vivo = false;
    };
  }, [inicial, tentativa]);
  return <Contexto.Provider value={portas}>
    {erro ? <div role="alert" className="p-4 text-body text-danger">
      <p>Não foi possível carregar a aplicação. Tente novamente.</p>
      <Button onClick={() => { setErro(false); setTentativa((n) => n + 1); }}>Tentar novamente</Button>
    </div> : null}
    {children}
  </Contexto.Provider>;
}

/** Null until the configuration arrives (a few ms); screens render their static parts meanwhile. */
export function usePortas(): Portas | null {
  return useContext(Contexto);
}
