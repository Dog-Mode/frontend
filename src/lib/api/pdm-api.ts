/** Authenticated PDM reads; API mode never replaces a failed request with mock data. */
import { ErroPorta, type Portas } from "@/lib/api/tipos";
import { obterToken } from "@/lib/auth/sessao";
import type { ClassePdm, Pdm } from "@/lib/pdm/types";

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const textos = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === "string");
const opcional = (v: unknown) => v === null || typeof v === "string";

export function classeValida(v: unknown): v is ClassePdm {
  if (!objeto(v)) return false;
  return ["id", "substantivo", "grupo", "unidade", "criterio"].every(k => typeof v[k] === "string") &&
    ["qualificador", "grupoDescricao", "unidadeDescricao", "ncm"].every(k => opcional(v[k])) &&
    typeof v.porReferencia === "boolean" && textos(v.substantivos) &&
    Array.isArray(v.ncmOpcoes) && v.ncmOpcoes.every(n => objeto(n) && typeof n.ncm === "string" && typeof n.regra === "string") &&
    Array.isArray(v.atributos) && v.atributos.every(a => objeto(a) && typeof a.nome === "string" && Number.isInteger(a.ordem) &&
      typeof a.obrigatorio === "boolean" && typeof a.quando === "string" && typeof a.formato === "string" && textos(a.valores)) &&
    objeto(v.fonte) && typeof v.fonte.arquivo === "string" && typeof v.fonte.aba === "string" && Number.isInteger(v.fonte.linha);
}

async function ler(caminho: string, signal?: AbortSignal): Promise<unknown> {
  const token = await obterToken();
  const r = await fetch(`/api/gw/v1/pdm${caminho}`, {
    signal, cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!r.ok) throw new ErroPorta(r.status === 401 ? "NAO_AUTENTICADO" : "PDM_INDISPONIVEL",
    r.status === 401 ? "Entre na sua conta para consultar o PDM." : "Não foi possível consultar o PDM. Tente novamente.");
  try { return await r.json(); } catch {
    console.warn("PDM response was not JSON");
    throw new ErroPorta("RESPOSTA_INESPERADA", "O serviço retornou um PDM inválido.");
  }
}

export function criarPortasPdmApi(): Pick<Portas, "pdm" | "buscaClasses"> {
  return {
    pdm: { async carregar(): Promise<Pdm> {
      const v = await ler("");
      if (!objeto(v) || !Array.isArray(v.classes) || !v.classes.every(classeValida) || !textos(v.regras))
        throw new ErroPorta("RESPOSTA_INESPERADA", "O serviço retornou um PDM inválido.");
      return { classes: v.classes, regras: v.regras };
    } },
    buscaClasses: { async buscar(texto, sinal) {
      const v = await ler(`/classes?q=${encodeURIComponent(texto)}&limite=10`, sinal);
      if (!Array.isArray(v) || !v.every(s => objeto(s) && classeValida(s.classe) &&
        typeof s.score === "number" && Number.isFinite(s.score) && textos(s.termos) &&
        (s.metodo === undefined || ["textual", "semantic", "id"].includes(String(s.metodo)))))
        throw new ErroPorta("RESPOSTA_INESPERADA", "O serviço retornou classes inválidas.");
      return v.map(s => ({ metodo: s.metodo as "textual" | "semantic" | "id" | undefined, classe: s.classe as ClassePdm, score: s.score as number,
        similaridade: 0, termos: s.termos as string[] }));
    } },
  };
}
