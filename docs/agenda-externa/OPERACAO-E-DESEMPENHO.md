# Agenda externa — acionadores, homologação e desempenho (30/12/2026)

## Diagnóstico
As duas RPCs de integração são chamadas por um Google Apps Script externo ao GitHub Pages. A execução a cada minuto não é causada pela interface do portal. O arquivo de referência de produção já inclui `ativarSincronizacaoOtimizada()`, mas a publicação do arquivo no GitHub não altera os acionadores instalados no Google.

| Coleta (BRT) | Remetentes | Snapshot |
|---|---:|---:|
| 29/12/2026 19:38 (auditoria anterior) | 23.704 | 23.699 |
| 30/12/2026 04:37 | 24.243 | 24.238 |
| Diferença | 539 | 539 |

A diferença é compatível com aproximadamente um ciclo por minuto. A origem precisa ser confirmada na tela Acionadores da conta proprietária: não há acesso direto aos acionadores instalados pelo conector usado na auditoria. As duas Edge Functions existentes (oficial e experimental) estão ativas; nenhuma foi alterada. Nenhum segredo foi lido.

## Homologação isolada
1. Criar projeto Apps Script separado do projeto oficial, na conta autorizada, e copiar [integracao-desenvolvimento.gs no DEV](https://github.com/paixa-o/portal-bigmaisemcasa-desenvolvimento/blob/develop-v5.0.8/docs/agenda-externa/integracao-desenvolvimento.gs). Habilitar o serviço avançado Google Calendar no projeto.
2. Configurar a propriedade de script `AGENDA_SYNC_SECRET_DEV` com a credencial da ponte experimental, sem compartilhar ou reutilizar o segredo oficial. O código aponta exclusivamente para o Supabase experimental.
3. Executar manualmente `testarIntegracaoPortalDev`, com remetentes e dados de teste autorizados. Conferir importação, exclusão/cancelamento de evento, filtragem de evento privado e revogação de autorização. A integração consulta a agenda institucional e envia apenas os campos e eventos previstos no contrato, por isso o teste real precisa da conta autorizada e da configuração de teste aprovada.
4. Somente se for necessário homologar a automação, executar `ativarSincronizacaoOtimizadaDev`. Conferir um acionador de alteração de calendário e um de tempo a cada 15 minutos, ambos para `testarIntegracaoPortalDev`. A instalação usa bloqueio de script e remove os acionadores antigos dessa função apenas após criar os novos.
5. Após a homologação, executar `desativarSincronizacaoDev` para evitar manter um segundo sincronizador sem necessidade. Não exclui eventos nem modifica o projeto oficial.

## Ativação oficial (somente após autorização de publicação)
No projeto Apps Script oficial já existente, conferir se o conteúdo corresponde ao arquivo [integracao-producao.gs](integracao-producao.gs), mantendo sua propriedade de segredo e a conta original. Não copiar o arquivo DEV. Executar uma única vez `ativarSincronizacaoOtimizada`, autorizar os acessos solicitados e conferir na página Acionadores:

- Um acionador de alteração de calendário para `testarIntegracaoPortal`.
- Um acionador baseado em tempo, a cada 15 minutos, para a mesma função.
- Nenhum acionador antigo de um minuto para essa rotina.

Acionadores instalados por outra conta ou em outro projeto não são necessariamente visíveis nessa lista. Se a frequência continuar elevada, conferir outras contas/projetos e não criar acionadores adicionais. A rotina de evento consulta o lote completo, e o intervalo periódico funciona como recuperação de alterações não notificadas. Manter autorização de remetentes a cada ciclo, filtros de privacidade, paginação completa e bloqueio de concorrência. Não enviar lotes parciais.

## Ganho teórico e validação
Sem alterações no calendário, são 1.440 ciclos/dia no intervalo de um minuto contra 96 ciclos/dia no de 15 minutos; para dois RPCs por ciclo, 2.880 contra 192 chamadas/dia, redução teórica de 93,3% (2.688 chamadas). Eventos, execuções manuais e falhas podem mudar o total observado. A agenda não depende de atualizar a tela para sincronizar. A alteração é operacional, não muda o uso da interface do portal.

Após ativação oficial autorizada, comparar os deltas de `pg_stat_statements` em janelas equivalentes, sem zerar as estatísticas. Conferir criação, edição e cancelamento de evento, destinatários autorizados e registro de execução. Se houver problema, o proprietário pode reconfigurar o intervalo anterior de um minuto em Acionadores, mantendo a função original e removendo os acionadores otimizados para evitar duplicação.

## Testes
`node --test tests/agenda-externa-desempenho-dev.test.mjs`: simula Calendar, ScriptApp, LockService, PropertiesService e UrlFetchApp; verifica isolamento experimental, filtros de privacidade, instalação repetida, reversão de criação parcial, credencial ausente e erro de paginação. Não equivale à execução real do Google Apps Script. Nenhuma automação foi instalada nesta etapa.

## Decisão operacional — 30/12/2026
Manter a configuração atual da Agenda externa por orientação expressa do responsável. Nenhum acionador, intervalo ou função em execução foi alterado. A ativação otimizada deixa de ser uma pendência desta auditoria.
