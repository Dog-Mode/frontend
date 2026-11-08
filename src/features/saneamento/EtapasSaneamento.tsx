"use client";

import { CheckIcon } from "@phosphor-icons/react";
import { motion } from "motion/react";

export const ETAPAS = ["Arquivos", "Saneamento", "Resultado"] as const;

/** The three real stages of a run; the marker slides to the current one (design §4, item 4). */
export function EtapasSaneamento({ atual }: { atual: number }) {
  return (
    <ol aria-label="Etapas do saneamento" className="flex flex-wrap gap-x-6 gap-y-2 border-b border-line">
      {ETAPAS.map((rotulo, i) => {
        const feita = i < atual;
        const ativa = i === atual;
        return (
          <li key={rotulo} aria-current={ativa ? "step" : undefined} className="relative flex items-center gap-2 pb-2.5">
            <span
              className={`num inline-flex size-6 items-center justify-center rounded-full border text-caption font-semibold ${
                feita ? "border-accent bg-accent text-accent-ink" : ativa ? "border-accent text-accent-strong" : "border-line-strong text-faint"
              }`}
            >
              {feita ? <CheckIcon size={13} weight="bold" aria-hidden /> : i + 1}
            </span>
            <span className={`text-body font-semibold ${ativa ? "text-text" : feita ? "text-muted" : "text-faint"}`}>
              {rotulo}
              {feita ? <span className="sr-only"> (concluída)</span> : null}
            </span>
            {ativa ? (
              <motion.span
                layoutId="etapa-saneamento"
                aria-hidden
                className="absolute inset-x-0 -bottom-px h-0.5 bg-accent"
                transition={{ duration: 0.36, ease: [0.32, 0.72, 0, 1] }}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
