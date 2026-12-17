# Auditoria estrutural — linha de base de 17/12/2026

## Escopo e limites
Inspeção do código e de informações de execução disponíveis, sem simular todas as operações físicas. Não representa homologação completa. Nenhuma exclusão de dados ou alteração no portal oficial é autorizada por este documento.

## Achados priorizados
| Prioridade | Achado | Ação proposta | Critério de aceite |
|---|---|---|---|
| Alta | Latência intermitente na API de produção (p95 observado perto de 5 s em amostra anterior) | Medir RPCs por operação, plano SQL e volume retornado | Redução mensurável sem perda de itens |
| Alta | Arquivo principal JS com cerca de 11 mil linhas | Inventariar dependências e modularizar em pequenas mudanças | Mesmo comportamento e testes aprovados |
| Alta | Novas designações e cancelamentos precisam de teste de ponta a ponta | Teste controlado com edição de pedido e cancelamento | Histórico imutável, cancelamento tratado |
| Alta | Janela temporal de produção pode carregar pedidos irrelevantes | Hoje como padrão, amanhã sob seleção; filtro no servidor | Sem carga automática de ontem, preservando designações em curso |
| Média | Identificadores de cache e versão do coletor não alinhados | Revisar versão de service worker e atualização segura | Nenhuma perda de pendência offline |
| Média | Migrações e reversões não estão consolidadas em trilha única | Inventário do banco versus GitHub | Reconstrução e reversão documentadas |
| Média | Arquivos e estilos redundantes possíveis | Análise de referências e testes antes de excluir | Nenhuma regressão em guias ou mobile |
| Média | Funções públicas e privilégios amplos precisam revisão | Auditoria de autorização por perfil e loja | Sem exposição indevida nem quebra de acesso legítimo |
| Média | Cobertura de testes concentrada em contratos | Adicionar testes integrados e de navegação | Fluxos críticos reproduzíveis |

## Política temporal implementada na versão 7.3.3
- **Padrão:** somente pedidos com previsão do dia corrente no fuso `America/Sao_Paulo`.
- **Sob demanda:** pedidos do dia seguinte mediante escolha explícita.
- **Fora do carregamento automático:** ontem e datas anteriores.
- **Exceções obrigatórias:** designações em andamento, fila offline, histórico consultado pelo usuário e consultas de outros módulos não devem ser perdidos.
- **Obrigatório:** aplicar predicado no banco/endpoint antes de transferir linhas, não apenas `filter()` no navegador.
- **Antes de alterar:** verificar se cada endpoint filtra por previsão de entrega/retirada ou data de criação; preservar índices e permissões.

## Pendências
A migração `v733_producao_janela_hoje_amanha_operacional_20261217` foi aplicada no banco oficial após teste transacional das três RPCs e confirmação de reversão. A consulta interna retornou 1.138 itens, sem itens antigos não designados; a consulta administrativa preservou 52 designações no histórico. Benchmarks após a mudança: aproximadamente 297 ms na consulta interna e 559 ms na consulta administrativa (amostras pontuais, não equivalem ao tempo de todos os dispositivos). O ambiente experimental permanece defasado em relação aos contratos oficiais. Não apagar dados históricos.
