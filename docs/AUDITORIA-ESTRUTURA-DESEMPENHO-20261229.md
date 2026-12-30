# Auditoria estrutural e linha de base de desempenho — 29/12/2026

## Escopo e governança

Referência: portal ativo 7.4.0 e estado atual do repositório de desenvolvimento. As alterações de código e documentação desta revisão foram restritas ao desenvolvimento. A leitura das estatísticas PostgreSQL dos dois ambientes não executou migrações, redefinições de contadores ou alterações de dados. Não houve promoção para produção.

## Estrutura e ações realizadas

- A entrada principal carrega diretamente 41 scripts e 19 folhas de estilo. O mapa atualizado, na ordem efetiva, está em [MAPA-DE-CARREGAMENTO.md](MAPA-DE-CARREGAMENTO.md).
- `global/js/portal-supabase.js` concentra cerca de 10,7 mil linhas e 393 declarações textuais de função. A decomposição deve respeitar o estado compartilhado e a ordem de carregamento.
- `global/js/dashboard/painel.js` recebeu reorganização de mensagens, remoção de um alias trivial e de condições inoperantes na iteração diária. Foram comparados 35 resultados da lógica anterior e posterior, sem divergências.
- O identificador de cache do Dashboard foi alterado no HTML do DEV. Não foi alterada a estratégia de cache nem foram apagadas filas offline.
- `scripts/auditar-estrutura.mjs` realiza inventário estático de HTML, JS/MJS e CSS. `tests/auditoria-estrutura-estatica.test.mjs` verifica referências locais, duplicações de IDs/recursos e comportamento do analisador. O script pode ser executado com `node scripts/auditar-estrutura.mjs --syntax`.
- Não houve remoção de módulos, endpoints, páginas independentes ou folhas CSS por mera suspeita de desuso. O inventário não é uma prova de código morto: dependências dinâmicas, regras de permissão, PWA e impressão precisam de validação própria.

## Linha de base SQL (somente leitura)

Coleta em 29/12/2026, aproximadamente 19:38 BRT. No ativo, estatísticas acumuladas desde 06/12/2026, 13:45 BRT; no experimental, desde 04/12/2026, 15:45 BRT. Agrupamento aproximado por primeiro nome de rotina bigmais_exp_ identificado no texto normalizado do pg_stat_statements. Pode incluir diferentes operações na mesma função, consultas históricas e erros. Não representa latência HTTP, percentis ou custo faturado.

| Rotina no ativo | Chamadas | Média (ms) | Execução total (ms) |
|---|---:|---:|---:|
| bigmais_exp_acougue_v1 | 40571 | 391,31 | 15875987,7 |
| bigmais_exp_producao_consulta_v2 | 469 | 1931,19 | 905726,0 |
| bigmais_exp_atualizar_base_pedidos_v1 | 54 | 10784,65 | 582371,1 |
| bigmais_exp_producao_consulta_operacional_v3 | 274 | 1199,12 | 328558,0 |
| bigmais_exp_historico_dev6 | 2279 | 120,49 | 274603,9 |
| bigmais_exp_agenda_externa_remetentes_sync_v1 | 23704 | 9,83 | 233078,0 |
| bigmais_exp_producao_departamentos_v1 | 158 | 1167,18 | 184414,2 |
| bigmais_exp_agenda_externa_snapshot_v1 | 23699 | 2,98 | 70626,3 |
| bigmais_exp_produtos_pendentes_v1 | 29 | 1145,76 | 33227,0 |

Consulta reproduzível, sem exposição de texto bruto ou dados operacionais:

```sql
WITH r AS (
    SELECT
        (regexp_match(query, '(?i)(bigmais_exp_[a-z0-9_]+)'))[1] AS rpc,
        calls,
        total_exec_time
    FROM extensions.pg_stat_statements
    WHERE calls > 0
      AND query ~* 'bigmais_exp_'
)
SELECT
    rpc,
    SUM(calls)::bigint AS chamadas,
    ROUND(SUM(total_exec_time)::numeric, 1) AS total_ms,
    ROUND((SUM(total_exec_time) / NULLIF(SUM(calls), 0))::numeric, 2) AS media_ms
FROM r
WHERE rpc IS NOT NULL
GROUP BY rpc
ORDER BY SUM(total_exec_time) DESC
LIMIT 15;
```

Verificar também `extensions.pg_stat_statements_info.stats_reset`. Comparar deltas entre coletas, sem resetar contadores. Os números absolutos de produção e DEV não são diretamente comparáveis, pois carga e períodos diferem.

## Prioridades para a próxima intervenção

| Prioridade | Investigação | Condição de aceitação |
|---|---|---|
| P1 | Açougue: identificar chamadas por operação, frequência, visibilidade e concorrência | Reduzir consultas repetidas mantendo atualização de fila, sugestões e confirmação de preparo |
| P1 | Agenda: identificar agendador/origem da sincronização e snapshot | Eliminar disparos sem necessidade sem perder atualização externa |
| P1 | Produção V2/V3 e departamentos: medir planos e escopos | Preservar loja, dia operacional, designações, separações e status; reduzir tempo/payload |
| P2 | Importação de pedidos: medir etapas e reprocessamento | Manter integridade, idempotência, atomicidade e auditoria |
| P2 | Produtos pendentes e catálogo: medir consulta e cache de metadados | Manter permissões e invalidar após alterações confirmadas |
| P2 | Inicialização: medir waterfall real de scripts/CSS e avaliar carregamento por guia | Não quebrar restauração de sessão, permissões, modais, impressão ou PWA |
| P3 | Orquestrador: extrair responsabilidades incrementais com testes de equivalência | Não mudar contratos de integração nem ordem de eventos |

## Validação e limites

O workflow de desenvolvimento foi concluído com sucesso após a revisão estrutural e atualização do mapa (commit 40e6312; execução 52628926931). A comparação local das rotinas de mensagens do Dashboard foi bem-sucedida. A revisão não equivale a homologação manual de todos os perfis, impressoras, leitores de código de barras e fluxos offline. A auditoria de segurança e os planos SQL por operação, além da instrumentação de tempos HTTP e do navegador, continuam como investigações específicas. Nenhuma mudança de regra de negócio ou de operação que exija atualização de manual de usuário foi aplicada; a documentação técnica foi atualizada.
