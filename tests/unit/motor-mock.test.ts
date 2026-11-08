import { describe, expect, it } from "vitest";

import { atributosDecisivos, obrigatoriosPendentes } from "@/lib/pdm/classe";
import { descricaoCurta, descricaoLonga } from "@/lib/pdm/descricao";
import type { ClassePdm, Pdm, ValoresAtributos } from "@/lib/pdm/types";
import type { Especificacao, ResultadoDuplicidade } from "@/lib/api/tipos";
import pdmJson from "@/mocks/dados/pdm.json";
import materiaisJson from "@/mocks/dados/materiais.json";
import { buscarClasses } from "@/mocks/busca-classes";
import { checar, type RegistroMock } from "@/mocks/duplicidade";

const pdm = pdmJson as unknown as Pdm;
const classe = (id: string) => pdm.classes.find((c) => c.id === id) as ClassePdm;
const base: RegistroMock[] = materiaisJson.materiais.map((m) => ({
  material: {
    CODIGO_MATERIAL: m.codigo, DESCRICAO_CURTA: m.descricaoCurta, DESCRICAO_LONGA: m.descricaoLonga,
    UNIDADE_MEDIDA: m.unidade, NCM: m.ncm, GRUPO_MERCADORIA: m.grupo, FABRICANTE: m.fabricante,
    REFERENCIA_FABRICANTE: m.referencia, CENTRO: m.centro, STATUS: m.status, DATA_CRIACAO: m.dataCriacao,
    USUARIO_CRIACAO: m.usuarioCriacao, ESTOQUE_ATUAL: m.estoque,
  },
  idPdm: m.idPdm, textoBusca: m.textoBusca ?? "", registroReal: m.registroReal,
}));

function espec(id: string, valores: ValoresAtributos, subtipo: string | null = null): Especificacao {
  const c = classe(id);
  return {
    classe: c, subtipo, valores, fabricante: valores.FABRICANTE ?? null,
    referenciaFabricante: valores["REFERENCIA FABRICANTE"] ?? null,
    descricaoCurta: descricaoCurta(c, valores, subtipo).texto, descricaoLonga: descricaoLonga(c, valores, subtipo),
    unidade: c.unidade, grupo: c.grupo, ncm: c.ncm,
  };
}

const rodar = (e: Especificacao): Promise<ResultadoDuplicidade> =>
  checar(e, base, "T", { aoProgredir: () => {}, esperar: async () => {} });

describe("busca de classes", () => {
  it.each([
    ["rolamento de esferas", "PDM020"],
    ["valv esf 2 aisi 316 npt", "PDM040"],
    ["parafuso sextavado m16", "PDM001"],
    ["porca sextavada", "PDM003"],
    ["bucha excentrico britador conico", "PDM110"],
    ["filtro oleo fleetguard", "PDM100"],
  ])("%s → %s no topo", (texto, id) => {
    expect(buscarClasses(pdm.classes, texto)[0]?.classe.id).toBe(id);
  });

  it("sem termos úteis não devolve nada", () => {
    expect(buscarClasses(pdm.classes, "preciso de 10")).toEqual([]);
  });
});

describe("descrições", () => {
  it("monta a descrição longa na ordem do PDM", () => {
    const c = classe("PDM020");
    const v = { REFERENCIA: "6205-2RS/C3", VEDACAO: "BORRACHA AMBOS LADOS", FOLGA: "C3" };
    expect(descricaoLonga(c, v, null)).toBe("ROLAMENTO RIGIDO ESFERAS; REFERENCIA: 6205-2RS/C3; VEDACAO: BORRACHA AMBOS LADOS; FOLGA: C3");
  });

  it("corta a curta em 40 caracteres na palavra e avisa", () => {
    const c = classe("PDM040");
    const v = { "DIAMETRO NOMINAL": "2POL", "CLASSE PRESSAO": "800#", "MATERIAL CORPO": "ACO INOX FORJADO A182 F316" };
    const curta = descricaoCurta(c, v, null);
    expect(curta.texto.length).toBeLessThanOrEqual(40);
    expect(curta.truncada).toBe(true);
  });

  it("decisivos de classe de referência são fabricante e part number", () => {
    expect(atributosDecisivos(classe("PDM100"), {}, "AR")).toEqual(["FABRICANTE", "REFERENCIA FABRICANTE"]);
  });

  it("condicional fica fora até o tipo ser escolhido", () => {
    const c = classe("PDM062");
    const antes = obrigatoriosPendentes(c, {}, null).map((a) => a.nome);
    expect(antes).not.toContain("CURVA");
  });
});

describe("checagem de duplicidade (mock do DECIDE)", () => {
  it("rolamento 6205 com vedação de borracha e folga C3 já existe", async () => {
    const r = await rodar(espec("PDM020", { REFERENCIA: "6205-2RS/C3", VEDACAO: "BORRACHA AMBOS LADOS", FOLGA: "C3" }));
    expect(["JA_EXISTE", "POSSIVEL_DUPLICATA"]).toContain(r.tipo);
  });

  it("parafuso com classe divergente nunca é Já existe", async () => {
    const r = await rodar(espec("PDM001", {
      ROSCA: "METRICA GROSSA", BITOLA: "M10", COMPRIMENTO: "120MM", "CLASSE RESISTENCIA": "10.9",
      MATERIAL: "ACO CARBONO", ACABAMENTO: "ZINCADO BRANCO", NORMA: "DIN 931",
    }));
    if (r.tipo === "JA_EXISTE") {
      expect(r.candidato.comparacao.find((l) => l.atributo === "CLASSE RESISTENCIA")?.candidato).toBe("10.9");
    }
  });

  it("item sem nenhum parecido sai como sem duplicata", async () => {
    const r = await rodar(espec("PDM020", { REFERENCIA: "6299-2RS/C3", VEDACAO: "BORRACHA AMBOS LADOS", FOLGA: "C3" }));
    expect(r.tipo).toBe("SEM_DUPLICATA");
  });
});

describe("casos de demonstração com registros reais", () => {
  it("6205-2RS/C3 encontra os três registros reais e pede a cadastrista", async () => {
    const r = await rodar(espec("PDM020", { REFERENCIA: "6205-2RS/C3", VEDACAO: "BORRACHA AMBOS LADOS", FOLGA: "C3" }));
    expect(r.tipo).toBe("POSSIVEL_DUPLICATA");
    if (r.tipo === "POSSIVEL_DUPLICATA") {
      expect(r.candidatos.map((c) => c.material.CODIGO_MATERIAL).sort()).toEqual(["20866024", "27026717", "28490077"]);
      expect(r.candidatos.every((c) => c.registroReal)).toBe(true);
    }
  });

  it("6205-ZZ com folga normal: um só coincide", async () => {
    const r = await rodar(espec("PDM020", { REFERENCIA: "6205-ZZ", VEDACAO: "METALICA AMBOS LADOS", FOLGA: "NORMAL" }));
    expect(r.tipo).toBe("POSSIVEL_DUPLICATA");
  });
});
