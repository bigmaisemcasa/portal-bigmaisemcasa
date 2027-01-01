# Otimização SQL em produção — 01/01/2027

## Linha de base
Estatísticas desde 06/12/2026: 934.118 execuções, 25.275,3 s acumulados; RPC açougue 46.193 chamadas, 20.255,9 s (80,14% do tempo registrado). Não equivale a faturamento, egress ou CPU. Não zerar contadores.

## Alteração
- Projeção de snapshots usa a chave primária bigint existente, em vez de converter a coluna indexada em texto. Conversão protegida preserva apenas representações canônicas de bigint, sem erro para entradas inválidas.
- Consulta de fila do açougue/coletor calcula elegibilidade de preparo uma vez por designação, com CTE materializada, mantendo ordenação, canais, sugestões e filtros. Bloqueio compartilhado, telemetria, autenticação, mutações e prazo de expiração permanecem inalterados.
- Nenhuma mudança na interface, manual operacional, filas offline, importador, agendas ou intervalos automáticos. Agenda externa mantida conforme decisão registrada de 30/12.

## Homologação
Amostra de 300 itens por canal: COLETOR: 300 resultados idênticos; ACOUGUE: 300 resultados idênticos. Comparação da projeção dentro da migração, com e sem exclusão de cancelados, inclui IDs inválidos e fora da faixa. Plano isolado de junção (50 itens): anterior 2,243 ms, novo protegido 1,312 ms; leitura de 2.903 entradas substituída por 50 buscas pontuais. Medição isolada, não previsão da RPC integral.
Arquivos: [aplicação](../supabase/producao/otimizar-fila-acougue-snapshots-20270101.sql) e [reversão](../supabase/producao/reverter-fila-acougue-snapshots-20270101.sql). Scripts exigem definição esperada para evitar sobrescrita de hotfix posterior.

## Validação final
Conferir funções e privilégios, consultas de fila de tablet/coletor e fluxo de sugestões, baixa, encerramento e sincronização offline. Comparar deltas por hora de uso equivalente após retomada (dias sem operação não são comparáveis). Não promover para DEV automaticamente sem verificar o estado do banco experimental e a paridade.
