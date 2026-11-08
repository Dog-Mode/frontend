/**
 * Mock of Busca similares + DECIDE for the individual registration.
 *
 * Retrieval stands in for the busca-service: candidates of the same PDM class, ordered by word
 * overlap. Judgement copies the cadastro-service DECIDE step: MESMO only when every decisive
 * attribute is equal, DIFERENTE when any one differs, INSUFICIENTE when the candidate lacks a value.
 * One MESMO → JA_EXISTE; several MESMO or any INSUFICIENTE → POSSIVEL_DUPLICATA; else SEM_DUPLICATA.
 */

import { atributosComEstado, atributosDecisivos } from "@/lib/pdm/classe";
import { tokens } from "@/lib/pdm/normaliza";
import type { ClassePdm } from "@/lib/pdm/types";
import type {
  Candidato,
  Especificacao,
  Julgamento,
  LinhaComparacao,
  MaterialBase,
  ResultadoDuplicidade,
} from "@/lib/api/tipos";
import { extrairAtributos, formaComparavel } from "@/mocks/extrator";

export interface RegistroMock {
  material: MaterialBase;
  idPdm: string | null;
  textoBusca: string;
  registroReal: boolean;
  /** Attributes known with certainty (materials registered in this session); otherwise extracted. */
  atributos?: Record<string, string>;
}

// The real search returns a short ranked list; judging the whole class would turn every record
// without attributes into a "possible duplicate".
const LIMITE_CANDIDATOS = 40;

/** Search words: tokens plus the parts of codes ("6205-2RS/C3" → 6205, 2RS, C3; "6205DDUC3" → 6205). */
export function termosBusca(texto: string): Set<string> {
  const saida = new Set<string>();
  for (const t of tokens(texto)) {
    saida.add(t);
    for (const parte of t.split(/[-/]/)) if (parte) saida.add(parte);
    const numero = t.match(/^\d{3,}/)?.[0];
    if (numero) saida.add(numero);
  }
  return saida;
}

// Codes (tokens with digits: 6205, M12, 1R1808) weigh more than words, like the exact-reference
// mode of the real search; otherwise verbose records full of generic words win the ranking.
const peso = (t: string) => (/\d/.test(t) ? 3 : 1);

function sobreposicao(consulta: Set<string>, texto: string): number {
  const alvo = termosBusca(texto);
  if (consulta.size === 0 || alvo.size === 0) return 0;
  let total = 0;
  let n = 0;
  for (const t of consulta) {
    total += peso(t);
    if (alvo.has(t)) n += peso(t);
  }
  return n / total;
}

function valoresCandidato(classe: ClassePdm, r: RegistroMock): Record<string, string> {
  if (r.atributos) return r.atributos;
  const extraidos = extrairAtributos(classe, r.textoBusca);
  if (r.material.FABRICANTE) extraidos.FABRICANTE = r.material.FABRICANTE;
  if (r.material.REFERENCIA_FABRICANTE) extraidos["REFERENCIA FABRICANTE"] = r.material.REFERENCIA_FABRICANTE;
  return extraidos;
}

function valorPedido(e: Especificacao, atributo: string): string | null {
  if (atributo === "FABRICANTE") return e.valores.FABRICANTE ?? e.fabricante;
  if (atributo === "REFERENCIA FABRICANTE") return e.valores["REFERENCIA FABRICANTE"] ?? e.referenciaFabricante;
  return e.valores[atributo] ?? null;
}

/** Reference classes: the part number usually sits in the text when the column is empty. */
function referenciaNoTexto(textoBusca: string, referencia: string | null): string | null {
  if (!referencia) return null;
  const alvo = referencia.replace(/[\s-]/g, "");
  const achado = tokens(textoBusca).find((t) => t.replace(/[\s-]/g, "") === alvo);
  return achado ?? null;
}

export function julgar(e: Especificacao, r: RegistroMock, score: number): Candidato {
  const classe = e.classe;
  const valores = valoresCandidato(classe, r);
  if (classe.porReferencia && !valores["REFERENCIA FABRICANTE"]) {
    const ref = referenciaNoTexto(r.textoBusca, valorPedido(e, "REFERENCIA FABRICANTE"));
    if (ref) valores["REFERENCIA FABRICANTE"] = ref;
  }
  const decisivos = new Set(atributosDecisivos(classe, e.valores, e.subtipo));
  const nomes = classe.porReferencia
    ? ["FABRICANTE", "REFERENCIA FABRICANTE"]
    : atributosComEstado(classe, e.valores, e.subtipo)
        .filter((a) => a.estado !== "nao_aplica")
        .map((a) => a.atributo.nome);
  // Optional attributes the request left empty say nothing either way: they stay out of the view.
  const comparacao: LinhaComparacao[] = nomes
    .filter((atributo) => decisivos.has(atributo) || valorPedido(e, atributo) !== null)
    .map((atributo) => {
      const pedido = valorPedido(e, atributo);
      const candidato = valores[atributo] ?? null;
      let relacao: LinhaComparacao["relacao"];
      let nota: string | undefined;
      if (candidato === null || pedido === null) relacao = "ausente_candidato";
      else {
        const igual = formaComparavel(classe, atributo, pedido) === formaComparavel(classe, atributo, candidato);
        relacao = igual ? "igual" : "diverge";
        if (igual && pedido !== candidato) nota = "mesma série; vedação e folga são comparadas nas linhas próprias";
      }
      return { atributo, pedido, candidato, relacao, decisivo: decisivos.has(atributo), nota };
    });
  const linhasDecisivas = comparacao.filter((l) => l.decisivo);
  const divergentes = linhasDecisivas.filter((l) => l.relacao === "diverge");
  const ausentes = linhasDecisivas.filter((l) => l.relacao === "ausente_candidato");
  let julgamento: Julgamento;
  let motivo: string;
  if (r.idPdm && r.idPdm !== classe.id) {
    julgamento = "DIFERENTE";
    motivo = `classe diferente (${r.idPdm})`;
  } else if (divergentes.length > 0) {
    julgamento = "DIFERENTE";
    motivo = `diverge em ${divergentes.map((l) => l.atributo).join(", ")}`;
  } else if (ausentes.length === 0 && linhasDecisivas.length > 0) {
    julgamento = "MESMO";
    motivo = "todos os atributos decisivos coincidem";
  } else {
    julgamento = "INSUFICIENTE";
    motivo = `candidato sem ${ausentes.map((l) => l.atributo).join(", ")}`;
  }
  return { material: r.material, idPdm: r.idPdm, score, julgamento, motivo, comparacao, registroReal: r.registroReal };
}

