"""Export the challenge data used by the frontend mock adapter.

Reads the ETL SQLite (``etl/data/processed/materiais.sqlite`` in the parent repository) and writes
JSON files under ``src/mocks/dados/``. Only the Python standard library is used, so it runs with any
Python 3.11+:

    python scripts/gerar_dados_mock.py --sqlite ../../etl/data/processed/materiais.sqlite

The mock never reads the SQLite at runtime: the JSON files are committed, and every file records the
source table, the ETL run id and the SHA-256 of the source spreadsheets, so each value stays traceable.
"""

import argparse
import json
import sqlite3
from pathlib import Path

# Per-class cap keeps the bundle small (dynamic import, mock mode only). The high-risk families of
# the briefing (fasteners, valves, bearings) and filters get a larger share; every class is sampled
# with an even stride, so the sample keeps the real variety: abbreviations, legacy formats, blocked
# and obsolete codes.
_LIMITE_POR_CLASSE = 60
_LIMITE_ALTO_RISCO = 300
_ALTO_RISCO = {"PDM001", "PDM003", "PDM020", "PDM040", "PDM100"}
_SAIDA = Path(__file__).resolve().parent.parent / "src" / "mocks" / "dados"
_ORGANIZACAO = Path(__file__).resolve().parent.parent / "src" / "lib" / "dominio" / "organizacao.ts"


def _linhas(conn: sqlite3.Connection, sql: str, *args: object) -> list[dict]:
    conn.row_factory = sqlite3.Row
    return [dict(r) for r in conn.execute(sql, args)]


def _valores(texto: str | None) -> list[str]:
    return [v.strip() for v in (texto or "").split("|") if v.strip()]


def _pdm(conn: sqlite3.Connection) -> dict:
    grupos = {g["grupo_mercadoria"]: g["descricao"] for g in _linhas(conn, "SELECT * FROM pdm_grupo")}
    unidades = {u["unidade"]: u["descricao"] for u in _linhas(conn, "SELECT * FROM pdm_unidade")}
    classes = []
    for c in _linhas(conn, "SELECT * FROM pdm_classe ORDER BY id_pdm"):
        atributos = [
            {
                "nome": a["atributo"],
                "ordem": int(a["ordem"]),
                "obrigatorio": a["obrigatorio"] == "S",
                "quando": a["quando_se_aplica"],
                "formato": a["formato"],
                "valores": _valores(a["valores_permitidos"]),
            }
            for a in _linhas(conn, "SELECT * FROM pdm_atributo WHERE id_pdm = ? ORDER BY CAST(ordem AS INTEGER)", c["id_pdm"])
        ]
        ncms = _linhas(conn, "SELECT ncm, regra FROM pdm_ncm WHERE id_pdm = ? ORDER BY fonte_linha, ncm", c["id_pdm"])
        substantivos = [s["substantivo_qualificador"] for s in
                        _linhas(conn, "SELECT substantivo_qualificador FROM pdm_substantivo WHERE id_pdm = ?", c["id_pdm"])]
        classes.append({
            "id": c["id_pdm"],
            "substantivo": c["substantivo"],
            "qualificador": c["qualificador"],
            "grupo": c["grupo_mercadoria"],
            "grupoDescricao": grupos.get(c["grupo_mercadoria"]),
            "unidade": c["unidade_padrao"],
            "unidadeDescricao": unidades.get(c["unidade_padrao"]),
            "ncm": None if (c["ncm"] or "").startswith("ver") else c["ncm"],
            "ncmOpcoes": ncms,
            "criterio": c["criterio_identidade"],
            "porReferencia": (c["criterio_identidade"] or "").startswith("REFERENCIA"),
            "substantivos": substantivos,
            "atributos": atributos,
            "fonte": {"arquivo": c["fonte_arquivo"], "aba": c["fonte_aba"], "linha": c["fonte_linha"]},
        })
    regras = [r["regra"] for r in _linhas(conn, "SELECT regra FROM pdm_regra ORDER BY fonte_linha")]
    return {"classes": classes, "regras": regras}


