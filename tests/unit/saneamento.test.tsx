import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "@/app/api/saneamento/[...caminho]/route";
import { descreverPasso, emAndamento } from "@/features/saneamento/passos";
import { SaneamentoBase } from "@/features/saneamento/SaneamentoBase";
import { PortasProvider } from "@/lib/api/portas";
import { criarPortaSaneamento, lerPassos, lerSaneamento } from "@/lib/api/saneamento-api";
import { ErroPorta, type Portas, type PortaSaneamento, type Saneamento } from "@/lib/api/tipos";
import { rotaSaneamentoPermitida } from "@/lib/saneamento/rotas";
vi.mock("@/lib/auth/sessao", () => ({ obterToken: async () => "test-access-token" }));

const ID = "20261108T042132Z-a1f332";

// Trimmed copy of a real GET /api/saneamentos/{id} answer from saneamento-service 0.8.0.
const CONCLUIDO = {
  id: ID,
  modo: "agente",
  pedido: "Saneie a base de materiais runs/uploads/d2/01_base_materiais.xlsx usando a PDM runs/uploads/ac/03_padrao_cadastro_PDM.xlsx.",
  status: "concluido",
  criado_em: "2026-11-08T04:21:32.790+00:00",
  iniciado_em: "2026-11-08T04:21:32.791+00:00",
  terminado_em: "2026-11-08T04:23:55.120+00:00",
  resposta: "**1. Situação:** concluído.\n\n**2. Antes e depois:** 23.554 → 21.129.\n- 59.874 pares na aba REVISAO",
  saneamentos: [
    {
      antes: { entrada: { uri: "runs/uploads/d2/01_base_materiais.xlsx" }, materiais: 23554 },
      depois: {
        saida: `runs/saida/${ID}`,
        materiais: 21129,
        grupos_consolidados: 1803,
        codigos_absorvidos: 2425,
        pares_para_revisao: 59874,
      },
      verificacao: { valido: true, problemas: [], decisoes: 269190 },
    },
  ],
  auditoria: `runs/auditoria/${ID}`,
  erro: null,
  arquivos: ["antes_depois.jsonl.gz", "base_sanitizada.xlsx", "log_decisoes.jsonl.gz", "manifest.json"].map((nome) => ({
    nome,
    url: `/api/saneamentos/${ID}/arquivos/${nome}`,
  })),
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  sessionStorage.clear();
});

describe("proxy /api/saneamento", () => {
  it("deixa passar só as rotas da tela", () => {
    expect(rotaSaneamentoPermitida("GET", ["saude"])).toBe(true);
    expect(rotaSaneamentoPermitida("POST", ["arquivos"])).toBe(true);
    expect(rotaSaneamentoPermitida("POST", ["saneamentos"])).toBe(true);
    expect(rotaSaneamentoPermitida("GET", ["saneamentos", ID, "eventos"])).toBe(true);
    expect(rotaSaneamentoPermitida("GET", ["saneamentos", ID, "arquivos", "base_sanitizada.xlsx"])).toBe(true);
    expect(rotaSaneamentoPermitida("GET", ["saneamentos", ID, "arquivos", "segredo.txt"])).toBe(false);
    expect(rotaSaneamentoPermitida("GET", ["saneamentos", "..", "arquivos", "manifest.json"])).toBe(false);
    expect(rotaSaneamentoPermitida("POST", ["saneamentos", ID])).toBe(false);
    expect(rotaSaneamentoPermitida("GET", ["docs"])).toBe(false);
  });

  it("responde 503 sem GATEWAY_URL e 404 fora das rotas", async () => {
    const ctx = (caminho: string[]) => ({ params: Promise.resolve({ caminho }) });
    vi.stubEnv("GATEWAY_URL", "");
    expect((await GET(new Request("http://f/api/saneamento/saude"), ctx(["saude"]))).status).toBe(503);
    vi.stubEnv("GATEWAY_URL", "http://servico:8000/");
    expect((await GET(new Request("http://f/api/saneamento/docs"), ctx(["docs"]))).status).toBe(404);
  });

  it("repassa para o serviço e mantém o nome do arquivo baixado", async () => {
    vi.stubEnv("GATEWAY_URL", "http://servico:8000/");
    const servico = vi.fn().mockResolvedValue(
      new Response("xlsx", { headers: { "content-type": "application/vnd.ms-excel", "content-disposition": 'attachment; filename="base_sanitizada.xlsx"', "x-interno": "1" } }),
    );
    vi.stubGlobal("fetch", servico);
    const r = await GET(new Request("http://f/x", { headers: {
      authorization: "Bearer test-access-token", "x-internal-token": "forged", "x-user-role": "admin",
    } }), { params: Promise.resolve({ caminho: ["saneamentos", ID, "arquivos", "base_sanitizada.xlsx"] }) });
    expect(servico.mock.calls[0][0]).toBe(`http://servico:8000/saneamento/api/saneamentos/${ID}/arquivos/base_sanitizada.xlsx`);
    expect(r.headers.get("content-disposition")).toContain("base_sanitizada.xlsx");
    expect(r.headers.get("x-interno")).toBeNull();
    const forwarded = servico.mock.calls[0][1].headers as Headers;
    expect(forwarded.get("authorization")).toBe("Bearer test-access-token");
    expect(forwarded.get("x-internal-token")).toBeNull();
    expect(forwarded.get("x-user-role")).toBeNull();
    expect(await r.text()).toBe("xlsx");
    servico.mockResolvedValue(Response.json({ id: ID, status: "na_fila" }, { status: 202 }));
    const iniciado = await POST(
      new Request("http://f/x", { method: "POST", headers: { "content-type": "application/json" }, body: '{"entrada":"a.xlsx"}' }),
      { params: Promise.resolve({ caminho: ["saneamentos"] }) },
    );
    expect(iniciado.status).toBe(202);
    expect(servico.mock.calls[1][1].method).toBe("POST");
  });
});

