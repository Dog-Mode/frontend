import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PedidoAssistido } from "@/features/cadastro/PedidoAssistido";
import { lerPedidoAssistido, type PedidoAssistido as Pedido, type PortaPedidos } from "@/lib/api/pedidos-api";
import { ErroPorta } from "@/lib/api/tipos";

const novo = (): Pedido => ({ pedido_id: "CAD-1", rodada: 1, status: "NA_FILA_CADASTRISTA", saida: "ITEM_NOVO",
  fila: "ITEM_NOVO", codigo_material: null, pergunta_pendente: null, comparacoes: [], etapas: [],
  motivo: null,
  especificacao: { id_pdm: "PDM001", unidade: "PC", ncm: "7318.15.00", descricao_padrao: "PARAFUSO",
    atributos: [{ atributo: "BITOLA", valor_normalizado: "M16", estado: "confirmado", obrigatorio: true,
      evidencias: [{ metodo: "informado_pelo_solicitante", valor_original: "m16",
        fonte: { tipo: "PEDIDO", documento: "pedido CAD-1", localizacao: null, versao_data: null } }] }] } });

function port(): PortaPedidos {
  return { enviar: vi.fn().mockResolvedValue("CAD-1"), obter: vi.fn().mockResolvedValue(novo()),
    responder: vi.fn().mockResolvedValue(undefined), resolver: vi.fn().mockResolvedValue(undefined),
    cadastrar: vi.fn().mockResolvedValue({ codigo: "90000001", descricao_longa: "PARAFUSO", status: "ATIVO" }) };
}
async function submit() {
  fireEvent.change(screen.getByLabelText(/O que você precisa cadastrar/), { target: { value: "parafuso m16" } });
  fireEvent.click(screen.getByRole("button", { name: "Analisar pedido" }));
  await screen.findByRole("heading", { name: "Item novo" });
}
beforeEach(() => sessionStorage.clear());

describe("assisted request review", () => {
  it("never writes from analysis/polling; requires explicit per-value review", async () => {
    const api = port(); render(<PedidoAssistido porta={api} />);
    await submit();
    expect(api.cadastrar).not.toHaveBeenCalled();
    const approve = screen.getByRole("button", { name: "Aprovar atributos e cadastrar" });
    expect(approve).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Revisei BITOLA e sua evidência" }));
    expect(approve).toBeEnabled();
    fireEvent.click(approve);
    await screen.findByRole("heading", { name: "Registro confirmado no backend" });
    expect(api.cadastrar).toHaveBeenCalledOnce();
  });

  it("requires a correction source and fresh approval after a value edit", async () => {
    const api = port(); render(<PedidoAssistido porta={api} />); await submit();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(screen.getByLabelText("Valor de BITOLA"), { target: { value: "M20" } });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox"));
    const approve = screen.getByRole("button", { name: "Aprovar atributos e cadastrar" });
    expect(approve).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Fonte da correção/), { target: { value: "ficha técnica revisada" } });
    expect(approve).toBeEnabled();
  });

  it("retries an uncertain intake with the same key and original payload", async () => {
    const api = port();
    vi.mocked(api.enviar).mockRejectedValueOnce(new ErroPorta("INDISPONIVEL", "Falhou"));
    render(<PedidoAssistido porta={api} />);
    fireEvent.change(screen.getByLabelText(/O que você precisa cadastrar/), { target: { value: "parafuso m16" } });
    fireEvent.click(screen.getByRole("button", { name: "Analisar pedido" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Analisar pedido" }));
    await screen.findByRole("heading", { name: "Item novo" });
    expect(vi.mocked(api.enviar).mock.calls[0]).toEqual(vi.mocked(api.enviar).mock.calls[1]);
  });

  it("answers the existing request without opening another", async () => {
    const api = port();
    const pending = { ...novo(), status: "AGUARDANDO_SOLICITANTE", saida: "FALTA_INFORMACAO", pergunta_pendente: "Qual a classe?" };
    vi.mocked(api.obter).mockResolvedValueOnce(pending);
    render(<PedidoAssistido porta={api} />);
    fireEvent.change(screen.getByLabelText(/O que você precisa cadastrar/), { target: { value: "parafuso m16" } });
    fireEvent.click(screen.getByRole("button", { name: "Analisar pedido" }));
    await screen.findByText("Qual a classe?");
    fireEvent.change(screen.getByLabelText("Complemento do pedido"), { target: { value: "8.8" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar complemento" }));
    await screen.findByRole("heading", { name: "Item novo" });
    expect(api.responder).toHaveBeenCalledWith("CAD-1", "8.8", false);
    expect(api.enviar).toHaveBeenCalledOnce();
  });

  it("blocks mutation retry until request refresh after an unknown write outcome", async () => {
    const api = port(); vi.mocked(api.cadastrar).mockRejectedValue(new ErroPorta("INDISPONIVEL", "Atualize o pedido"));
    render(<PedidoAssistido porta={api} />); await submit();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Aprovar atributos e cadastrar" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Aprovar atributos e cadastrar" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Atualizar pedido" }));
    await waitFor(() => expect(api.obter).toHaveBeenCalledTimes(2));
    expect(api.cadastrar).toHaveBeenCalledOnce();
  });
});

it("rejects malformed nested evidence instead of trusting a cast", () => {
  expect(() => lerPedidoAssistido({ pedido_id: "CAD-1", status: "CONCLUIDO", rodada: 1, etapas: [],
    decisao: { especificacao: { atributos: [{ atributo: "BITOLA", estado: "confirmado", obrigatorio: true,
      evidencias: [{ fonte: { tipo: "BASE", documento: 7 }, metodo: "extraido" }] }] } } })).toThrow(ErroPorta);
});