def _materiais(conn: sqlite3.Connection) -> list[dict]:
    # raw_material keeps the 15 base columns as delivered; material adds the ETL's normalized search
    # text and proposed class. The last 15 rows of the spreadsheet are the real products.
    total = conn.execute("SELECT max(fonte_linha) FROM raw_material").fetchone()[0]
    sql = (
        "SELECT r.CODIGO_MATERIAL AS codigo, r.DESCRICAO_CURTA AS descricaoCurta, r.DESCRICAO_LONGA AS descricaoLonga, "
        "r.UNIDADE_MEDIDA AS unidade, r.NCM AS ncm, r.GRUPO_MERCADORIA AS grupo, r.FABRICANTE AS fabricante, "
        "r.REFERENCIA_FABRICANTE AS referencia, r.CENTRO AS centro, r.STATUS AS status, r.DATA_CRIACAO AS dataCriacao, "
        "r.USUARIO_CRIACAO AS usuarioCriacao, r.ESTOQUE_ATUAL AS estoque, m.texto_busca AS textoBusca, "
        "m.id_pdm_proposto AS idPdm, m.substituto_indicado AS substituto, r.fonte_linha AS linha "
        "FROM raw_material r JOIN material m ON m.rowid = r.rowid "
    )
    escolhidos: dict[str, dict] = {}
    for (id_pdm,) in conn.execute("SELECT DISTINCT id_pdm_proposto FROM material WHERE id_pdm_proposto IS NOT NULL"):
        todos = _linhas(conn, sql + "WHERE m.id_pdm_proposto = ? ORDER BY r.fonte_linha", id_pdm)
        limite = _LIMITE_ALTO_RISCO if id_pdm in _ALTO_RISCO else _LIMITE_POR_CLASSE
        passo = max(1, -(-len(todos) // limite))
        for m in todos[::passo]:
            escolhidos[m["codigo"]] = m
    for m in _linhas(conn, sql + "WHERE r.fonte_linha > ?", total - 15):
        escolhidos[m["codigo"]] = m
    saida = []
    for m in escolhidos.values():
        m["registroReal"] = m.pop("linha") > total - 15
        saida.append(m)
    return sorted(saida, key=lambda m: m["codigo"])


def _pedidos(conn: sqlite3.Connection) -> list[dict]:
    return _linhas(
        conn,
        "SELECT ID_PEDIDO AS id, DATA_SOLICITACAO AS data, CENTRO AS centro, AREA_SOLICITANTE AS area, CANAL AS canal, "
        "URGENCIA AS urgencia, TEXTO_SOLICITACAO AS texto, TIPO_ANEXO AS tipoAnexo, CONTEUDO_ANEXO AS conteudoAnexo "
        "FROM raw_pedido ORDER BY fonte_linha",
    )


def main() -> None:
    """Export PDM, a per-class sample of the materials base and the requests to JSON."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--sqlite", required=True, type=Path)
    args = parser.parse_args()
    conn = sqlite3.connect(args.sqlite)
    execucao = _linhas(conn, "SELECT id_execucao, finalizado_em, arquivos_sha256 FROM etl_execucao")[0]
    fonte = {
        "origem": "etl/data/processed/materiais.sqlite (DogMode)",
        "etl": execucao["id_execucao"],
        "geradoDe": execucao["finalizado_em"],
        "arquivos": json.loads(execucao["arquivos_sha256"]),
    }
    pedidos = _pedidos(conn)
    centros = sorted({p["centro"] for p in pedidos if p["centro"]})
    areas = sorted({p["area"] for p in pedidos if p["area"]})
    arquivos = {
        "pdm.json": {"fonte": {**fonte, "tabelas": "pdm_*"}, **_pdm(conn)},
        "materiais.json": {"fonte": {**fonte, "tabelas": "raw_material + material"}, "materiais": _materiais(conn)},
        "pedidos.json": {"fonte": {**fonte, "tabelas": "raw_pedido"}, "pedidos": pedidos, "centros": centros, "areas": areas},
    }
    _SAIDA.mkdir(parents=True, exist_ok=True)
    for nome, dados in arquivos.items():
        (_SAIDA / nome).write_text(json.dumps(dados, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    # Plants and areas are tiny and used in both modes, so they ship as code instead of a mock file.
    lista = lambda xs: json.dumps(xs, ensure_ascii=False, indent=2)  # noqa: E731
    _ORGANIZACAO.write_text(
        "/**\n"
        " * Requesting plants and areas, as they appear in 02_pedidos_cadastro (CENTRO, AREA_SOLICITANTE).\n"
        " * Regenerated together with src/mocks/dados by scripts/gerar_dados_mock.py when the data changes.\n"
        " */\n\n"
        f"export const CENTROS: readonly string[] = {lista(centros)};\n\n"
        f"export const AREAS: readonly string[] = {lista(areas)};\n",
        encoding="utf-8",
        newline="\n",
    )


if __name__ == "__main__":
    main()
