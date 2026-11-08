"use client";

import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

import { usePortas } from "@/lib/api/portas";
import type { ClasseSugestao } from "@/lib/api/tipos";
import { rotuloClasse } from "@/lib/pdm/classe";
import type { ClassePdm } from "@/lib/pdm/types";

// Phrases taken from 02_pedidos_cadastro, so the hint speaks the requester's language.
const EXEMPLOS = ["rolamento de esferas", "valvula esfera inox", "filtro hidraulico hydac", "parafuso sextavado"];

type Fase = "vazio" | "curto" | "carregando" | "resultados" | "sem_resultados" | "erro";

export interface ClassSearchProps {
  onEscolher: (classe: ClassePdm) => void;
  /** Focus the input on mount (used by "Trocar classe"). */
  focar?: boolean;
}

export function SimilarityMeter({ valor, atraso = 0 }: { valor: number; atraso?: number }) {
  const reduzir = useReducedMotion();
  const pct = Math.round(valor * 100);
  return (
    <span className="flex items-center gap-2" aria-label={`similaridade ${pct}%`}>
      <span aria-hidden className="relative h-1.5 w-14 overflow-hidden rounded-full bg-line">
        <motion.span
          className="absolute inset-y-0 left-0 origin-left rounded-full bg-accent"
          style={{ width: `${pct}%` }}
          initial={reduzir ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.36, delay: atraso, ease: [0.22, 1, 0.36, 1] }}
        />
      </span>
      <span aria-hidden className="num type-code w-9 text-right text-[12px] text-muted">
        {pct}%
      </span>
    </span>
  );
}

