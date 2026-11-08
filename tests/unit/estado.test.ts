import { describe, expect, it } from "vitest";

import { ESTADO_INICIAL, derivar, reducer, type Acao, type EstadoCadastro } from "@/features/cadastro/estado";
import type { ResultadoDuplicidade } from "@/lib/api/tipos";
import type { ClassePdm, Pdm } from "@/lib/pdm/types";
import pdmJson from "@/mocks/dados/pdm.json";

const pdm = pdmJson as unknown as Pdm;
const classe = (id: string) => pdm.classes.find((c) => c.id === id) as ClassePdm;
const aplicar = (acoes: Acao[], e: EstadoCadastro = ESTADO_INICIAL) => acoes.reduce(reducer, e);
const semDuplicata: ResultadoDuplicidade = { tipo: "SEM_DUPLICATA", checagem: "c", consultados: 1, motivo: "", descartados: [] };

describe("estado do cadastro individual", () => {
  it("só fica pronto para checar com todos os obrigatórios no formato", () => {
    let e = aplicar([{ tipo: "classe", classe: classe("PDM020") }, { tipo: "atributo", nome: "REFERENCIA", valor: "6205-2rs/c3" }]);
    expect(derivar(e).prontoParaChecar).toBe(false);
    e = aplicar(
      [
        { tipo: "atributo", nome: "VEDACAO", valor: "BORRACHA AMBOS LADOS" },
        { tipo: "atributo", nome: "FOLGA", valor: "C3" },
      ],
      e,
    );
    const d = derivar(e);
    expect(d.prontoParaChecar).toBe(true);
    expect(d.valores.REFERENCIA).toBe("6205-2RS/C3");
    // The original stays as typed: normalization is for comparing, never for overwriting.
    expect(e.originais.REFERENCIA).toBe("6205-2rs/c3");
  });

  it("formato fora do PDM bloqueia a checagem", () => {
    const e = aplicar([
      { tipo: "classe", classe: classe("PDM040") },
      { tipo: "atributo", nome: "DIAMETRO NOMINAL", valor: "DN 50" },
    ]);
    expect(derivar(e).errosFormato).toContain("DIAMETRO NOMINAL");
  });

  it("mudar um atributo invalida o resultado anterior", () => {
    const e = aplicar([
      { tipo: "classe", classe: classe("PDM020") },
      { tipo: "checagem_inicio", chave: "k" },
      { tipo: "checagem_fim", chave: "k", resultado: semDuplicata },
      { tipo: "atributo", nome: "FOLGA", valor: "C3" },
    ]);
    expect(e.checagem.fase).toBe("ocioso");
  });

  it("resposta de uma checagem antiga é ignorada", () => {
    const e = aplicar([
      { tipo: "checagem_inicio", chave: "nova" },
      { tipo: "checagem_fim", chave: "velha", resultado: semDuplicata },
    ]);
    expect(e.checagem.fase).toBe("buscando");
  });

  it("NCM de filtro vem do subtipo", () => {
    const e = aplicar([
      { tipo: "classe", classe: classe("PDM100") },
      { tipo: "subtipo", subtipo: "AR" },
    ]);
    expect(derivar(e).ncm).toMatchObject({ estado: "derivado", ncm: "8421.31.00" });
  });
});
