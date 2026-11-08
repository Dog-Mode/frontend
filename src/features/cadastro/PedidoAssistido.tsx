"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, TextArea, TextInput } from "@/components/ui/Field";
import { ErroPorta } from "@/lib/api/tipos";
import type { MaterialApi } from "@/lib/api/respostas-cadastro";
import type { PedidoAssistido as Pedido, PortaPedidos, RevisaoPedido } from "@/lib/api/pedidos-api";

const STORAGE = "dogmode.pedido_assistido";
const TITULOS: Record<string, string> = { JA_EXISTE: "Já existe", ITEM_NOVO: "Item novo", CADASTRADO: "Material gravado na base",
  POSSIVEL_DUPLICATA: "Possível duplicata", FALTA_INFORMACAO: "Falta informação", FORA_DO_PDM: "Fora do PDM", SERVICO: "Serviço" };
const ESTADOS: Record<string, string> = { confirmado: "Confirmado", nao_informado: "Não informado", nao_encontrado: "Não encontrado",
  nao_se_aplica: "Não se aplica", conflitante: "Conflitante", proposto_aguardando_validacao: "Proposto, aguardando validação" };
const ETAPAS: Record<string, string> = { classifica: "Classificação", busca_exemplos: "Busca de exemplos", extrai_json: "Extração",
  normaliza: "Normalização", enriquece: "Enriquecimento", fontes_enriquecimento: "Evidências do enriquecimento", busca_similares: "Busca de materiais" };
const PENDENTE = new Set(["RECEBIDO", "EM_PROCESSAMENTO"]);
const CARD = "rounded-3 border border-line bg-surface p-5";

function message(error: unknown): string {
  return error instanceof ErroPorta ? error.message : "A operação não foi concluída. Atualize o pedido antes de repetir.";
}
function Fonte({ documento }: { documento: string }) {
  let href: string | null = null;
  try {
    const url = new URL(documento);
    if (url.protocol === "https:" || url.protocol === "http:") href = url.href;
  } catch { /* Internal document identifiers are text, never executable links. */ }
  return href ? <a href={href} target="_blank" rel="noreferrer" className="text-accent-strong underline">{documento}</a> : <span>{documento}</span>;
}

