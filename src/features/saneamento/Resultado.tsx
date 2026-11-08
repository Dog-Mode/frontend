"use client";

import {
  ArrowCounterClockwiseIcon,
  CheckCircleIcon,
  DownloadSimpleIcon,
  FileTextIcon,
  FileXlsIcon,
  ListChecksIcon,
  RobotIcon,
  SealCheckIcon,
  TreeStructureIcon,
  WarningCircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useState, type ComponentType, type ReactNode } from "react";
import { usePortas } from "@/lib/api/portas";

import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { RespostaAgente } from "@/features/saneamento/RespostaAgente";
import type { ArquivoSaida, Saneamento } from "@/lib/api/tipos";

const fmt = new Intl.NumberFormat("pt-BR");

type Icone = ComponentType<{ size?: number; weight?: "regular" | "bold"; className?: string; "aria-hidden"?: boolean }>;

const ARQUIVOS: Record<string, { rotulo: string; descricao: string; Icone: Icone }> = {
  "base_sanitizada.xlsx": {
    rotulo: "Base sanitizada",
    descricao: "Abas RESUMO, BASE_SANITIZADA, MAPA_CODIGOS e REVISAO",
    Icone: FileXlsIcon,
  },
  "log_decisoes.jsonl.gz": {
    rotulo: "Log de decisões",
    descricao: "Cada par decidido, com horário, motivo e hash encadeado",
    Icone: ListChecksIcon,
  },
  "antes_depois.jsonl.gz": {
    rotulo: "Antes e depois",
    descricao: "Cadastros originais de cada material e o registro final",
    Icone: TreeStructureIcon,
  },
  "base_materiais.csv": { rotulo: "Base para integração", descricao: "15 colunas; estoque do sobrevivente preservado, sem soma", Icone: FileTextIcon },
  "mapa_codigos.csv": { rotulo: "Mapa de códigos", descricao: "Códigos originais e sobreviventes", Icone: TreeStructureIcon },
  "manifest.json": {
    rotulo: "Manifesto",
    descricao: "Hashes da base, da PDM e de cada arquivo",
    Icone: FileTextIcon,
  },
};

function Contador({ rotulo, valor, nota, atraso }: { rotulo: string; valor: number; nota: ReactNode; atraso: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, delay: atraso, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-1 rounded-2 border border-line bg-surface px-4 py-3"
    >
      <span className="text-caption font-semibold text-muted">{rotulo}</span>
      <span className="type-display text-text">{fmt.format(valor)}</span>
      <span className="text-caption text-muted">{nota}</span>
    </motion.div>
  );
}

function Baixar({ arquivo, principal }: { arquivo: ArquivoSaida; principal: boolean }) {
  const portas = usePortas();
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState(false);
  const info = ARQUIVOS[arquivo.nome] ?? { rotulo: arquivo.nome, descricao: "", Icone: FileTextIcon };
  const { Icone } = info;
  return (
    <><a
      href={arquivo.url}
      aria-disabled={baixando || !portas}
      onClick={async (event) => {
        event.preventDefault();
        if (baixando || !portas) return;
        setBaixando(true);
        setErro(null);
        try { await portas.saneamento.baixar(arquivo); }
        catch { setErro("Não foi possível baixar o arquivo. Verifique sua sessão e tente novamente."); }
        finally { setBaixando(false); }
      }}
      download={arquivo.nome}
      className={`group flex items-start gap-3 rounded-2 border px-3.5 py-3 transition-[border-color,background-color,transform] duration-(--d-fast) active:translate-y-px ${
        principal ? "border-accent bg-accent text-accent-ink hover:border-accent-strong hover:bg-accent-strong" : "border-line-strong bg-surface text-text hover:border-accent"
      }`}
    >
      <Icone size={22} aria-hidden className={`mt-0.5 shrink-0 ${principal ? "" : "text-accent"}`} />
      <span className="flex min-w-0 flex-col">
        <span className="flex items-center gap-1.5 text-body font-semibold">
          Baixar {info.rotulo.toLowerCase()}
          <DownloadSimpleIcon size={14} weight="bold" aria-hidden />
        </span>
        <span className={`type-code truncate ${principal ? "opacity-85" : "text-muted"}`}>{arquivo.nome}</span>
        <span className={`text-caption ${principal ? "opacity-85" : "text-muted"}`}>{info.descricao}</span>
      </span>
    </a>{erro && <p role="alert">{erro}</p>}</>
  );
}