export interface OpcoesChecagem {
  aoProgredir: (consultados: number, total: number, candidatos: number) => void;
  esperar: (ms: number) => Promise<void>;
  sinal?: AbortSignal;
}

export async function checar(
  e: Especificacao,
  base: RegistroMock[],
  checagem: string,
  opcoes: OpcoesChecagem,
): Promise<ResultadoDuplicidade> {
  // Unclassified records stay in: DECIDE only separates a candidate whose class is known and different.
  const daClasse = base.filter((r) => r.idPdm === e.classe.id || r.idPdm === null);
  // Values only: attribute names ("REFERENCIA", "VEDACAO") would dilute the overlap with legacy text.
  const consulta = termosBusca(
    [e.descricaoLonga.split(";")[0] ?? "", ...Object.values(e.valores), e.fabricante ?? "", e.referenciaFabricante ?? ""].join(" "),
  );
  const referencias = new Set(
    [...termosBusca([e.valores.REFERENCIA ?? "", e.valores["REFERENCIA FABRICANTE"] ?? "", e.referenciaFabricante ?? ""].join(" "))].filter(
      (t) => /\d/.test(t) && t.length >= 4,
    ),
  );
  const ranqueados: Array<{ r: RegistroMock; score: number }> = [];
  // Walk the class in slices so the screen can show the search progressing over real records.
  const fatia = Math.max(1, Math.ceil(daClasse.length / 14));
  for (let i = 0; i < daClasse.length; i += fatia) {
    if (opcoes.sinal?.aborted) throw new DOMException("cancelado", "AbortError");
    for (const r of daClasse.slice(i, i + fatia)) {
      if (r.material.STATUS !== "ATIVO") continue;
      let score = sobreposicao(consulta, r.textoBusca);
      // Exact-reference mode of the real search: a record carrying the reference goes first.
      if (referencias.size > 0 && [...termosBusca(r.textoBusca)].some((t) => referencias.has(t))) score = 0.9 + score / 10;
      if (score >= 0.15) ranqueados.push({ r, score });
    }
    opcoes.aoProgredir(Math.min(daClasse.length, i + fatia), daClasse.length, ranqueados.length);
    await opcoes.esperar(70);
  }
  ranqueados.sort((a, b) => b.score - a.score);
  const julgados = ranqueados.slice(0, LIMITE_CANDIDATOS).map(({ r, score }) => julgar(e, r, score));
  // Mock simplification of the search ranking: a record lacking the first decisive attribute in PDM
  // order (REFERENCIA, BITOLA, DIAMETRO NOMINAL...) shares only generic values and is not "near".
  const primeiro = julgados[0]?.comparacao.find((l) => l.decisivo)?.atributo;
  const proximos = julgados.filter(
    (c) => c.julgamento !== "INSUFICIENTE" || c.comparacao.some((l) => l.atributo === primeiro && l.relacao === "igual"),
  );
  const mesmos = proximos.filter((c) => c.julgamento === "MESMO");
  const insuficientes = proximos.filter((c) => c.julgamento === "INSUFICIENTE");
  const descartados = proximos.filter((c) => c.julgamento === "DIFERENTE").slice(0, 3);
  const base_ = { checagem, consultados: daClasse.length, descartados };
  if (mesmos.length === 1) {
    return { ...base_, tipo: "JA_EXISTE", candidato: mesmos[0]!, motivo: "um material ATIVO coincide em todos os atributos decisivos" };
  }
  if (mesmos.length > 1) {
    return {
      ...base_,
      tipo: "POSSIVEL_DUPLICATA",
      candidatos: mesmos.slice(0, 3),
      motivo: "mais de um material ATIVO coincide: possível duplicidade na base",
    };
  }
  if (insuficientes.length > 0) {
    return { ...base_, tipo: "POSSIVEL_DUPLICATA", candidatos: insuficientes.slice(0, 3), motivo: "há candidato próximo sem evidência suficiente" };
  }
  return {
    ...base_,
    tipo: "SEM_DUPLICATA",
    motivo: "especificação suficiente e nenhum material com os mesmos atributos decisivos",
  };
}
