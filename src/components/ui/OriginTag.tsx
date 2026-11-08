import {
  BookOpenTextIcon,
  ChatTextIcon,
  CpuIcon,
  DatabaseIcon,
  FileTextIcon,
  IdentificationBadgeIcon,
  PencilSimpleLineIcon,
} from "@phosphor-icons/react";
import type { ComponentType } from "react";

import type { Origem } from "@/lib/api/tipos";

const ORIGENS: Record<Origem, { rotulo: string; Icone: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }> = {
  formulario: { rotulo: "Formulário", Icone: PencilSimpleLineIcon },
  pedido: { rotulo: "Pedido", Icone: ChatTextIcon },
  pdm: { rotulo: "PDM", Icone: BookOpenTextIcon },
  sistema: { rotulo: "Sistema", Icone: CpuIcon },
  base: { rotulo: "Base", Icone: DatabaseIcon },
  catalogo: { rotulo: "Catálogo", Icone: FileTextIcon },
  identidade: { rotulo: "Identidade", Icone: IdentificationBadgeIcon },
};

export interface OriginTagProps {
  origem: Origem;
  /** Rule or source detail, read by screen readers and shown on hover. */
  detalhe?: string;
}

/** Where a value came from. Neutral on purpose: colour is reserved for state. */
export function OriginTag({ origem, detalhe }: OriginTagProps) {
  const { rotulo, Icone } = ORIGENS[origem];
  return (
    <span
      title={detalhe}
      className="inline-flex h-5 shrink-0 items-center gap-1 rounded-1 border border-line px-1.5 text-caption leading-none font-medium text-muted"
    >
      <Icone size={12} aria-hidden />
      <span>{rotulo}</span>
      {detalhe ? <span className="sr-only">: {detalhe}</span> : null}
    </span>
  );
}
