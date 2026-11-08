"use client";

import { AnimatePresence, motion } from "motion/react";

import { OriginTag } from "@/components/ui/OriginTag";
import type { SegmentoEspec } from "@/lib/pdm/descricao";
import { LIMITE_DESCRICAO_CURTA, type DescricaoCurta } from "@/lib/pdm/descricao";

export interface SpecStripProps {
  segmentos: SegmentoEspec[];
  longa: string;
  curta: DescricaoCurta | null;
}

const RISCO = { duration: 0.56, ease: [0.22, 1, 0.36, 1] as const };

function Segmento({ s }: { s: SegmentoEspec }) {
  const preenchido = Boolean(s.valor);
  const rotulo = s.atributo ?? "ITEM";
  return (
    <span
      className={`relative inline-flex h-9 shrink-0 items-center gap-1.5 overflow-hidden rounded-1 border px-2 transition-[border-color,background-color] duration-(--d-base) ${
        preenchido ? "border-line bg-raised" : s.pendente ? "border-dashed border-line" : "border-dashed border-line-strong"
      }`}
      data-preenchido={preenchido || undefined}
    >
      {s.atributo ? (
        <span className={`type-code text-[11px] ${preenchido ? "text-muted" : "text-faint"}`}>{s.atributo}</span>
      ) : null}
      <AnimatePresence mode="popLayout" initial={false}>
        {preenchido ? (
          <motion.span
            key={s.valor}
            className="type-code font-medium whitespace-nowrap text-text"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.15 } }}
            transition={RISCO}
          >
            {s.valor}
          </motion.span>
        ) : (
          <motion.span key="vazio" className="type-code text-faint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {s.pendente ? "depende" : s.atributo ? "·····" : rotulo}
          </motion.span>
        )}
      </AnimatePresence>
      {!preenchido && s.obrigatorio && !s.pendente ? (
        <span aria-hidden className="absolute top-1 right-1 size-1 rounded-full bg-accent" />
      ) : null}
      {preenchido ? (
        // The scribed line: re-drawn each time the value changes.
        <motion.span
          key={`risco-${s.valor}`}
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={RISCO}
        />
      ) : null}
    </span>
  );
}

export function SpecStrip({ segmentos, longa, curta }: SpecStripProps) {
  const preenchidos = segmentos.filter((s) => s.valor).length;
  const restantes = curta ? LIMITE_DESCRICAO_CURTA - curta.texto.length : LIMITE_DESCRICAO_CURTA;
  return (
    <section
      aria-labelledby="faixa-titulo"
      // Sticky only from 768 px: on a phone it would eat a third of the screen while typing.
      className="z-20 rounded-3 border border-line bg-sunken/95 p-3 backdrop-blur-sm md:sticky md:top-[calc(var(--header-h)+8px)] md:p-4"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <div className="flex items-center gap-2">
          <h2 id="faixa-titulo" className="text-body font-semibold text-text">
            Descrição padronizada
          </h2>
          <OriginTag origem="sistema" detalhe="montada dos atributos na ordem do PDM (regras 1 e 2)" />
        </div>
        {segmentos.length > 0 ? (
          <p className="num text-caption text-muted">
            {preenchidos} de {segmentos.length} segmentos riscados
          </p>
        ) : null}
      </div>
      {segmentos.length === 0 ? (
        <p className="flex h-9 items-center rounded-1 border border-dashed border-line-strong px-3 text-body text-faint">
          Escolha a classe PDM para montar a descrição.
        </p>
      ) : (
        <div
          role="group"
          aria-label="Segmentos da descrição longa"
          className="-mx-1 flex snap-x items-center gap-1 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible md:pb-0"
        >
          {segmentos.map((s, i) => (
            <span key={s.atributo ?? "item"} className="flex shrink-0 snap-start items-center gap-1">
              {i > 0 ? (
                <span aria-hidden className="type-code text-faint">
                  ;
                </span>
              ) : null}
              <Segmento s={s} />
            </span>
          ))}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {longa ? `Descrição longa: ${longa}` : ""}
      </p>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-line pt-2.5">
        <span className="text-caption font-semibold text-muted">Descrição curta</span>
        <span className="type-code min-w-0 flex-1 truncate text-text" data-testid="descricao-curta">
          {curta?.texto || <span className="font-sans text-body text-faint">aguardando atributos</span>}
        </span>
        <span
          className={`num type-code text-[12px] ${curta?.truncada ? "text-warn" : restantes < 0 ? "text-danger" : "text-muted"}`}
          aria-label={`${curta?.texto.length ?? 0} de ${LIMITE_DESCRICAO_CURTA} caracteres`}
        >
          {String(curta?.texto.length ?? 0).padStart(2, "0")}/{LIMITE_DESCRICAO_CURTA}
        </span>
        {curta?.truncada ? (
          <span className="basis-full text-caption text-warn">
            Truncada em {LIMITE_DESCRICAO_CURTA} caracteres na última palavra inteira.
            <span className="hidden md:inline">
              {" "}
              Texto completo: <span className="type-code">{curta.completa}</span>
            </span>
          </span>
        ) : null}
      </div>
    </section>
  );
}
