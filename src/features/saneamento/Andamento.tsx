"use client";

import { CheckCircleIcon, CircleIcon, ClockIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

import { descreverPasso, emAndamento, type TomPasso } from "@/features/saneamento/passos";
import type { PassoAgente, Saneamento } from "@/lib/api/tipos";

function decorrido(desde: string | null, agora: number): string {
  const inicio = desde ? new Date(desde).getTime() : NaN;
  const s = Number.isNaN(inicio) ? 0 : Math.max(0, Math.floor((agora - inicio) / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

const ICONE: Record<TomPasso, typeof CheckCircleIcon> = { ok: CheckCircleIcon, erro: WarningCircleIcon, neutro: CircleIcon };
const COR: Record<TomPasso, string> = { ok: "text-ok", erro: "text-danger", neutro: "text-faint" };

/** The run in progress: elapsed time, what the agent is doing and every audited step so far. */
export function Andamento({ execucao, passos }: { execucao: Saneamento; passos: PassoAgente[] }) {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const linhas = passos.map(descreverPasso);
  const atual = execucao.modo === "agente" ? emAndamento(passos, execucao.status) : execucao.status === "na_fila" ? "Aguardando outro saneamento terminar" : "Saneando a base com a PDM, sem agente. Na base completa, leva cerca de 2 minutos";
  return (
    <section aria-labelledby="saneamento-andamento" className="flex flex-col gap-4 rounded-3 border border-line bg-surface p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="saneamento-andamento" className="type-h2 text-text">
            {execucao.status === "na_fila" ? "Na fila" : "Saneando a base"}
          </h2>
          <p className="mt-1 max-w-[72ch] text-body text-muted">
            {execucao.modo === "agente"
              ? "O agente escolhe as ferramentas; quem decide o que é duplicata é a regra 10 da PDM."
              : "Saneamento direto: mesmas regras da PDM, sem modelo de linguagem."}
          </p>
        </div>
        <span className="inline-flex h-8 items-center gap-1.5 rounded-2 border border-line bg-raised px-2.5 text-body text-muted">
          <ClockIcon size={16} aria-hidden />
          <span className="sr-only">Tempo decorrido:</span>
          <span className="num type-code-lg text-text">{decorrido(execucao.iniciadoEm ?? execucao.criadoEm, agora)}</span>
        </span>
      </div>

      <div role="progressbar" aria-label="Saneamento em andamento" aria-busy="true" className="relative h-1.5 overflow-hidden rounded-full bg-line">
        <motion.div
          className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-accent"
          initial={{ x: "-100%" }}
          animate={{ x: "250%" }}
          transition={{ duration: 1.6, ease: [0.32, 0.72, 0, 1], repeat: Infinity }}
        />
      </div>

      <p aria-live="polite" className="flex items-center gap-2 text-body font-semibold text-text">
        <span aria-hidden className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-accent border-r-transparent" />
        {atual ?? "Finalizando"}
      </p>

      {linhas.length > 0 ? (
        <ol aria-label="Passos do agente" className="flex flex-col border-t border-line">
          <AnimatePresence initial={false}>
            {linhas.map((l) => {
              const Icone = ICONE[l.tom];
              return (
                <motion.li
                  key={l.chave}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="grid grid-cols-[auto_auto_1fr] items-start gap-x-3 border-b border-line py-2.5"
                >
                  <time dateTime={l.hora} className="num type-code pt-px text-faint">
                    {l.hora}
                  </time>
                  <Icone size={16} weight={l.tom === "neutro" ? "regular" : "bold"} aria-hidden className={`mt-0.5 ${COR[l.tom]}`} />
                  <span className="min-w-0">
                    <span className="text-body text-text">{l.titulo}</span>
                    {l.tom === "erro" ? <span className="sr-only"> (falha)</span> : null}
                    {l.detalhe ? <span className="block text-caption text-muted">{l.detalhe}</span> : null}
                  </span>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      ) : null}
    </section>
  );
}