function Selo({ ok, rotulo, Icone }: { ok: boolean; rotulo: string; Icone: Icone }) {
  return (
    <span
      className={`inline-flex h-7 items-center gap-1.5 rounded-1 border px-2.5 text-body font-semibold ${
        ok ? "border-ok/40 bg-ok-wash text-ok" : "border-danger/40 bg-danger-wash text-danger"
      }`}
    >
      <Icone size={16} weight="bold" aria-hidden />
      {rotulo}
    </span>
  );
}

export interface ResultadoProps {
  execucao: Saneamento;
  aoNovo: () => void;
  aoTentarDeNovo: () => void;
}

/** The end of a run: numbers decided by rule 10, the files to download and the agent's answer. */
export function Resultado({ execucao, aoNovo, aoTentarDeNovo }: ResultadoProps) {
  const portas = usePortas();
  const [dialogo, setDialogo] = useState(false);
  const [observacao, setObservacao] = useState("");
  const [versao, setVersao] = useState<number | null>(null);
  const [erroAprovacao, setErroAprovacao] = useState<string | null>(null);
  const [aprovando, setAprovando] = useState(false);
  const n = execucao.numeros;
  if (execucao.status !== "concluido" || !n) {
    return (
      <section aria-labelledby="saneamento-falhou" className="flex flex-col gap-4 rounded-3 border border-danger/50 bg-danger-wash p-4 md:p-6">
        <div className="flex items-start gap-3">
          <XCircleIcon size={24} weight="bold" aria-hidden className="mt-0.5 shrink-0 text-danger" />
          <div className="min-w-0">
            <h2 id="saneamento-falhou" className="type-h2 text-text">
              O saneamento não terminou
            </h2>
            <p className="mt-1 max-w-[72ch] text-body text-text">
              {execucao.erro ?? execucao.resposta ?? "O serviço encerrou a sessão sem resultado."}
            </p>
            <p className="mt-2 text-caption text-muted">
              Nada foi gravado na base original. A auditoria da sessão <span className="type-code">{execucao.id}</span> fica no
              saneamento-service.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variante="primary" icone={<ArrowCounterClockwiseIcon size={16} aria-hidden />} onClick={aoTentarDeNovo}>
            Tentar de novo
          </Button>
          <Button variante="ghost" onClick={aoNovo}>
            Novo saneamento
          </Button>
        </div>
      </section>
    );
  }
  const [principal, ...outros] = execucao.arquivos;
  return (
    <div className="flex flex-col gap-5">
      <div>
        {versao ? <p role="status">Aprovado como base vigente v{versao}.</p> : <Button variante="primary" disabled={!portas || !n.verificacaoValida} onClick={() => setDialogo(true)}>Aprovar e tornar vigente</Button>}
        {erroAprovacao && <p role="alert">{erroAprovacao}</p>}
      </div>
      <Dialog aberto={dialogo} aoMudar={setDialogo} titulo="Aprovar e tornar vigente" descricao="Confirme que revisou as propostas, os códigos absorvidos e as pendências. O estoque do sobrevivente é preservado; não há alteração no ERP.">
        <label className="flex flex-col gap-2">Observação<textarea maxLength={2000} value={observacao} onChange={(event) => setObservacao(event.target.value)} className="rounded-1 border border-line p-2" /></label>
        <Button variante="primary" carregando={aprovando} onClick={async () => {
          if (!portas) return;
          setAprovando(true); setErroAprovacao(null);
          try { const result = await portas.saneamento.aprovar(execucao.id, observacao); setVersao(result.versao); setDialogo(false); }
          catch { setErroAprovacao("Não foi possível aprovar. A base pode ter mudado; recarregue e revise o resultado."); }
          finally { setAprovando(false); }
        }}>Confirmar aprovação</Button>
      </Dialog>
      <section aria-labelledby="saneamento-resultado" className="flex flex-col gap-4 rounded-3 border border-line bg-surface p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="saneamento-resultado" className="type-h2 text-text">
              Base sanitizada
            </h2>
            <p className="mt-1 max-w-[72ch] text-body text-muted">
              Duplicatas consolidadas pela regra 10 da PDM. As consolidações são propostas: precisam de aprovação humana antes de chegar ao ERP, e a
              base original não foi alterada.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Selo ok rotulo="Concluído" Icone={CheckCircleIcon} />
            <Selo ok={n.verificacaoValida} rotulo={n.verificacaoValida ? "Verificação válida" : "Verificação com problemas"} Icone={n.verificacaoValida ? SealCheckIcon : WarningCircleIcon} />
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-wrap items-end gap-x-6 gap-y-2 rounded-2 border border-line bg-sunken px-4 py-4"
        >
          <div className="flex flex-col gap-1">
            <span className="text-caption font-semibold text-muted">Materiais na base original</span>
            <span className="type-display text-muted">{fmt.format(n.materiaisAntes)}</span>
          </div>
          <span aria-hidden className="type-display pb-0.5 text-faint">
            →
          </span>
          <div className="flex flex-col gap-1">
            <span className="text-caption font-semibold text-muted">Materiais na base sanitizada</span>
            <span className="type-display text-text">{fmt.format(n.materiaisDepois)}</span>
          </div>
          <span className="sr-only">
            De {fmt.format(n.materiaisAntes)} para {fmt.format(n.materiaisDepois)} materiais.
          </span>
          <span className="num ml-auto pb-1 text-body text-muted">
            <span className="font-semibold text-text">−{fmt.format(n.materiaisAntes - n.materiaisDepois)}</span> códigos duplicados
          </span>
        </motion.div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Contador rotulo="Grupos consolidados" valor={n.gruposConsolidados} nota="cadastros do mesmo material, unidos num só" atraso={0.05} />
          <Contador rotulo="Códigos absorvidos" valor={n.codigosAbsorvidos} nota="apontam para o código sugerido (MAPA_CODIGOS)" atraso={0.1} />
          <Contador rotulo="Pares para revisão humana" valor={n.paresParaRevisao} nota="sem informação para decidir (REVISAO)" atraso={0.15} />
        </div>

        {!n.verificacaoValida && n.problemas.length > 0 ? (
          <ul role="alert" className="flex flex-col gap-1 rounded-2 border border-danger/40 bg-danger-wash px-3 py-2 text-caption text-danger">
            {n.problemas.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        ) : null}
      </section>

      {principal ? (
        <section aria-labelledby="saneamento-arquivos" className="flex flex-col gap-3">
          <h2 id="saneamento-arquivos" className="type-h3 text-text">
            Arquivos gerados
          </h2>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <Baixar arquivo={principal} principal />
            {outros.map((a) => (
              <Baixar key={a.nome} arquivo={a} principal={false} />
            ))}
          </div>
        </section>
      ) : null}

      {execucao.resposta ? (
        <section aria-labelledby="saneamento-resposta" className="flex flex-col gap-3 rounded-3 border border-line bg-surface p-4 md:p-6">
          <h2 id="saneamento-resposta" className="type-h3 flex items-center gap-2 text-text">
            <RobotIcon size={18} aria-hidden className="text-accent" />
            {execucao.modo === "agente" ? "Resposta do agente" : "Resumo"}
          </h2>
          <RespostaAgente texto={execucao.resposta} />
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption text-muted">
          <dt>Sessão</dt>
          <dd className="type-code text-text">{execucao.id}</dd>
          <dt>Saída</dt>
          <dd className="type-code break-all text-text">{n.saida}</dd>
        </dl>
        <Button variante="secondary" icone={<ArrowCounterClockwiseIcon size={16} aria-hidden />} onClick={aoNovo}>
          Novo saneamento
        </Button>
      </div>
    </div>
  );
}
