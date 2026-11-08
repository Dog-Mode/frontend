"use client";

import { useId } from "react";

export interface SegmentedProps {
  nome: string;
  rotulo: string;
  opcoes: readonly string[];
  valor: string;
  onChange: (valor: string) => void;
  obrigatorio?: boolean;
  /** Values are PDM codes (mono) or plain words. */
  codigo?: boolean;
  descricao?: string;
}

/** A radio group drawn as segments; arrow keys move between options natively. */
export function Segmented({ nome, rotulo, opcoes, valor, onChange, obrigatorio, codigo, descricao }: SegmentedProps) {
  const id = useId();
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5" aria-describedby={descricao ? `${id}-d` : undefined}>
      <legend className="mb-1.5 text-body font-semibold text-text">
        {rotulo}
        {obrigatorio ? (
          <>
            <span className="ml-1 text-muted" aria-hidden>
              *
            </span>
            <span className="sr-only"> (obrigatório)</span>
          </>
        ) : null}
      </legend>
      <div className="flex flex-wrap gap-1">
        {opcoes.map((op) => {
          const marcado = op === valor;
          return (
            <label
              key={op}
              className={`relative inline-flex min-h-10 cursor-pointer items-center rounded-2 border px-3 transition-[border-color,background-color,color] duration-(--d-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
                marcado ? "border-accent bg-accent-wash text-text" : "border-line-strong bg-surface text-muted hover:border-accent/70 hover:text-text"
              }`}
            >
              <input
                type="radio"
                name={`${nome}-${id}`}
                value={op}
                checked={marcado}
                onChange={() => onChange(op)}
                className="sr-only"
              />
              <span className={codigo ? "type-code" : "text-body font-medium"}>{op}</span>
              {marcado ? <span aria-hidden className="absolute inset-x-1.5 bottom-0 h-0.5 bg-accent" /> : null}
            </label>
          );
        })}
      </div>
      {descricao ? (
        <p id={`${id}-d`} className="text-caption text-muted">
          {descricao}
        </p>
      ) : null}
    </fieldset>
  );
}