describe("porta de saneamento", () => {
  it("envia o token e recusa downloads fora das rotas permitidas", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: "ok" }));
    vi.stubGlobal("fetch", fetcher);
    const porta = criarPortaSaneamento();
    await porta.saude();
    expect((fetcher.mock.calls[0][1].headers as Headers).get("authorization")).toBe("Bearer test-access-token");
    await expect(porta.baixar({ nome: "manifest.json", url: "/api/saneamento/saneamentos/../../secret" })).rejects.toMatchObject({ codigo: "RESPOSTA_INVALIDA" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("lê a resposta real do serviço e aponta os downloads para o proxy", () => {
    const s = lerSaneamento(CONCLUIDO);
    expect(s.numeros).toMatchObject({ materiaisAntes: 23554, materiaisDepois: 21129, gruposConsolidados: 1803, paresParaRevisao: 59874, verificacaoValida: true });
    expect(s.arquivos.map((a) => a.nome)).toEqual(["base_sanitizada.xlsx", "log_decisoes.jsonl.gz", "antes_depois.jsonl.gz", "manifest.json"]);
    expect(s.arquivos[0]!.url).toBe(`/api/saneamento/saneamentos/${ID}/arquivos/base_sanitizada.xlsx`);
    expect(() => lerSaneamento({ id: ID, status: "inventado" })).toThrow(ErroPorta);
  });

  it("explica serviço não configurado e repassa as mensagens do serviço", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ erro: { codigo: "SANEAMENTO_NAO_CONFIGURADO", mensagem: "x" } }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ detail: "envie uma planilha .xlsx ou .csv" }, { status: 400 }));
    vi.stubGlobal("fetch", fetcher);
    const porta = criarPortaSaneamento();
    await expect(porta.saude()).rejects.toMatchObject({ codigo: "NAO_CONFIGURADO", message: expect.stringContaining("administrador") });
    await expect(porta.enviarArquivo(new File(["x"], "a.txt"))).rejects.toMatchObject({ message: "Envie uma planilha .xlsx ou .csv." });
    expect(fetcher.mock.calls[1][0]).toBe("/api/saneamento/arquivos");
    expect(fetcher.mock.calls[1][1].body).toBeInstanceOf(FormData);
  });

  it("traduz os passos auditados do agente", () => {
    const passos = lerPassos([
      { seq: 1, ts: "2026-11-08T04:21:32.478+00:00", tipo: "inicio" },
      { seq: 3, ts: "2026-11-08T04:21:37.000+00:00", tipo: "modelo", chamadas: ["sanear_arquivo"] },
    ]);
    expect(descreverPasso(passos[1]!).titulo).toBe("O modelo decidiu sanear a base");
    expect(emAndamento(passos, "executando")).toContain("cerca de 2 minutos");
    const falhou = lerPassos([{ seq: 4, ts: "x", tipo: "ferramenta", ferramenta: "listar_arquivos", erro: "fora dos prefixos" }])[0]!;
    expect(descreverPasso(falhou)).toMatchObject({ titulo: "Não foi possível listar os arquivos", detalhe: "fora dos prefixos", tom: "erro" });
  });
});

