import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variante = "primary" | "secondary" | "ghost" | "danger";
type Tamanho = "md" | "sm";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  tamanho?: Tamanho;
  icone?: ReactNode;
  carregando?: boolean;
}

const VARIANTES: Record<Variante, string> = {
  primary:
    "bg-accent text-accent-ink border-accent hover:bg-accent-strong hover:border-accent-strong disabled:bg-raised disabled:text-faint disabled:border-line",
  secondary: "bg-surface text-text border-line-strong hover:border-accent hover:text-accent-strong disabled:text-faint disabled:border-line",
  ghost: "bg-transparent text-muted border-transparent hover:text-text hover:bg-raised disabled:text-faint",
  danger: "bg-surface text-danger border-danger/60 hover:bg-danger-wash disabled:text-faint disabled:border-line",
};

const TAMANHOS: Record<Tamanho, string> = {
  md: "h-10 px-4 gap-2 text-body",
  sm: "h-8 px-3 gap-1.5 text-caption",
};

export function Button({
  variante = "secondary",
  tamanho = "md",
  icone,
  carregando = false,
  className = "",
  children,
  disabled,
  type = "button",
  ...resto
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-2 border font-semibold whitespace-nowrap transition-[background-color,border-color,color,transform] duration-(--d-fast) ease-standard active:translate-y-px disabled:cursor-not-allowed disabled:active:translate-y-0 ${VARIANTES[variante]} ${TAMANHOS[tamanho]} ${className}`}
      {...resto}
    >
      {carregando ? <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" /> : icone}
      {children}
    </button>
  );
}
