"use client";
import { useEffect, useState } from "react";
import { iniciarLogin, possuiSessao, sair } from "@/lib/auth/sessao";
import { Button } from "@/components/ui/Button";
export function AuthControl() {
  const [connected, setConnected] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const update = () => setConnected(possuiSessao()); update();
    window.addEventListener("dogmode:auth", update);
    return () => window.removeEventListener("dogmode:auth", update);
  }, []);
  return <div><Button onClick={() => { setError(null); void (connected ? sair() : iniciarLogin()).catch((e: unknown) =>
    setError(e instanceof Error ? e.message : "Não foi possível entrar.")); }}>{connected ? "Sair" : "Entrar"}</Button>
    {error && <p role="alert" className="text-caption text-danger">{error}</p>}</div>;
}
