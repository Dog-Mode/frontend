import { describe, expect, it } from "vitest";

import { ErroPlanilha, lerCsv, linhasDaTabela } from "@/lib/lote/planilha";
import type { Pdm } from "@/lib/pdm/types";
import pdmJson from "@/mocks/dados/pdm.json";
import { classificar } from "@/mocks/lote";

const pdm = pdmJson as unknown as Pdm;

describe("planilha", () => {
  it("lê CSV com aspas, vírgulas e quebra de linha dentro do anexo", () => {
    const csv = 'ID_PEDIDO,TEXTO_SOLICITACAO,CONTEUDO_ANEXO\r\nSC-1,"parafuso, M12","Produto: Retentor\nLargura: 15mm"\r\nSC-2,"diz ""oi""",\r\n';
    const linhas = linhasDaTabela(lerCsv(csv));
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toMatchObject({ id: "SC-1", texto: "parafuso, M12", conteudoAnexo: "Produto: Retentor\nLargura: 15mm", linha: 2 });
    expect(linhas[1]!.texto).toBe('diz "oi"');
  });

  it("aceita cabeçalho com acento e caixa diferente", () => {
    const linhas = linhasDaTabela([["id_pedido", "Texto Solicitação", "Urgência"], ["SC-9", "rolamento 6205", "ALTA"]]);
    expect(linhas[0]).toMatchObject({ id: "SC-9", texto: "rolamento 6205", urgencia: "ALTA", canal: "PLANILHA" });
  });

  it("recusa planilha sem a coluna de texto", () => {
    expect(() => linhasDaTabela([["ID_PEDIDO", "CENTRO"], ["SC-1", "1200"]])).toThrow(ErroPlanilha);
  });
});

describe("classificação do lote (mock)", () => {
  it.each([
    ["licença de software de CAD por 12 meses", "SERVICO"],
    ["Serviço de calibração de manômetros da casa de bombas", "SERVICO"],
    ["notebook 16gb ram para o técnico de automação", "FORA_DO_PDM"],
    ["Café em pó 500g para o refeitório da mina", "FORA_DO_PDM"],
    ["precisamos de retentor 75 mm 100 mm 13 mm ba nbr pra bomba da barragem", "CLASSE"],
    ["Generic | Ball valve | 1POL, 150#, A216 WCB, RF flanged, reduced bore, metal-metal, lever", "CLASSE"],
  ])("%s → %s", (texto, tipo) => {
    expect(classificar(pdm, texto).tipo).toBe(tipo);
  });

  it("guarda-chuva primeiro: bucha de britador vai para sobressalentes (PDM110)", () => {
    const c = classificar(pdm, "favor cadastrar bucha excentrico britador conico RAPTOR 450 flsmidth 1626003064");
    expect(c).toMatchObject({ tipo: "CLASSE", classe: { id: "PDM110" } });
  });

  it("ficha anexa: a linha PRODUTO define a classe", () => {
    const c = classificar(pdm, "Segue ficha técnica em anexo.\nFICHA TÉCNICA\nProduto: Retentor\nDiametro eixo: 60 mm");
    expect(c).toMatchObject({ tipo: "CLASSE", classe: { id: "PDM032" } });
  });
});
