import { WarningCircleIcon } from "@phosphor-icons/react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export interface FieldProps {
  id: string;
  rotulo: string;
  obrigatorio?: boolean;
  dica?: ReactNode;
  erro?: string | null;
  /** Rendered after the label (origin tag, counter). */
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Label, hint and error wired to the control through aria-describedby. */
export function Field({ id, rotulo, obrigatorio, dica, erro, extra, children, className = "" }: FieldProps) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <div className="flex min-h-5 items-center justify-between gap-2">
        <label htmlFor={id} className="text-body font-semibold text-text">
          {rotulo}
          {obrigatorio ? (
            <span className="ml-1 text-muted" aria-hidden>
              *
            </span>
          ) : null}
          {obrigatorio ? <span className="sr-only"> (obrigatório)</span> : null}
        </label>
        {extra}
      </div>
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="flex items-start gap-1 text-caption text-danger">
          <WarningCircleIcon size={14} weight="bold" aria-hidden className="mt-px shrink-0" />
          <span>{erro}</span>
        </p>
      ) : dica ? (
        <p id={`${id}-dica`} className="text-caption text-muted">
          {dica}
        </p>
      ) : null}
    </div>
  );
}

export function descritoPor(id: string, erro?: string | null, dica?: ReactNode): string | undefined {
  if (erro) return `${id}-erro`;
  if (dica) return `${id}-dica`;
  return undefined;
}

const CONTROLE =
  "w-full min-w-0 rounded-2 border bg-surface px-3 text-input text-text placeholder:text-faint transition-[border-color,box-shadow] duration-(--d-base) ease-standard hover:border-accent/70 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:bg-raised disabled:text-faint";

function borda(invalido?: boolean): string {
  return invalido ? "border-danger" : "border-line-strong";
}

export function TextInput({ invalido, className = "", ...p }: InputHTMLAttributes<HTMLInputElement> & { invalido?: boolean }) {
  return <input aria-invalid={invalido || undefined} className={`h-10 ${CONTROLE} ${borda(invalido)} ${className}`} {...p} />;
}

export function TextArea({ invalido, className = "", ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalido?: boolean }) {
  return <textarea aria-invalid={invalido || undefined} className={`min-h-20 py-2 ${CONTROLE} ${borda(invalido)} ${className}`} {...p} />;
}

export function Select({ invalido, className = "", children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { invalido?: boolean }) {
  return (
    <div className="relative min-w-0">
      <select
        aria-invalid={invalido || undefined}
        className={`h-10 appearance-none pr-9 ${CONTROLE} ${borda(invalido)} ${className}`}
        {...p}
      >
        {children}
      </select>
      <svg aria-hidden viewBox="0 0 12 12" className="pointer-events-none absolute top-1/2 right-3 size-3 -translate-y-1/2 text-muted">
        <path d="M2 4.5 6 8l4-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </div>
  );
}
