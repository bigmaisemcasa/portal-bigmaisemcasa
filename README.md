# Portal Bigmais em Casa

Portal operacional da Bigmais em Casa. Aplicação web estática (GitHub Pages) integrada ao Supabase para dados, autenticação, permissões e rotinas de Produção. A versão oficial é identificada por `versao.json` e `global/js/config.js`.

> Este repositório contém o código da operação real. Mudanças de consulta, cache, permissões e designações devem ser validadas sem apagar histórico ou pendências locais.

## Por onde começar

| Objetivo | Leia / abra |
|---|---|
| Aprender a usar o portal | [Manual de utilização](docs/MANUAL-DO-USUARIO.md) · [PDF](docs/MANUAL-DO-USUARIO.pdf) |
| Entender os cálculos do Dashboard | [Manual técnico](docs/MANUAL-DASHBOARD.md) · [PDF](docs/MANUAL-DASHBOARD.pdf) · [HTML](docs/MANUAL-DASHBOARD.html) |
| Entender como o sistema funciona | [Arquitetura e mapa dos arquivos](docs/ARQUITETURA-E-MAPA.md) |
| Localizar a implementação de cada guia | [Catálogo de módulos e fluxos](docs/CATALOGO-DE-MODULOS-E-FLUXOS.md) |
| Descobrir a ordem dos scripts e entradas do portal | [Mapa de carregamento](docs/MAPA-DE-CARREGAMENTO.md) |
| Ver o que deve ser melhorado | [Auditoria e plano](docs/AUDITORIA-E-PLANO.md) |
| Medir a carga da Produção | [Diagnóstico de janela operacional](docs/PRODUCAO-OTIMIZACAO-JANELA.md) |
| Saber o que mudou por versão | [Histórico das mudanças](docs/CHANGELOG.md) |
| Adicionar nova funcionalidade | [Política de documentação](docs/POLITICA-DOCUMENTACAO.md) |
| Entender cada solicitação de mudança | Pull requests e verificações em `.github/workflows/` |

## Estrutura do código

- **`index.html`**: entrada principal, regiões e diálogos do portal.
- **`global/js/portal-supabase.js`**: coordenação da sessão e das áreas. Arquivo extenso que precisa de modularização controlada.
- **`global/js/administracao/`**: usuários, colaboradores, agenda, férias, registros e permissões.
- **`global/js/entregas/relatorios.js`**: cálculos puros de relatórios e Excel RH; funções `devRelatorios` e `devRH`, carregadas antes do orquestrador.
- **`producao/`**: separação, mapas, designações, filtros, açougue e interfaces.
- **`coletor/`**: aplicação instalada, autenticação e fila offline; não limpar armazenamento sem sincronizar.
- **`solicitacoes/`** e **`entregas/`**: fluxos específicos de atendimento e entregadores.
- **`supabase/functions/`**: API de Produção e importação.
- **`supabase/producao/`**: scripts SQL e reversões; verificar estado real do banco antes de aplicar.
- **`tests/`**: testes automatizados de regras e regressões.
- **`.github/workflows/`**: validações e sincronização entre a origem e o repositório publicado.

## Como rastrear uma funcionalidade

1. Localize o título do botão ou elemento no HTML da área.
2. Procure o manipulador JavaScript correspondente e identifique permissões e estado da sessão.
3. Identifique a operação enviada à Edge Function ou RPC do Supabase.
4. Localize no SQL a função, os filtros por loja, a autorização e as tabelas alteradas ou consultadas.
5. Consulte os testes e migrações da versão. Não assuma que apenas existir um arquivo SQL significa que a migração está ativa.
6. Registre qualquer mudança na documentação e rode os testes relevantes antes de publicar.

## Regras operacionais que não podem ser perdidas

- A designação registra o que foi enviado para separação; atualizações comerciais posteriores não podem reescrever sua composição.
- Um pedido cancelado deve ser tratado pelo fluxo autorizado, preservando os registros históricos.
- O sistema real de processamento do pedido continua sendo a referência comercial; o portal facilita conferências e atividades.
- Perfis só podem atuar nas lojas e funcionalidades explicitamente habilitadas.
- Registros offline pendentes devem ser sincronizados antes de limpeza do navegador, atualização problemática ou troca de equipamento.
- Produção consulta comercialmente **hoje e amanhã** por padrão no backend; designações ativas históricas permanecem acessíveis. Solicitações e consultas históricas têm escopo próprio.

## Verificação local do código

Com Node.js, os testes de JavaScript podem ser executados na raiz:
```bash
node --test tests/*.test.mjs
```
Os testes de banco e de dispositivos são uma etapa distinta. Não executar scripts SQL de migração na produção sem verificar dependências, estado do banco, procedimento de reversão e janela operacional.

## Publicação

A origem do código é o repositório institucional `bigmaisemcasa/portal-bigmaisemcasa-fonte`, sincronizado para `bigmaisemcasa/portal-bigmaisemcasa`. O GitHub Pages hospeda a interface publicada. Não editar o repositório de destino isoladamente nem utilizar a sincronização como substituto de homologação.

### Plano de otimização da Produção

A investigação de carregamentos desnecessários está em [Produção — diagnóstico de janela](docs/PRODUCAO-OTIMIZACAO-JANELA.md). O script `supabase/producao/diagnostico-janelas-dia-v1.sql` é somente leitura; não altera dados. Consulte também os testes da política de atualização do manual: `python3 tests/validar_documentacao_pr_test.py`.


## Auditoria de paridade da versão 7.3.7

A revisão de funcionalidades trazidas do desenvolvimento, permissões de Produtos, impressão de cestas e contratos ainda exclusivos do ambiente experimental está documentada em [Auditoria de paridade e pendências (21/12/2026)](docs/AUDITORIA-PARIDADE-PORTAIS-20261221.md). Não reutilize endpoints, chaves nem funções Edge experimentais no portal oficial.


### Produtos 7.3.8

O grupo Produtos segue a Administração de acessos e permite consultar, cadastrar/importar/completar pendentes, editar, excluir, criar departamentos, gerenciar cestas e imprimir. A aba Pendentes confronta SKUs de pedidos recentes com o catálogo, sem alterar itens operacionais. Migração: `supabase/producao/produtos-pendentes-permissoes-v738.sql`. Manual: seção 20.