export function PedidoAssistido({ porta }: { porta: PortaPedidos }) {
  const [texto, setTexto] = useState("");
  const [anexo, setAnexo] = useState("");
  const [id, setId] = useState<string | null>(null);
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [material, setMaterial] = useState<MaterialApi | null>(null);
  const [resposta, setResposta] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [revistos, setRevistos] = useState<Record<string, boolean>>({});
  const [edicoes, setEdicoes] = useState<Record<string, string>>({});
  const [fontes, setFontes] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [incerto, setIncerto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const chave = useRef<string | null>(null);
  const envio = useRef<{ texto: string; anexo: string } | null>(null);

  async function acompanhar(requestId: string) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const started = Date.now();
    for (;;) {
      const result = await porta.obter(requestId, current.signal);
      if (current.signal.aborted) return;
      setPedido(result);
      if (!PENDENTE.has(result.status)) {
        setRevistos({}); setEdicoes({}); setFontes({});
        return;
      }
      if (Date.now() - started > 120_000) throw new ErroPorta("TEMPO_ESGOTADO", "O pedido continua registrado e em processamento. Use Atualizar pedido.");
      await new Promise<void>((resolve) => setTimeout(resolve, 1000));
      if (current.signal.aborted) return;
    }
  }
  async function executar(action: () => Promise<void>, mutation = false) {
    setOcupado(true); setErro(null);
    try { await action(); setIncerto(false); }
    catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setErro(message(error));
        if (mutation) setIncerto(true);
      }
    } finally { setOcupado(false); }
  }
  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE);
    if (saved && /^[A-Za-z0-9_-]{1,100}$/.test(saved)) {
      const current = new AbortController();
      controller.current = current;
      void porta.obter(saved, current.signal).then((result) => {
        if (current.signal.aborted) return;
        setId(saved); setPedido(result);
        if (PENDENTE.has(result.status)) void executar(() => acompanhar(saved));
      }).catch((error: unknown) => {
        if (!current.signal.aborted) { setId(saved); setErro(message(error)); }
      });
    }
    return () => controller.current?.abort();
    // The API port is stable for this mounted session. A new mode mounts a new component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function novo() {
    controller.current?.abort();
    sessionStorage.removeItem(STORAGE);
    setId(null); setPedido(null); setMaterial(null); setErro(null); setIncerto(false);
    setRevistos({}); setEdicoes({}); setFontes({}); setResposta(""); setJustificativa("");
    chave.current = null; envio.current = null; setTexto(""); setAnexo("");
  }
  async function enviar() {
    chave.current ??= crypto.randomUUID();
    envio.current ??= { texto, anexo };
    const created = await porta.enviar(envio.current.texto, envio.current.anexo, chave.current);
    setId(created); sessionStorage.setItem(STORAGE, created);
    await acompanhar(created);
  }
  const spec = pedido?.especificacao;
  const filled = spec?.atributos.filter((a) => a.valor_normalizado) ?? [];
  const reviewed = filled.length > 0 && filled.every((a) => revistos[a.atributo] &&
    Boolean((edicoes[a.atributo] ?? a.valor_normalizado)?.trim()) &&
    ((edicoes[a.atributo] ?? a.valor_normalizado) === a.valor_normalizado || Boolean(fontes[a.atributo]?.trim())));
  const missing = spec?.atributos.some((a) => a.obrigatorio && !a.valor_normalizado) ?? true;
  const canCreate = pedido?.status === "NA_FILA_CADASTRISTA" && ["ITEM_NOVO", "POSSIVEL_DUPLICATA"].includes(pedido.saida ?? "") &&
    reviewed && !missing && Boolean(spec?.unidade && spec?.ncm) && !ocupado && !incerto &&
    (pedido.saida !== "POSSIVEL_DUPLICATA" || Boolean(justificativa.trim()));

  async function cadastrar() {
    if (!id || !spec?.unidade || !spec.ncm || !canCreate) return;
    const revision: RevisaoPedido = { atributos: filled.map((a) => ({ atributo: a.atributo,
      valor: edicoes[a.atributo] ?? a.valor_normalizado ?? "", ...(fontes[a.atributo]?.trim() ? { fonte_documento: fontes[a.atributo].trim() } : {}) })),
      rejeitar: [], unidade: spec.unidade, ncm: spec.ncm, justificativa: justificativa || "Revisão explícita dos atributos e evidências pelo portal" };
    if (pedido?.saida === "POSSIVEL_DUPLICATA") await porta.resolver(id, "TRATAR_COMO_NOVO", null, justificativa);
    const persisted = await porta.cadastrar(id, revision);
    setMaterial(persisted);
    await acompanhar(id);
  }

  return <div className="flex flex-col gap-5">
    <section className={CARD} aria-labelledby="pedido-titulo">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="pedido-titulo" className="type-h2 text-text">Pedido assistido</h2>
          <p className="mt-1 text-body text-muted">Descreva a peça como souber. O cadastro busca materiais, investiga lacunas e mostra as evidências para sua revisão.</p></div>
        {id && <Button onClick={novo} disabled={ocupado}>Novo pedido</Button>}
      </div>
      {!id ? <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void executar(enviar); }}>
        <Field id="pedido-texto" rotulo="O que você precisa cadastrar?" obrigatorio>
          <TextArea id="pedido-texto" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={5000} required disabled={ocupado || Boolean(envio.current)} rows={4} />
        </Field>
        <Field id="pedido-anexo" rotulo="Texto da ficha técnica (opcional)" dica="Cole o conteúdo e a referência exata do produto. Valores recuperados continuam propostos até sua aprovação.">
          <TextArea id="pedido-anexo" value={anexo} onChange={(e) => setAnexo(e.target.value)} maxLength={20000} disabled={ocupado || Boolean(envio.current)} rows={3} />
        </Field>
        <div className="flex flex-wrap gap-3"><Button type="submit" variante="primary" carregando={ocupado} disabled={!texto.trim()}>Analisar pedido</Button>
          {envio.current && !ocupado && <Button onClick={novo}>Descartar tentativa e iniciar outro</Button>}</div>
      </form> : <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-muted">Pedido <span className="font-mono text-text">{id}</span> · rodada {pedido?.rodada ?? 1}</p>
        <Button onClick={() => void executar(() => acompanhar(id))} carregando={ocupado}>Atualizar pedido</Button>
      </div>}
      {ocupado && <p role="status" className="mt-3 text-body text-muted">Processando pedido…</p>}
      {erro && <p role="alert" className="mt-3 text-body text-danger">{erro}</p>}
      {incerto && <p className="mt-2 text-caption text-muted">A operação pode ter sido recebida. Atualize este pedido antes de tentar outra ação.</p>}
    </section>

    {pedido && <section className={CARD} aria-labelledby="resultado-pedido">
      <h2 id="resultado-pedido" className="type-h2 text-text">{TITULOS[pedido.saida ?? ""] ?? (PENDENTE.has(pedido.status) ? "Análise em andamento" : "Pedido em revisão")}</h2>
      {pedido.motivo && <p className="mt-2 text-body text-muted">{pedido.motivo}</p>}
      {pedido.codigo_material && <p className="mt-2 text-body">Código: <strong className="font-mono">{pedido.codigo_material}</strong></p>}
      {pedido.fila && <p className="mt-2 text-body text-muted">Fila: {pedido.fila.replaceAll("_", " ")}</p>}
      <details className="mt-3 text-caption text-muted"><summary>Etapas da análise</summary><ol className="mt-2 space-y-1">
        {pedido.etapas.map((e, i) => <li key={`${e.rodada}-${e.etapa}-${i}`}>{ETAPAS[e.etapa] ?? e.etapa}: {e.status}</li>)}
      </ol></details>
      {pedido.status === "AGUARDANDO_SOLICITANTE" && <div className="mt-4 flex flex-col gap-3">
        <p className="text-body font-semibold">{pedido.pergunta_pendente ?? "Complete os atributos decisivos para continuar."}</p>
        <Field id="pedido-resposta" rotulo="Complemento do pedido"><TextArea id="pedido-resposta" value={resposta} onChange={(e) => setResposta(e.target.value)} maxLength={2000} disabled={ocupado} /></Field>
        <div className="flex flex-wrap gap-3"><Button disabled={!resposta.trim() || ocupado || incerto} onClick={() => void executar(async () => {
          await porta.responder(pedido.pedido_id, resposta, false); setResposta(""); await acompanhar(pedido.pedido_id);
        }, true)}>Enviar complemento</Button>
        <Button disabled={ocupado || incerto} onClick={() => void executar(async () => {
          await porta.responder(pedido.pedido_id, "", true); await acompanhar(pedido.pedido_id);
        }, true)}>Não sei informar</Button></div>
      </div>}
    </section>}

    {spec && <section className={CARD} aria-labelledby="evidencias-titulo">
      <h2 id="evidencias-titulo" className="type-h2 text-text">Especificação e evidências</h2>
      <p className="mt-2 font-mono text-caption text-muted">{spec.id_pdm} · {spec.descricao_padrao}</p>
      <p className="mt-2 text-body text-muted">Revise cada valor e sua fonte. Valores propostos não provam identidade até a validação.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">{spec.atributos.map((a) => <div key={a.atributo} className="rounded-2 border border-line p-3">
        <p className="text-body font-semibold">{a.atributo}{a.obrigatorio ? " · obrigatório" : ""}</p>
        <p className="mt-1 text-caption text-muted">{ESTADOS[a.estado] ?? a.estado}</p>
        {a.valor_normalizado ? <>
          <Field id={`valor-${a.atributo}`} rotulo={`Valor de ${a.atributo}`}><TextInput id={`valor-${a.atributo}`} value={edicoes[a.atributo] ?? a.valor_normalizado}
            disabled={ocupado || pedido?.status !== "NA_FILA_CADASTRISTA"} onChange={(e) => {
              setEdicoes({ ...edicoes, [a.atributo]: e.target.value }); setRevistos({ ...revistos, [a.atributo]: false });
            }} /></Field>
          {(edicoes[a.atributo] ?? a.valor_normalizado) !== a.valor_normalizado && <Field id={`fonte-${a.atributo}`} rotulo={`Fonte da correção de ${a.atributo}`} obrigatorio>
            <TextInput id={`fonte-${a.atributo}`} value={fontes[a.atributo] ?? ""} onChange={(e) => setFontes({ ...fontes, [a.atributo]: e.target.value })} />
          </Field>}
          {pedido?.status === "NA_FILA_CADASTRISTA" && <label className="mt-3 flex items-start gap-2 text-body"><input type="checkbox" className="mt-1 accent-accent"
            checked={Boolean(revistos[a.atributo])} disabled={ocupado} onChange={(e) => setRevistos({ ...revistos, [a.atributo]: e.target.checked })} />Revisei {a.atributo} e sua evidência</label>}
        </> : <p className="mt-2 text-body text-muted">Valor desconhecido</p>}
        <ul className="mt-2 space-y-2 break-words text-caption text-muted">{a.evidencias.map((e, i) => <li key={i}>
          <span className="font-semibold">{e.fonte.tipo}</span>: <Fonte documento={e.fonte.documento} />
          {e.fonte.localizacao && <span> · {e.fonte.localizacao}</span>}
          {e.valor_original && <p>Trecho original: {e.valor_original}</p>}
        </li>)}</ul>
      </div>)}</div>
    </section>}

    {Boolean(pedido?.comparacoes.length) && <section className={CARD} aria-labelledby="comparacao-titulo">
      <h2 id="comparacao-titulo" className="type-h2 text-text">Comparação com a base</h2>
      {pedido?.comparacoes.map((c) => <div key={c.chave} className="mt-4">
        <h3 className="text-body font-semibold">Código {c.chave} · {c.julgamento}</h3><p className="text-body text-muted">{c.motivo}</p>
        <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-caption" aria-label={`Comparação com ${c.chave}`}>
          <thead><tr><th>Atributo decisivo</th><th>Pedido</th><th>Candidato</th><th>Resultado</th></tr></thead>
          <tbody>{c.atributos.map((a) => <tr key={a.atributo} className="border-t border-line"><td className="py-2">{a.atributo}</td><td>{a.valor_pedido ?? "Desconhecido"}</td><td>{a.valor_candidato ?? "Desconhecido"}</td><td>{a.resultado}</td></tr>)}</tbody>
        </table></div>
        {pedido.saida === "POSSIVEL_DUPLICATA" && c.julgamento !== "DIFERENTE" && <Button className="mt-3" disabled={ocupado || incerto || !justificativa.trim()}
          onClick={() => void executar(async () => { await porta.resolver(pedido.pedido_id, "USAR_CODIGO", c.chave, justificativa); await acompanhar(pedido.pedido_id); }, true)}>Usar código {c.chave}</Button>}
      </div>)}
    </section>}

    {pedido?.status === "NA_FILA_CADASTRISTA" && ["ITEM_NOVO", "POSSIVEL_DUPLICATA"].includes(pedido.saida ?? "") && <section className={CARD}>
      <h2 className="type-h2 text-text">Validação da cadastrista</h2>
      <p className="mt-2 text-body text-muted">A análise não grava um material. Confira as fontes e marque cada valor antes de aprovar.</p>
      <div className="mt-3"><Field id="pedido-justificativa" rotulo="Justificativa da decisão" obrigatorio={pedido.saida === "POSSIVEL_DUPLICATA"}>
        <TextArea id="pedido-justificativa" value={justificativa} onChange={(e) => setJustificativa(e.target.value)} maxLength={1000} disabled={ocupado} />
      </Field></div>
      <p className="mt-2 text-caption text-muted">Unidade: {spec?.unidade ?? "Pendente"} · NCM: {spec?.ncm ?? "Pendente de definição fiscal"}</p>
      <Button className="mt-4" variante="primary" disabled={!canCreate} carregando={ocupado} onClick={() => void executar(cadastrar, true)}>Aprovar atributos e cadastrar</Button>
    </section>}
    {material && <section className={CARD}><h2 className="type-h2 text-text">Registro confirmado no backend</h2>
      <p className="mt-2 font-mono text-body">{material.codigo} · {material.descricao_longa}</p><p className="mt-1 text-caption text-muted">Status persistido: {material.status}</p>
    </section>}
  </div>;
}
