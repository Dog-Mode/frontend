import { CheckIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

export interface EtapaProps {
  numero: number;
  titulo: string;
  descricao?: string;
  concluida?: boolean;
  /** Right side of the heading (origin tag, action). */
  extra?: ReactNode;
  children: ReactNode;
  id?: string;
}

/** One step of the registration. The number is real: the steps are the pipeline sequence. */
export function Etapa({ numero, titulo, descricao, concluida, extra, children, id }: EtapaProps) {
  const tituloId = `${id ?? `etapa-${numero}`}-titulo`;
  return (
    <section id={id} aria-labelledby={tituloId} className="scroll-mt-48 rounded-3 border border-line bg-surface">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3.5 md:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden
            className={`type-code mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-1 border text-[12px] ${
              concluida ? "border-accent bg-accent text-accent-ink" : "border-line-strong text-muted"
            }`}
          >
            {concluida ? <CheckIcon size={14} weight="bold" /> : numero}
          </span>
          <div className="min-w-0">
            <h2 id={tituloId} className="type-h2 text-text">
              <span className="sr-only">Etapa {numero}: </span>
              {titulo}
              {concluida ? <span className="sr-only"> (concluída)</span> : null}
            </h2>
            {descricao ? <p className="mt-0.5 max-w-[72ch] text-body text-muted">{descricao}</p> : null}
          </div>
        </div>
        {extra}
      </header>
      <div className="px-4 py-4 md:px-5 md:py-5">{children}</div>
    </section>
  );
}
