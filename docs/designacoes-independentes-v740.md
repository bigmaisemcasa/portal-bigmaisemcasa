# Designações independentes — 7.4.0

## Princípio
A designação registra uma atividade operacional auxiliar. A base comercial segue sendo a autoridade do pedido. Reimportar dados não deve alterar a instrução original, nem reabrir uma atividade concluída. A identificação comercial permanece para auditoria, prevenção de duplicidade e alertas.

## Fase 1 — candidata (sem produção)
`supabase/producao/designacoes-independentes-fase1-v740.sql` captura, após a criação da linha, os dados de envio em tabela privada, com chave composta da linha operacional. A cópia é imutável; não substitui os registros de execução. A quantidade designada é independente da quantidade comercial. O trigger usa as mesmas transações das funções de criação e seus bloqueios existentes. A tabela não concede acesso direto a clientes ou service_role; os futuros endpoints deverão aplicar as autorizações já existentes. Nenhum dado pessoal do cliente é copiado.
Não há backfill automático nem mudança em leituras, APIs, importações ou aplicações da 7.3.0. O ambiente experimental existente tem schema anterior à produção e não é tratado como homologação integral. O teste desta fase roda em PostgreSQL 17 descartável, com dados sintéticos.

## Fase 2 — criação e compatibilidade (candidata)
O inventário somente leitura identificou três rotinas de criação (`producao_designar_rascunho_v1`, `producao_designar_rascunho_v2`, `producao_designar_pedidos_v1`) e dois caminhos de complemento (`bigmais_exp_producao_departamentos_v1`, `bigmais_exp_producao_mutacao_v2`). Todos inserem em `producao_designacao_itens`; o trigger de captura AFTER INSERT permanece na mesma transação, depois do trigger de grupos. Para departamento, usa o grupo fixado no cabeçalho; por pedido, usa o grupo individual. O complemento guarda saldo anterior, alvo de origem e referência à designação anterior sem reescrever a cópia antiga.
A fixture `tests/sql/designacoes-independentes-criacao-v740.test.sql` executa as três funções reais de criação e o trigger de grupos com dependências de autorização/lote simuladas. Exercita reenvio idempotente, multirrota, rollback de grupos incompatíveis e a inserção utilizada pelos RPCs de complemento. A execução completa dos RPCs de complemento, autenticação e RLS ainda requer homologação no schema completo. Não habilita leitura ou execução isolada.

## Fase 3A — leitura do tablet e alertas (candidata)
`supabase/producao/designacoes-independentes-acougue-fase3a-v740.sql` cria duas funções privadas, não conectadas aos RPCs públicos existentes: projeção das instruções de envio e composição do estado de execução. Preço não interfere; quantidade, corte, rota, previsão, observação e departamento geram avisos. Pedido cancelado, indisponível ou com identidade incompatível gera bloqueio do item; o registro concluído permanece intacto. Sugestões e autorização são lidas da operação, não do conteúdo comercial atualizado. Ausência de snapshot retorna NULL, sem reconstrução de legado.
A interface candidata reconhece explicitamente a versão do snapshot, apresenta avisos e remove alternativas bloqueadas da fila, sem bloquear outros pedidos. Enquanto os RPCs não enviarem esses campos, a interface segue o contrato legado.
Os testes SQL da fase 3A rodam na fixture das fases anteriores; os testes JS cobrem avisos, fila e alternativa. Ainda falta integrar os caminhos de autorização, listar, abrir, buscar, baixar, resolver e finalizar ao núcleo, conferir correspondência/duplicidade de alternativas no pedido atual e adaptar o encerramento. Não usar a nova leitura em operação antes das gravações correspondentes serem homologadas. O servidor atual e o banco oficial não foram modificados.

## Próximas fases (ainda não implementadas)
1. Inventariar todos os caminhos de criação, correção, complemento, retirada, cancelamento, sugestões, encerramento, importação, consulta e histórico. Verificar volumes, bloqueios, privilégios, gatilhos e a compatibilidade do trigger em homologação com schema completo.
2. Definir leitura e execução por snapshot somente para designações com procedência de envio validada. Identidade, sessão, autorização, canal e escopo de loja continuam sendo conferidos no servidor. Preservar as chaves, revisões de execução, idempotência e filas locais do coletor.
3. Separar alertas comerciais: preço não bloqueia; alteração de quantidade, corte, rota e inclusão vira aviso/conferência; cancelamento interrompe somente preparos pendentes do pedido; baixas já registradas são preservadas. Sugestões autorizadas seguem execução independente com validação e prevenção de dupla designação. Não permitir que um alerta paralise outras designações.
4. Implementar leitura do tablet, depois coletor online/offline e reconciliação. Adaptar mapas, gestão, relatórios, histórico e captura de encerramento. Não remover as regras anteriores antes de validar equivalência e a política de novos vínculos.
5. Legado: manter designações em andamento no fluxo 7.3.0. Não transformar o pedido atual em evidência histórica. Avaliar snapshots de encerramento e outras evidências confiáveis; indicar procedência e lacunas. Migrar registros ativos somente após conferência explícita e sem sobrescrever baixas, sugestões ou dados locais.
6. Homologar fluxos simultâneos de reimportação, substituição, cancelamento, alteração de rota/quantidade, abertura de nova designação com pendência de cliente, sugestões avulsas, complemento, concorrência, offline e reinicialização, bem como escopo de lojas e relatórios.

## Publicação segura
- Nenhuma alteração no banco oficial ou main durante a preparação.
- Criar ambiente de homologação atualizado e testar com dados sintéticos; não copiar dados sensíveis para um novo serviço.
- Antes da ativação, confirmar janela operacional, inventário de pendências offline, estado das designações abertas, plano de recuperação e validação de versão dos equipamentos.
- Publicar schema compatível antes de habilitar novos fluxos; utilizar ativação controlada por servidor e manter o fluxo legado para designações existentes.
- Em caso de falha, desabilitar criação/execução no novo fluxo conforme estratégia homologada; preservar snapshots e baixas, não apagar tabelas com dados reais, não reverter registros de execução. A reversão precisa considerar designações já iniciadas no novo fluxo.
- Só promover a candidata a main quando o conjunto estiver homologado e a publicação autorizada.
