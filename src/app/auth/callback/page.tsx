"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/Button";
import { finishLogin, login } from "@/lib/auth/sessao";

export default function AuthCallback() {
  const router = useRouter();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void finishLogin(window.location.href).then(() => { if (active) router.replace("/cadastro"); })
      .catch(() => { if (active) setError("Não foi possível confirmar o login. Entre novamente."); });
    return () => { active = false; };
  }, [router]);

  return (
    <section className="space-y-4" aria-labelledby="login-title">
      <h1 id="login-title" className="type-h1">Entrar</h1>
      {error ? <>
        <p role="alert" className="text-danger">{error}</p>
        <Button onClick={() => { void login().catch(() => setError("Login indisponível. Tente novamente mais tarde.")); }}>Tentar novamente</Button>
      </> : <p role="status">Confirmando seu login…</p>}
    </section>
  );
}
