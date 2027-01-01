# Otimização complementar — 01/01/2027

## Alterações
- Produtos pendentes: normalizar uma vez por SKU distinto, identificar ausentes antes das funções de janela. Preservados recorte de 90 dias anteriores/30 posteriores, normalização, ocorrências por chave, linha mais recente, permissões, pesquisa e paginação.
- Tablet: fila ativa ou com pendências/falha mantém 30 s; fila vazia confirmada passa a 60 s. A leitura manual, pós-mutação e retorno à tela/rede continuam imediatos quando disponíveis. O ciclo automático não repete leitura recente. Totais históricos informativos: 180 s ou após gravação/Atualizar. Não altera coletor comum, filas offline nem gestão do açougue. Atualizar ambos os aplicativos pela atualização normal do service worker, sem limpar armazenamento.
- Importador por SKU já está aplicado (hash 7ed84657431a29e902ad7bc51f134dfa); não reinstalar. Agenda externa e bloqueios de concorrência mantidos.

## Evidências
Consulta de produtos pendentes: 30 registros equivalentes; funções de janela de 41.552 para 46 linhas, tempo SQL isolado 991,298 para 363,313 ms (63,3% menor), ordenação externa eliminada; materialização ainda usa blocos temporários (452 leituras/escritas). A primeira alternativa anti-join por item foi descartada por latência maior. A migração compara quatro combinações de pesquisa/paginação antes de alterar a função.
Tablet, em 1h contínua sem registros e sem eventos externos: estimativa de 240 chamadas de fila/avulsas + 60 de histórico antes; 120 + 20 depois (53,3% menor). Em atividade, a fila continua a cada 30 s; totais históricos continuam imediatos após mutações. Não equivale a egress/faturamento. Medir após retorno da operação.
Manuais Markdown/PDF e ajuda contextual atualizados. Validação da geração do PDF pelo gerador oficial; revisão visual e teste físico permanecem pendentes.

## Reversão
SQL: supabase/producao/reverter-produtos-pendentes-20270101.sql. Frontend: reverter este commit, mantendo a publicação anterior e a fila offline. Validar regressões do GitHub Actions e ativação do novo service worker.
