"""Teste do contrato de revisão obrigatória do manual."""
import importlib.util
from pathlib import Path
import unittest

PATH = Path(__file__).resolve().parents[1] / "scripts" / "validar_documentacao_pr.py"
SPEC = importlib.util.spec_from_file_location("validar_documentacao_pr", PATH)
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)


class ManualObrigatorioTest(unittest.TestCase):
    def verifica(self, titulo, arquivos, corpo=""):
        return mod.conferir(titulo, corpo, arquivos)[0]

    def test_feature_exige_manual_mesmo_com_justificativa(self):
        self.assertFalse(self.verifica(
            "feat: nova guia de produção", ["producao/departamentos-ui.mjs"],
            "Manual: sem impacto operacional. Um texto suficientemente longo de justificativa."
        ))
        self.assertTrue(self.verifica(
            "feat: nova guia de produção",
            ["producao/departamentos-ui.mjs", mod.MANUAL]
        ))

    def test_fix_visual_exige_manual_ou_justificativa(self):
        self.assertFalse(self.verifica(
            "fix: tela do coletor", ["coletor/app.mjs"]
        ))
        self.assertTrue(self.verifica(
            "fix: tela do coletor", ["coletor/app.mjs", mod.MANUAL]
        ))
        self.assertTrue(self.verifica(
            "fix: reorganização interna", ["coletor/app.mjs"],
            "Manual: sem impacto operacional. Apenas organização de nomes, sem alterar botões."
        ))

    def test_documentacao_sql_e_ci_nao_exigem_manual(self):
        self.assertTrue(self.verifica(
            "docs: auditoria", ["docs/AUDITORIA-E-PLANO.md"]
        ))
        self.assertTrue(self.verifica(
            "perf: SQL read-only", ["supabase/producao/diagnostico-janelas-dia-v1.sql"]
        ))
        self.assertTrue(self.verifica(
            "ci: reforço", [".github/workflows/validar-documentacao-funcional.yml"]
        ))

    def test_excecao_vazia_ou_curta_nao_passam(self):
        self.assertFalse(self.verifica(
            "refactor: frontend", ["index.html"], "Manual: sem impacto operacional. Sim."
        ))
        self.assertFalse(self.verifica(
            "fix: app", ["consulta-separacao/index.html"],
            "Manual: sem impacto operacional."
        ))


if __name__ == "__main__":
    unittest.main()
