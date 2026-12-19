#!/usr/bin/env python3
"""Confere a atualização do manual em pull requests, sem dependências externas."""
import os
import re
import subprocess
import sys

MANUAL = "docs/MANUAL-DO-USUARIO.md"
RUNTIME = (
    "global/", "producao/", "coletor/", "consulta-separacao/",
    "acompanh", "solicitacoes/", "entregas/", "horas/",
    "recuperar-senha.html", "index.html", "supabase/functions/",
)
EXTENSOES = (".js", ".mjs", ".html", ".css", ".ts", ".json")


def codigo_operacional(caminho):
    if not (caminho.endswith(EXTENSOES) or caminho == "index.html"):
        return False
    return any(caminho.startswith(p) for p in RUNTIME)


def justificativa_valida(corpo):
    # A exceção precisa explicar a ausência de mudança no modo de uso.
    marcador = re.search(
        r"Manual:\s*sem impacto operacional\s*[.\-–—:]\s*(.{25,})",
        corpo or "", re.IGNORECASE,
    )
    return bool(marcador)


def conferir(titulo, corpo, arquivos):
    titulo = (titulo or "").strip()
    arquivos = set(arquivos)
    manual = MANUAL in arquivos
    funcionalidade = bool(re.match(
        r"^(?:feat(?:\([^)]*\))?:|funcionalidade:|implementa(?:ção|r)?:)",
        titulo, re.IGNORECASE,
    ))
    if funcionalidade and not manual:
        return False, "Uma funcionalidade nova exige atualização do manual de uso."
    altera_runtime = any(codigo_operacional(a) for a in arquivos)
    if altera_runtime and not manual and not justificativa_valida(corpo):
        return False, (
            "Arquivo operacional alterado: atualize o manual ou justifique no corpo "
            "do PR com 'Manual: sem impacto operacional. Motivo detalhado...'."
        )
    if not altera_runtime and not funcionalidade:
        return True, "Mudança sem arquivos operacionais; manual não obrigatório."
    if manual:
        return True, "Manual atualizado juntamente com a alteração."
    return True, "Ausência de mudança para usuários justificada no PR."


def main():
    base, head = os.getenv("BASE_SHA"), os.getenv("HEAD_SHA")
    if not base or not head:
        print("BASE_SHA e HEAD_SHA são obrigatórios.", file=sys.stderr)
        return 2
    arquivos = subprocess.check_output(
        ["git", "diff", "--name-only", base, head], text=True,
    ).splitlines()
    valido, mensagem = conferir(
        os.getenv("PR_TITLE", ""), os.getenv("PR_BODY", ""), arquivos,
    )
    print(mensagem)
    return 0 if valido else 1


if __name__ == "__main__":
    raise SystemExit(main())
