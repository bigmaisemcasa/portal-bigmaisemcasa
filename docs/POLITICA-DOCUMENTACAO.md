# Política de atualização da documentação

## Obrigatória para novas funcionalidades
Os pull requests de funcionalidades novas devem usar título com prefixo **feat:**. A verificação de GitHub Actions em `.github/workflows/validar-documentacao-funcional.yml` exige que o manual tenha sido alterado nesses PRs. **Qualquer alteração de uso visível ao colaborador — mesmo quando for um `fix:`, `perf:` ou hotfix — também obriga revisão do manual.** Nesses casos, o checklist é obrigatório porque o prefixo, sozinho, não permite que o CI reconheça todo impacto funcional.
1. Atualizar `docs/MANUAL-DO-USUARIO.md`: onde encontrar, quem pode acessar, procedimento, mensagens e cuidados.
2. Atualizar `docs/ARQUITETURA-E-MAPA.md` se houver mudança em arquivos, endpoints, permissões ou integrações.
3. Registrar alteração no histórico da versão e atualizar testes de regressão.
4. Descrever no pull request como o manual foi revisado; se não houver impacto operacional, justificar explicitamente.
5. Validar publicação e acesso no perfil correspondente antes de declarar a funcionalidade disponível.
6. Atualizar o [Catálogo de módulos e fluxos](CATALOGO-DE-MODULOS-E-FLUXOS.md) se uma guia, arquivo, API, service worker, regra de data ou teste ganhar nova responsabilidade.
7. O manual deve ser **operacional, sem explicações de código**, e incluir o caminho para abrir a guia, botões usados, passo a passo, resultado, mensagens e cuidados. Detalhes técnicos ficam no catálogo e no mapa de arquitetura.

## Princípios
- Não documentar funcionalidade planejada como se já estivesse publicada.
- Não divulgar credenciais, dados pessoais ou segredos nos exemplos.
- Preservar histórico, designações seladas e registros offline.
- Alterações em banco e remoção de código exigem análise de dependências e plano de reversão.
- Preferir instruções com nome exato do botão, resultado esperado e tratamento de erros.

## Checklist de revisão
- [ ] Verifiquei o impacto para cada tipo de usuário, não apenas o título do PR
- [ ] Manual revisado e escrito para a equipe, ou ausência de alteração explicada
- [ ] Mapa técnico revisado ou sem impacto justificado
- [ ] Testes automatizados relevantes aprovados
- [ ] Permissões por perfil/loja verificadas
- [ ] Fluxos existentes e dispositivos móveis verificados
- [ ] Notas de versão preparadas
