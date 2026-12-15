# Integração oficial do açougue — versão 7.3.0

## Estado da integração (15/12/2026)
- Versão oficial: v7.3.0. Base anterior: v7.2.18 (637fab0400cbb28a97b51cb09610e482bca3a6f4).
- Integração de gestão e tablet publicada; ativação mantida na tabela privada `bigmais_exp.producao_acougue_config_v1`.
- Permissões de produção compartilhadas com o açougue: consulta e gestão de designações. A habilitação individual de separador atende ao coletor e ao tablet; não concede gestão.
- Acesso ao painel: Produção > Açougue > Abrir painel ou QR Code.
- A versão experimental não fornece dados operacionais ao ambiente oficial.

## Regras operacionais
- O painel aceita designações de açougue e perecíveis de balcão, inclusive por pedido com múltiplas rotas, desde que todos os itens pertençam ao preparo. Designações mistas com outros setores permanecem no coletor convencional.
- A primeira abertura define o canal; designações já assumidas pelo açougue não retornam ao coletor. Respeitar as lojas autorizadas e o separador designado.
- Tablet: somente previsão de hoje em America/Sao_Paulo; histórico independente. Gestão: hoje por padrão e consulta por outros períodos ou pedido.
- Faltas podem ser registradas com ou sem sugestão. Alternativas vinculadas exigem falta registrada e designação aberta. O atendimento confirma a autorização, peso e corte antes de liberar o preparo. Sugestões avulsas são independentes.
- O encerramento automático depende de todos os itens e alternativas resolvidos; não finaliza o pedido comercial.
- O coletor convencional preserva fila offline e registros locais. O tablet exige comunicação com o servidor.
- Registros encerrados usam os dados da cópia histórica quando disponíveis; alterações posteriores no pedido não devem reabrir o preparo concluído.

## Componentes e revisões
- `supabase/producao/acougue-v730.sql`: migração inicial.
- `supabase/producao/acougue-designacoes-multirrotas-v1.sql`: classificação de designações por pedido com múltiplas rotas.
- `supabase/producao/acougue-historico-encerramento-v1.sql`: leitura histórica de snapshots no tablet e na gestão.
- `coletor/app.mjs`, `coletor/offline.mjs`, `coletor/sw.js`: sessão, armazenamento local e atualização controlada do aplicativo.
- `producao/acougue-ui.mjs` e `producao/acougue-gestao.mjs`: interfaces operacionais e de gestão.
- A revisão de estabilidade reaproveita a consulta inicial do tablet, preserva a espera pela trava da janela anterior, atualiza filas na reconexão e bloqueia ações quando a consulta falha.
- O botão Enviar sugestão do item utiliza a operação vinculada, sem convertê-la em avulsa.

## Evidências e limitações
- Testes de integração e regressão: `tests/acougue-integracao-v730.test.mjs` e `tests/producao-designacao-pedidos.test.mjs`.
- Validação de autorização em produção: administrador e contas operacionais, separadores ativos, identidades inativas, escopo de lojas e rejeição de acesso direto não autorizado.
- Migração do histórico aplicada com verificação das consultas contra os snapshots existentes: 2 designações de açougue encerradas e 16 itens com registros de encerramento no momento da conferência.
- Não foram criados pedidos fictícios nem alterados registros operacionais durante a revisão.
- Pendente: homologação prática em equipamentos reais, inclusive F5, interrupção de rede, autorizações/recusas e encerramento. Perfil exclusivamente de consulta não foi homologado com uma conta real.
- Preservar a numeração v7.3.0 e as revisões internas do cache para esta rodada.
