"use client";
import { useEffect, useRef, useState } from "react";
import { concluirLogin } from "@/lib/auth/sessao";
export default function Callback() {
  const started = useRef(false), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (started.current) return; started.current = true;
    const query = window.location.search;
    window.history.replaceState(null, "", "/auth/callback");
    void concluirLogin(query).then(() => window.location.replace("/cadastro")).catch((e: unknown) =>
      setError(e instanceof Error ? e.message : "Não foi possível concluir o login."));
  }, []);
  return <section className="p-6"><h1 className="type-h1">Entrando</h1>
    {error ? <><p role="alert">{error}</p><a href="/cadastro">Voltar ao cadastro</a></> : <p role="status">Verificando sessão…</p>}</section>;
}
