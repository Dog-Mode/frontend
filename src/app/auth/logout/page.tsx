"use client";

import { useEffect, useState } from "react";

import { clearSession } from "@/lib/auth/sessao";

export default function AuthLogout() {
  const [message, setMessage] = useState("Encerrando sua sessão…");
  useEffect(() => {
    void clearSession().then(() => setMessage("Você saiu. Use Entrar para iniciar uma nova sessão."))
      .catch(() => setMessage("Não foi possível encerrar a sessão. Feche esta aba."));
  }, []);
  return <section className="space-y-4">
    <h1 className="type-h1">Sessão encerrada</h1>
    <p role="status">{message}</p>
  </section>;
}
