# Homologação oficial 7.4.0
Base de produção: 77d22eb0169063c1dbd6780d416ff19c4a6d70c5. Candidata DEV: 8b140bc0114059b56a6da17361b330a50c50f67e. Backup e janela liberados pelo responsável na conversa. Este branch não publica. Validação automatizada sobre a base oficial obrigatória antes de mover main. Migrações em supabase/producao; conceder permissões Dashboard explicitamente após cliente compatível e validação das RPCs. Preservar Edge oficial, JWT, fila IndexedDB, domínio, snapshots, cancelamento posterior e todos os arquivos exclusivos do ativo. Manual de 34 páginas preparado em edição oficial; revisão visual de PDF e aparelhos físicos ainda necessária.

Edge oficial v22 tem hotfix implantado de diagnóstico de RPC do açougue (403/409/503). Handler implantado preservado integralmente e registrado no Git; atualizar apenas parser da coluna SEPARADORES. Sem trocar JWT ou identidade.


### Correção de 29/12/2026 — Admin e data prevista
Visão geral usa a data prevista de entrega ou retirada, inclusive o gráfico e a situação operacional. Faturamento continua exigindo NF válida e status elegível. Pedido faturado em 28/12 para entrega em 29/12 entra em 29/12. Demais abas conservam suas bases atuais. Admin (conta administrativa) recebe automaticamente todas as nove permissões do Dashboard; os demais perfis continuam com concessões individuais, respeitando lojas e sessão.


### Dashboard — abertura e fechamento
Visão geral: pedidos habilitados ainda não faturados e seu valor atual aparecem junto aos faturados, sem somar ao faturamento. Turnos: uma tabela por data prevista; habilitados = faturados + a faturar. Comparação dos motoristas abrange todos os canais; diferença não comprova erro. Conciliação confere valor final das linhas + taxa − desconto total de produtos − cashback, não confirma pagamento ou entrega. Resumo diário: Abertura (previsão dos habilitados) ou Fechamento (resultado dos faturados), ambos por data prevista e com última importação concluída vinculada aos pedidos das lojas selecionadas, em horário de Brasília. Fechamento: valores inicial e final do mesmo conjunto, redução ou acréscimo, pedidos pendentes, itens e volumes (unidades + KG), rupturas integrais por falta, excluindo integralmente pedidos com cesta. Taxa de ruptura = linhas integralmente removidas por falta / linhas originalmente solicitadas com quantidade positiva em pedidos sem cesta. Rupturas e carga efetiva do fechamento dependem de permissão Produtos; valores ausentes são sinalizados. Fechamento parcial é identificado.


### Período padrão do Dashboard
Ao abrir o Dashboard ou clicar em Limpar, o período padrão vai do primeiro dia do mês atual até hoje, no horário de Brasília, independentemente da última data disponível na base. Pedidos futuros continuam consultáveis por seleção manual; a cobertura da base continua mostrando a última data importada.
