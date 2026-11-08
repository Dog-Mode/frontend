"use client";

import { ArrowCounterClockwiseIcon, CheckCircleIcon, DatabaseIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, TextArea } from "@/components/ui/Field";
import { OriginTag } from "@/components/ui/OriginTag";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CompareTable } from "@/features/cadastro/CompareTable";
import type { Checagem } from "@/features/cadastro/estado";
import type { Candidato, DiferenteDe, ProgressoBusca, ResultadoDuplicidade } from "@/lib/api/tipos";

const ENTRADA = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -4 } };
const CURVA = [0.22, 1, 0.36, 1] as const;

function Progresso({ p }: { p: ProgressoBusca | null }) {
  const total = p?.total ?? 0;
  const feitos = p?.consultados ?? 0;
  const fracao = total > 0 ? feitos / total : 0;
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3">
      <div className="flex items-center gap-2 text-body font-semibold text-text">
        <DatabaseIcon size={18} aria-hidden className="text-accent" />
        {p?.unidade === "etapas" ? "Processando o pedido no cadastro" : "Consultando a base de materiais"}
      </div>
      <div className="relative h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
        <motion.div
          className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-accent"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: fracao }}
          transition={{ duration: 0.2, ease: CURVA }}
        />
        <motion.div
          className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-accent-strong/60 to-transparent"
          initial={{ x: "-4rem" }}
          animate={{ x: "60rem" }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
        />
      </div>
      <p className="num type-code text-muted">
        {p ? (
          p.unidade === "etapas" ? (
            <>
              etapa {Math.min(feitos + 1, total)} de {total}: <span className="text-text">{p.rotulo}</span>
            </>
          ) : (
            <>
              <span className="text-text">{String(feitos).padStart(String(total).length, "0")}</span> de {total} registros da classe{" "}
              <span className="text-text">{p.rotulo}</span> e sem classe
              <span className="ml-3 text-accent-strong">{p.candidatos} candidatos</span>
            </>
          )
        ) : (
          "preparando a busca"
        )}
      </p>
    </div>
  );
}

function Pontuacao({ score }: { score: number }) {
  return (
    <span className="num type-code text-[12px] text-muted" title="Score da busca: ordena os candidatos, não prova identidade">
      score {Math.round(score * 100)}%
    </span>
  );
}

function CabecalhoCandidato({ c }: { c: Candidato }) {
  const m = c.material;
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="type-code-lg text-text">{m.CODIGO_MATERIAL}</span>
          <OriginTag origem="base" detalhe="registro existente na base de materiais" />
          {c.registroReal ? (
            <span className="rounded-1 border border-line px-1.5 text-caption text-muted" title="Um dos 15 produtos reais do desafio">
              produto real
            </span>
          ) : null}
          <span className="text-caption text-muted">{m.STATUS}</span>
        </div>
        <p className="type-code mt-1 break-words text-muted">{m.DESCRICAO_LONGA}</p>
      </div>
      <Pontuacao score={c.score} />
    </div>
  );
}

