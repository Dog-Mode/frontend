import {
  CheckCircleIcon,
  CopyIcon,
  InfoIcon,
  ProhibitIcon,
  QuestionIcon,
  WarningCircleIcon,
  WrenchIcon,
} from "@phosphor-icons/react";
import type { ComponentType } from "react";

export type Status =
  | "CADASTRADO"
  | "JA_EXISTE"
  | "POSSIVEL_DUPLICATA"
  | "FALTA_INFORMACAO"
  | "FORA_DO_PDM"
  | "SERVICO"
  | "EM_PROCESSAMENTO";

type Tom = "ok" | "warn" | "danger" | "neutro" | "accent";

const STATUS: Record<Status, { rotulo: string; tom: Tom; Icone: ComponentType<{ size?: number; weight?: "regular" | "bold" | "fill"; "aria-hidden"?: boolean }> }> = {
  CADASTRADO: { rotulo: "Cadastrado", tom: "ok", Icone: CheckCircleIcon },
  JA_EXISTE: { rotulo: "Já existe", tom: "accent", Icone: CopyIcon },
  POSSIVEL_DUPLICATA: { rotulo: "Possível duplicata", tom: "warn", Icone: WarningCircleIcon },
  FALTA_INFORMACAO: { rotulo: "Falta informação", tom: "warn", Icone: QuestionIcon },
  FORA_DO_PDM: { rotulo: "Fora do PDM", tom: "neutro", Icone: ProhibitIcon },
  SERVICO: { rotulo: "Serviço", tom: "neutro", Icone: WrenchIcon },
  EM_PROCESSAMENTO: { rotulo: "Em processamento", tom: "neutro", Icone: InfoIcon },
};

const TONS: Record<Tom, string> = {
  ok: "text-ok bg-ok-wash border-ok/40",
  warn: "text-warn bg-warn-wash border-warn/40",
  danger: "text-danger bg-danger-wash border-danger/40",
  neutro: "text-muted bg-raised border-line",
  accent: "text-accent-strong bg-accent-wash border-accent/40",
};

export function StatusBadge({ status, tamanho = "md" }: { status: Status; tamanho?: "md" | "sm" }) {
  const { rotulo, tom, Icone } = STATUS[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-1 border font-semibold whitespace-nowrap ${TONS[tom]} ${
        tamanho === "md" ? "h-7 px-2.5 text-body" : "h-6 px-2 text-caption"
      }`}
    >
      <Icone size={tamanho === "md" ? 16 : 14} weight="bold" aria-hidden />
      {rotulo}
    </span>
  );
}

export function rotuloStatus(status: Status): string {
  return STATUS[status].rotulo;
}