describe("tela de saneamento", () => {
  function portas(saneamento: Partial<PortaSaneamento>): Portas {
    const resto = vi.fn();
    return {
      modo: "mock",
      pdm: { carregar: resto },
      buscaClasses: { buscar: resto },
      cadastro: { checarDuplicidade: resto, cadastrar: resto, usarCodigo: resto },
      lote: { processar: resto, exemplo: () => null },
      saneamento: {
        fontes: async () => ({ base: null, pdm: null, bases: [], pdms: [], envio_permitido: true }),
        aprovar: vi.fn(), consolidar: vi.fn(),
        baixar: vi.fn(),
        saude: async () => ({ versao: "0.8.0", provedorPadrao: "claude", chaveConfigurada: true }),
        enviarArquivo: async (f: File) => ({ caminho: `runs/uploads/x/${f.name}`, nome: f.name, bytes: 2_640_359 }),
        iniciar: vi.fn(),
        consultar: vi.fn(),
        passos: async () => [],
        ...saneamento,
      },
    };
  }

  it("envia os arquivos, aperta Sanitizar e mostra o resultado com os downloads", async () => {
    const user = userEvent.setup();
    const concluido = lerSaneamento(CONCLUIDO);
    const iniciar = vi.fn(async (): Promise<Saneamento> => ({ ...concluido, status: "executando", numeros: null, arquivos: [], resposta: null }));
    render(
      <PortasProvider portas={portas({ iniciar, consultar: async () => concluido })}>
        <SaneamentoBase />
      </PortasProvider>,
    );
    expect(await screen.findByText(/Conectado ao saneamento-service/)).toBeInTheDocument();
    const sanitizar = screen.getByRole("button", { name: "Sanitizar" });
    expect(sanitizar).toBeDisabled();
    await user.upload(screen.getByLabelText(/^Base de materiais/), new File(["b"], "01_base_materiais.xlsx"));
    await user.upload(screen.getByLabelText(/^PDM \(padrão descritivo/), new File(["p"], "03_padrao_cadastro_PDM.xlsx"));
    expect(await screen.findByText("01_base_materiais.xlsx")).toBeInTheDocument();
    await user.click(sanitizar);
    expect(iniciar).toHaveBeenCalledWith({
      entrada: "runs/uploads/x/01_base_materiais.xlsx",
      pdm: "runs/uploads/x/03_padrao_cadastro_PDM.xlsx",
      modo: "agente",
    });
    expect(await screen.findByRole("heading", { name: "Base sanitizada" })).toBeInTheDocument();
    expect(screen.getByText("21.129")).toBeInTheDocument();
    expect(screen.getByText("Verificação válida")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Baixar base sanitizada/ })).toHaveAttribute(
      "href",
      `/api/saneamento/saneamentos/${ID}/arquivos/base_sanitizada.xlsx`,
    );
    expect(sessionStorage.getItem("saneamento:atual")).toBe(ID);
  });

  it("sem chave de API, só libera o modo direto", async () => {
    const user = userEvent.setup();
    render(
      <PortasProvider portas={portas({ saude: async () => ({ versao: "0.8.0", provedorPadrao: "claude", chaveConfigurada: false }) })}>
        <SaneamentoBase />
      </PortasProvider>,
    );
    await user.upload(await screen.findByLabelText(/^Base de materiais/), new File(["b"], "base.xlsx"));
    await user.upload(screen.getByLabelText(/^PDM \(padrão descritivo/), new File(["p"], "pdm.xlsx"));
    expect(await screen.findByText(/sem chave de API/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sanitizar" })).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: "Direto, sem IA" }));
    expect(screen.getByRole("button", { name: "Sanitizar" })).toBeEnabled();
  });

  it("avisa quando o serviço não está configurado", async () => {
    render(
      <PortasProvider
        portas={portas({ saude: async () => Promise.reject(new ErroPorta("NAO_CONFIGURADO", "O serviço de saneamento não está configurado. Defina GATEWAY_URL no servidor do frontend.")) })}
      >
        <SaneamentoBase />
      </PortasProvider>,
    );
    expect(await screen.findByText(/Defina GATEWAY_URL/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Base de materiais/)).toBeDisabled();
  });
  it("loads S3 sources and starts without uploading files", async () => {
    const user = userEvent.setup();
    const iniciar = vi.fn(async () => lerSaneamento(CONCLUIDO));
    render(<PortasProvider portas={portas({ iniciar, fontes: async () => ({ base: "s3://bucket/base.csv", pdm: "s3://bucket/pdm.xlsx", bases: ["s3://bucket/base.csv"], pdms: ["s3://bucket/pdm.xlsx"], envio_permitido: false }) })}><SaneamentoBase /></PortasProvider>);
    expect(await screen.findByRole("combobox", { name: /Base de materiais/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sanitizar" }));
    expect(iniciar).toHaveBeenCalledWith({ entrada: "s3://bucket/base.csv", pdm: "s3://bucket/pdm.xlsx", modo: "agente" });
  });

});