function Descartados({ lista }: { lista: Candidato[] }) {
  if (lista.length === 0) return null;
  return (
    <div className="mt-4 rounded-2 border border-line">
      <p className="border-b border-line px-3 py-2 text-caption font-semibold text-muted">
        Parecidos, mas diferentes: um atributo decisivo divergente separa os materiais
      </p>
      <ul>
        {lista.map((c) => (
          <li
            key={c.material.CODIGO_MATERIAL}
            className="grid grid-cols-[auto_1fr] items-baseline gap-x-3 gap-y-0.5 border-b border-line px-3 py-2 last:border-b-0 md:grid-cols-[auto_1fr_auto]"
          >
            <span className="type-code text-text">{c.material.CODIGO_MATERIAL}</span>
            <span className="text-caption font-semibold text-danger md:order-last">{c.motivo}</span>
            <span className="type-code col-span-2 min-w-0 truncate text-[12px] text-muted md:col-span-1">{c.material.DESCRICAO_LONGA}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface DuplicidadeProps {
  checagem: Checagem;
  pronto: boolean;
  pendentes: string[];
  ocupado: boolean;
  erroAcao: string | null;
  bloqueioCadastro: string | null;
  aoRefazer: () => void;
  aoUsar: (candidato: Candidato, justificativa: string | null) => void;
  aoCadastrar: (diferenteDe: DiferenteDe | null) => void;
}

function JaExiste({ r, p }: { r: Extract<ResultadoDuplicidade, { tipo: "JA_EXISTE" }>; p: DuplicidadeProps }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status="JA_EXISTE" />
        <p className="text-body text-muted">{r.motivo}. Não é preciso criar um código novo.</p>
      </div>
      <div className="rounded-2 border border-accent/50 bg-accent-wash p-4">
        <CabecalhoCandidato c={r.candidato} />
        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-4">
          {(
            [
              ["Unidade", r.candidato.material.UNIDADE_MEDIDA],
              ["NCM", r.candidato.material.NCM],
              ["Grupo", r.candidato.material.GRUPO_MERCADORIA],
              ["Centro", r.candidato.material.CENTRO],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-caption text-muted">{k}</dt>
              <dd className="type-code truncate text-text">{v ?? <span className="text-muted italic">não informado</span>}</dd>
            </div>
          ))}
        </dl>
      </div>
      <CompareTable linhas={r.candidato.comparacao} rotuloCandidato={r.candidato.material.CODIGO_MATERIAL} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variante="primary" carregando={p.ocupado} onClick={() => p.aoUsar(r.candidato, null)}>
          Usar este código
        </Button>
        <span className="text-caption text-muted">O pedido é atendido com o código existente, sem etapa humana.</span>
      </div>
      <Descartados lista={r.descartados} />
    </div>
  );
}

function PossivelDuplicata({ r, p }: { r: Extract<ResultadoDuplicidade, { tipo: "POSSIVEL_DUPLICATA" }>; p: DuplicidadeProps }) {
  const id = useId();
  const [indice, setIndice] = useState(0);
  const [dialogo, setDialogo] = useState(false);
  const [justificativa, setJustificativa] = useState("");
  const c = r.candidatos[indice];
  const curta = justificativa.trim().length < 15;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status="POSSIVEL_DUPLICATA" />
        <p className="text-body text-muted">{r.motivo}. A decisão é sua: compare e escolha.</p>
      </div>
      {r.candidatos.length > 1 ? (
        <div role="tablist" aria-label="Candidatos" className="flex flex-wrap gap-1">
          {r.candidatos.map((cand, i) => (
            <button
              key={cand.material.CODIGO_MATERIAL}
              role="tab"
              type="button"
              aria-selected={i === indice}
              onClick={() => setIndice(i)}
              className={`type-code h-9 rounded-2 border px-3 transition-colors duration-(--d-fast) ${
                i === indice ? "border-accent bg-accent-wash text-text" : "border-line text-muted hover:border-line-strong hover:text-text"
              }`}
            >
              {cand.material.CODIGO_MATERIAL}
            </button>
          ))}
        </div>
      ) : null}
      {c ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={c.material.CODIGO_MATERIAL} {...ENTRADA} transition={{ duration: 0.2, ease: CURVA }} className="flex flex-col gap-3">
            <div className="rounded-2 border border-warn/40 p-4">
              <CabecalhoCandidato c={c} />
              <p className={`mt-2 flex items-center gap-1.5 text-caption font-semibold ${c.julgamento === "MESMO" ? "text-ok" : "text-warn"}`}>
                {c.julgamento === "MESMO" ? (
                  <CheckCircleIcon size={14} weight="bold" aria-hidden />
                ) : (
                  <WarningCircleIcon size={14} weight="bold" aria-hidden />
                )}
                {c.motivo}
              </p>
            </div>
            <CompareTable linhas={c.comparacao} rotuloCandidato={c.material.CODIGO_MATERIAL} />
            <div className="flex flex-wrap gap-2">
              <Button variante="primary" carregando={p.ocupado} onClick={() => p.aoUsar(c, "Confirmado pela cadastrista na comparação lado a lado")}>
                É este
              </Button>
              <Button variante="secondary" disabled={p.ocupado || Boolean(p.bloqueioCadastro)} onClick={() => setDialogo(true)}>
                É diferente: cadastrar
              </Button>
            </div>
            {p.bloqueioCadastro ? <p className="text-caption text-warn">{p.bloqueioCadastro}</p> : null}
          </motion.div>
        </AnimatePresence>
      ) : (
        <p className="text-body text-muted">O serviço não devolveu os candidatos. Refaça a checagem.</p>
      )}
      <Descartados lista={r.descartados} />
      <Dialog
        aberto={dialogo}
        aoMudar={setDialogo}
        titulo="Cadastrar como material diferente"
        descricao={c ? `Por que o pedido não é o material ${c.material.CODIGO_MATERIAL}? A justificativa fica registrada com a decisão.` : undefined}
      >
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            if (curta || !c) return;
            setDialogo(false);
            p.aoCadastrar({ codigo: c.material.CODIGO_MATERIAL, justificativa: justificativa.trim() });
          }}
          className="flex flex-col gap-4"
        >
          <Field
            id={`${id}-just`}
            rotulo="Justificativa"
            obrigatorio
            erro={justificativa && curta ? "Escreva pelo menos 15 caracteres, citando o atributo que diferencia." : null}
            dica="Ex.: candidato sem referência; o pedido é a série 6205 com vedação dupla, confirmada na ficha."
          >
            <TextArea
              id={`${id}-just`}
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              maxLength={1000}
              autoFocus
              required
              aria-describedby={justificativa && curta ? `${id}-just-erro` : `${id}-just-dica`}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variante="ghost" onClick={() => setDialogo(false)}>
              Voltar
            </Button>
            <Button variante="primary" type="submit" disabled={curta}>
              Cadastrar material
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

function SemDuplicata({ r, p }: { r: Extract<ResultadoDuplicidade, { tipo: "SEM_DUPLICATA" }>; p: DuplicidadeProps }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex h-7 items-center gap-1.5 rounded-1 border border-ok/40 bg-ok-wash px-2.5 text-body font-semibold text-ok">
          <CheckCircleIcon size={16} weight="bold" aria-hidden />
          Item novo
        </span>
        <p className="text-body text-muted">
          {r.motivo}. {r.consultados} registros consultados.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variante="primary" carregando={p.ocupado} disabled={Boolean(p.bloqueioCadastro)} onClick={() => p.aoCadastrar(null)}>
          Cadastrar material
        </Button>
        {p.bloqueioCadastro ? <span className="text-caption text-warn">{p.bloqueioCadastro}</span> : null}
      </div>
      <Descartados lista={r.descartados} />
    </div>
  );
}

export function Duplicidade(p: DuplicidadeProps) {
  const { checagem } = p;
  return (
    <div>
      <AnimatePresence mode="wait" initial={false}>
        {checagem.fase === "ocioso" ? (
          <motion.div key="ocioso" {...ENTRADA} transition={{ duration: 0.2 }}>
            {p.pronto ? (
              <p className="text-body text-muted">Preparando a checagem…</p>
            ) : (
              <p className="max-w-[72ch] text-body text-muted">
                A checagem roda sozinha quando todos os atributos obrigatórios estiverem preenchidos e no formato do PDM.
                {p.pendentes.length > 0 ? (
                  <>
                    {" "}
                    Faltam: <span className="type-code text-text">{p.pendentes.join(", ")}</span>.
                  </>
                ) : null}
              </p>
            )}
          </motion.div>
        ) : null}
        {checagem.fase === "buscando" ? (
          <motion.div key="buscando" {...ENTRADA} transition={{ duration: 0.2 }}>
            <Progresso p={checagem.progresso} />
          </motion.div>
        ) : null}
        {checagem.fase === "erro" ? (
          <motion.div key="erro" {...ENTRADA} transition={{ duration: 0.2 }} className="flex flex-col items-start gap-3">
            {checagem.codigo === "FALTA_INFORMACAO" ? <StatusBadge status="FALTA_INFORMACAO" /> : null}
            <p role="alert" className="flex items-start gap-1.5 text-body text-danger">
              <WarningCircleIcon size={16} weight="bold" aria-hidden className="mt-0.5 shrink-0" />
              {checagem.mensagem}
            </p>
            <Button variante="secondary" icone={<ArrowCounterClockwiseIcon size={16} aria-hidden />} onClick={p.aoRefazer}>
              Checar de novo
            </Button>
          </motion.div>
        ) : null}
        {checagem.fase === "resultado" ? (
          <motion.div key={`resultado-${checagem.resultado.tipo}`} {...ENTRADA} transition={{ duration: 0.32, ease: CURVA }}>
            {checagem.resultado.tipo === "JA_EXISTE" ? <JaExiste r={checagem.resultado} p={p} /> : null}
            {checagem.resultado.tipo === "POSSIVEL_DUPLICATA" ? <PossivelDuplicata r={checagem.resultado} p={p} /> : null}
            {checagem.resultado.tipo === "SEM_DUPLICATA" ? <SemDuplicata r={checagem.resultado} p={p} /> : null}
            {p.erroAcao ? (
              <p role="alert" className="mt-3 flex items-start gap-1.5 text-body text-danger">
                <WarningCircleIcon size={16} weight="bold" aria-hidden className="mt-0.5 shrink-0" />
                {p.erroAcao}
              </p>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