export function ClassSearch({ onEscolher, focar = false }: ClassSearchProps) {
  const portas = usePortas();
  const id = useId();
  const listaId = `${id}-lista`;
  const entrada = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [aberto, setAberto] = useState(false);
  // The answer remembers which query it belongs to; the phase is derived, so a stale answer
  // never shows for a newer query.
  const [resposta, setResposta] = useState<{ consulta: string; sugestoes: ClasseSugestao[]; erro: boolean } | null>(null);
  const [ativo, setAtivo] = useState(-1);
  const [viaTeclado, setViaTeclado] = useState(false);
  const consulta = texto.trim();
  const fase: Fase = !consulta
    ? "vazio"
    : consulta.length < 2 ? "curto" : resposta?.consulta !== consulta
      ? "carregando"
      : resposta.erro
        ? "erro"
        : resposta.sugestoes.length > 0
          ? "resultados"
          : "sem_resultados";
  const sugestoes = fase === "resultados" && resposta ? resposta.sugestoes : [];

  useEffect(() => {
    if (focar) entrada.current?.focus();
  }, [focar]);

  useEffect(() => {
    if (consulta.length < 2 || !portas) return;
    const controle = new AbortController();
    const espera = setTimeout(() => {
      portas.buscaClasses
        .buscar(consulta, controle.signal)
        .then((r) => {
          setResposta({ consulta, sugestoes: r, erro: false });
          setAtivo(r.length > 0 ? 0 : -1);
        })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === "AbortError") return;
          console.error("Class search failed", e);
          setResposta({ consulta, sugestoes: [], erro: true });
        });
    }, 220);
    return () => {
      clearTimeout(espera);
      controle.abort();
    };
  }, [consulta, portas]);

  function escolher(s: ClasseSugestao) {
    onEscolher(s.classe);
    setAberto(false);
  }

  function aoTeclar(ev: KeyboardEvent<HTMLInputElement>) {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      setAberto(true);
      setViaTeclado(true);
      if (sugestoes.length === 0) return;
      const passo = ev.key === "ArrowDown" ? 1 : -1;
      setAtivo((a) => (a + passo + sugestoes.length) % sugestoes.length);
    } else if (ev.key === "Home" && aberto && sugestoes.length) {
      ev.preventDefault();
      setAtivo(0);
    } else if (ev.key === "End" && aberto && sugestoes.length) {
      ev.preventDefault();
      setAtivo(sugestoes.length - 1);
    } else if (ev.key === "Enter") {
      const s = sugestoes[ativo];
      if (aberto && s) {
        ev.preventDefault();
        escolher(s);
      }
    } else if (ev.key === "Escape") {
      if (aberto) {
        ev.preventDefault();
        setAberto(false);
      } else if (texto) {
        setTexto("");
      }
    }
  }

  const mostrar = aberto && texto.trim().length > 0;
  const opcaoAtiva = mostrar && fase === "resultados" && ativo >= 0 ? `${id}-op-${ativo}` : undefined;

  return (
    <div className="relative">
      <label htmlFor={`${id}-entrada`} className="mb-1.5 block text-body font-semibold text-text">
        O que é o material?
        <span className="ml-1 text-muted" aria-hidden>
          *
        </span>
      </label>
      <div className="relative">
        <MagnifyingGlassIcon size={18} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          ref={entrada}
          id={`${id}-entrada`}
          type="text"
          role="combobox"
          aria-expanded={mostrar}
          aria-controls={listaId}
          aria-autocomplete="list"
          aria-activedescendant={opcaoAtiva}
          aria-describedby={`${id}-dica`}
          autoComplete="off"
          spellCheck={false}
          value={texto}
          placeholder="Descreva com as palavras do pedido"
          onChange={(ev) => {
            setTexto(ev.target.value);
            setAberto(true);
            setViaTeclado(false);
          }}
          onFocus={() => setAberto(true)}
          onBlur={() => setTimeout(() => setAberto(false), 120)}
          onKeyDown={aoTeclar}
          className="h-12 w-full rounded-2 border border-line-strong bg-surface pr-10 pl-10 text-input text-text placeholder:text-faint transition-[border-color,box-shadow] duration-(--d-base) hover:border-accent/70 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
        />
        {texto ? (
          <button
            type="button"
            aria-label="Limpar busca"
            onClick={() => {
              setTexto("");
              entrada.current?.focus();
            }}
            className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-1 text-muted hover:text-text"
          >
            <XIcon size={16} aria-hidden />
          </button>
        ) : null}
      </div>
      <p id={`${id}-dica`} className="mt-1.5 text-caption text-muted">
        Busca por substantivo e qualificador. Resultados marcados como Semântica são sugestões por significado.
      </p>

      <div className="sr-only" aria-live="polite">
        {mostrar && fase === "resultados" ? `${sugestoes.length} classes encontradas` : ""}
        {mostrar && fase === "sem_resultados" ? "Nenhuma classe encontrada" : ""}
      </div>

      {mostrar ? (
        <div className="absolute inset-x-0 top-[calc(1.625rem+3rem+0.25rem)] z-40 overflow-hidden rounded-3 border border-line bg-surface shadow-float">
          {fase === "curto" ? <p className="p-4 text-body text-muted">Digite pelo menos 2 caracteres do nome.</p> : null}
          {fase === "carregando" ? (
            <div className="p-2" aria-hidden>
              <p className="px-2 pt-1 pb-2 text-caption text-muted">Buscando no PDM…</p>
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-2 px-2 py-2.5">
                  <span className="h-3 w-12 animate-pulse rounded-1 bg-raised" />
                  <span className="h-3 flex-1 animate-pulse rounded-1 bg-raised" />
                  <span className="h-3 w-20 animate-pulse rounded-1 bg-raised" />
                </div>
              ))}
            </div>
          ) : null}
          {fase === "sem_resultados" ? (
            <div className="p-4">
              <p className="text-body font-semibold text-text">Nenhuma classe do PDM para “{texto.trim()}”.</p>
              <p className="mt-1 text-caption text-muted">
                Tente o nome do item (substantivo), sem medidas. Se não houver classe, o pedido segue para a fila sem PDM: nunca forçamos uma classe por proximidade.
              </p>
            </div>
          ) : null}
          {fase === "erro" ? (
            <p className="p-4 text-body text-danger">A busca de classes não respondeu. Tente de novo em instantes.</p>
          ) : null}
          <ul id={listaId} role="listbox" aria-label="Classes PDM sugeridas" className={fase === "resultados" ? "max-h-[min(22rem,60dvh)] overflow-y-auto p-1.5" : "hidden"}>
            {fase === "resultados"
              ? sugestoes.map((s, i) => (
                  <motion.li
                    key={s.classe.id}
                    id={`${id}-op-${i}`}
                    role="option"
                    aria-selected={i === ativo}
                    initial={viaTeclado ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: viaTeclado ? 0 : i * 0.03, ease: [0.22, 1, 0.36, 1] }}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onMouseEnter={() => setAtivo(i)}
                    onClick={() => escolher(s)}
                    className={`grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 rounded-2 px-2.5 py-2 sm:grid-cols-[4.5rem_1fr_auto] ${
                      i === ativo ? "bg-accent-wash ring-1 ring-accent/50" : ""
                    }`}
                  >
                    <span className="type-code order-2 text-[12px] text-muted sm:order-none">{s.classe.id}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-body font-semibold text-text">{rotuloClasse(s.classe)}</span>
                      <span className="flex min-w-0 items-baseline gap-1.5 text-caption text-muted">
                        <span className="type-code text-[11px]">{s.classe.grupo}</span>
                        <span className="truncate">{s.classe.grupoDescricao}</span>
                      </span>
                    </span>
                    <span className="order-3 sm:order-none">
                      {s.score !== undefined ? <span className="type-code text-muted" aria-label={`relevância ${s.score.toFixed(2)}`}>{s.metodo === "semantic" ? "Semântica · " : ""}{s.score.toFixed(2)}</span> : <SimilarityMeter valor={s.similaridade} atraso={viaTeclado ? 0 : i * 0.03} />}
                    </span>
                  </motion.li>
                ))
              : null}
          </ul>
        </div>
      ) : null}

      {!texto ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-caption text-muted">Exemplos de pedidos reais:</span>
          {EXEMPLOS.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setTexto(ex);
                setAberto(true);
                entrada.current?.focus();
              }}
              className="h-7 rounded-1 border border-line px-2 text-caption text-muted transition-colors duration-(--d-fast) hover:border-accent hover:text-text"
            >
              {ex}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
