"use client";

import { CheckIcon, CopyIcon, DownloadSimpleIcon, PlusIcon } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Desfecho as TipoDesfecho } from "@/features/cadastro/estado";
import { MaterialRecord, registroDaBase } from "@/features/cadastro/MaterialRecord";
import type { RegistroCadastrado } from "@/lib/api/tipos";

/** The new code is scribed digit by digit: the one moment that marks the write. */
function CodigoRiscado({ codigo }: { codigo: string }) {
  const reduzir = useReducedMotion();
  return (
    <span className="type-display relative inline-flex text-text" aria-label={`Código ${codigo}`}>
      {codigo.split("").map((d, i) => (
        <motion.span
          key={`${i}-${d}`}
          aria-hidden
          initial={reduzir ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.12 + i * 0.045, ease: [0.22, 1, 0.36, 1] }}
        >
          {d}
        </motion.span>
      ))}
      <motion.span
        aria-hidden
        className="absolute inset-x-0 -bottom-1 h-0.5 origin-left bg-accent"
        initial={reduzir ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.56, delay: 0.12 + codigo.length * 0.045, ease: [0.22, 1, 0.36, 1] }}
      />
    </span>
  );
}

function baixar(nome: string, dados: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Trilha({ linhas }: { linhas: Array<[string, string | null]> }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 rounded-2 border border-line p-4 sm:grid-cols-[10rem_1fr]">
      {linhas.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-caption font-semibold text-muted">{k}</dt>
          <dd className="min-w-0 text-body break-words text-text">{v ?? <span className="text-muted italic">não se aplica</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface DesfechoProps {
  desfecho: TipoDesfecho;
  aoNovo: () => void;
}

export function Desfecho({ desfecho, aoNovo }: DesfechoProps) {
  const [copiado, setCopiado] = useState(false);
  const codigo = desfecho.tipo === "cadastrado" ? (desfecho.dados.registro.CODIGO_MATERIAL.valor ?? "") : desfecho.dados.codigo;
  const registro: RegistroCadastrado = desfecho.tipo === "cadastrado" ? desfecho.dados.registro : registroDaBase(desfecho.material);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch (e) {
      console.warn("Clipboard unavailable", e);
    }
  }

  const trilha: Array<[string, string | null]> =
    desfecho.tipo === "cadastrado"
      ? [
          ["Saída", "Cadastrado: item novo após checagem de duplicidade"],
          ["Comparado com", desfecho.dados.decisao.codigoComparado],
          ["Justificativa", desfecho.dados.decisao.justificativa],
          ["Responsável", desfecho.dados.decisao.responsavel],
          ["Registrado em", new Date(desfecho.dados.decisao.registradoEm).toLocaleString("pt-BR")],
        ]
      : [
          ["Saída", "Já existe: pedido atendido com o código existente"],
          ["Justificativa", desfecho.dados.justificativa],
          ["Responsável", desfecho.dados.responsavel],
          ["Registrado em", new Date(desfecho.dados.registradoEm).toLocaleString("pt-BR")],
        ];

  return (
    <motion.section
      aria-labelledby="desfecho-titulo"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-5 rounded-3 border border-line bg-surface p-4 md:p-6"
    >
      <div className="flex flex-col gap-3">
        <div>
          <StatusBadge status={desfecho.tipo === "cadastrado" ? "CADASTRADO" : "JA_EXISTE"} />
        </div>
        <h2 id="desfecho-titulo" className="type-h2 text-text">
          {desfecho.tipo === "cadastrado" ? "Material gravado na base" : `Código ${codigo} usado no pedido`}
        </h2>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <CodigoRiscado codigo={codigo} />
          <p className="type-code min-w-0 flex-1 text-muted">{registro.DESCRICAO_CURTA.valor}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button icone={copiado ? <CheckIcon size={16} aria-hidden /> : <CopyIcon size={16} aria-hidden />} onClick={() => void copiar()}>
          {copiado ? "Código copiado" : "Copiar código"}
        </Button>
        <Button
          icone={<DownloadSimpleIcon size={16} aria-hidden />}
          onClick={() => baixar(`material-${codigo}.json`, { registro, decisao: trilha })}
        >
          Baixar registro
        </Button>
        <Button variante="primary" icone={<PlusIcon size={16} aria-hidden />} onClick={aoNovo}>
          Novo cadastro
        </Button>
      </div>
      <div>
        <h3 className="type-h3 mb-2 text-text">{desfecho.tipo === "cadastrado" ? "Registro como ficou na base" : "Registro existente"}</h3>
        <MaterialRecord registro={registro} titulo={`Registro do material ${codigo}`} />
      </div>
      <div>
        <h3 className="type-h3 mb-2 text-text">Decisão registrada</h3>
        <Trilha linhas={trilha} />
      </div>
    </motion.section>
  );
}
