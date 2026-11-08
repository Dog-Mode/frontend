"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/Button";
import { login, logout, sessionStatus, subscribeSession } from "@/lib/auth/sessao";

export function SessionControls() {
  const path = usePathname();
  const [session, setSession] = useState<{ configured: boolean; email: string | null } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const update = () => {
      void sessionStatus().then((value) => { if (active) setSession(value); })
        .catch(() => { if (active) setError("Login indisponível."); });
    };
    const unsubscribe = subscribeSession(update);
    update();
    return () => { active = false; unsubscribe(); };
  }, []);

  async function act() {
    setBusy(true);
    setError("");
    try {
      await (session?.email ? logout() : login());
    } catch {
      setError("Não foi possível continuar. Tente novamente.");
      setBusy(false);
    }
  }

  if (path === "/auth/callback") return null;
  return (
    <div className="flex items-center gap-2">
      {error ? <span role="alert" className="text-caption text-danger">{error}</span> : null}
      {session?.configured ? (
        <Button tamanho="sm" carregando={busy} onClick={() => void act()} title={session.email ?? undefined}>
          {session.email ? "Sair" : "Entrar"}
        </Button>
      ) : null}
    </div>
  );
}
