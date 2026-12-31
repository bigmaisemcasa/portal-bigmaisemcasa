# Otimização segura da consulta operacional — Produção

**Levantamento:** 19/12/2026 (fuso `America/Sao_Paulo`). **Situação:** diagnóstico read-only realizado; **nenhuma alteração nas RPCs ou nos pedidos nesta etapa**.  
**Objetivo:** consultar apenas pedidos de **Hoje** na Separação por padrão e carregar **Amanhã** somente após escolha explícita, sem prejudicar designações, histórico, açougue e coletor.

## 1. Resultado real da medição inicial

O script `supabase/producao/diagnostico-janelas-dia-v1.sql` foi executado sobre o Supabase oficial sem alterar registros.

| Medida pontual de 19/12/2026 | Total |
|---|---:|
| Pedidos comerciais previstos para Hoje | 0 |
| Pedidos comerciais previstos para Amanhã | 0 |
| Itens comerciais previstos para Hoje | 0 |
| Itens comerciais previstos para Amanhã | 0 |
| Itens vinculados a designações ativas, fora da janela | **913** |
| Desses, itens em designações com `finalizado_em` preenchido | **896** |
| Itens em designações sem `finalizado_em` | **17** |
| Designações abrangidas fora da janela | 109 |

**Interpretação:** o ganho máximo ao remover *apenas Amanhã* é zero nesta amostra sem pedidos próximos. O custo relevante é a inclusão de **itens de designações históricas** na consulta compartilhada. O campo `producao_designacao_itens.ativo` representa vínculo ativo do item, **não comprova sozinho que a designação ainda está em execução**. Nesta amostra, as designações possuíam `situacao='RASCUNHO'` mesmo quando `finalizado_em` já estava preenchido; não usar somente `situacao` como critério de finalização.

Esses números são **instantâneos**, não metas, capacidade máxima nem métricas de um dia operacional. Repetir após importação em dia com pedidos reais antes de prometer redução em latência.

## 2. Caminho da requisição atual

`global/js/portal-supabase.js` → `producao/departamentos-ui.mjs` → função Edge `bigmais-producao` → RPC `public.bigmais_exp_producao_consulta_v2` para acesso delegado, ou `public.bigmais_exp_producao_departamentos_v1` para fluxo legado, com chamada de listagem equivalente.

As RPCs de leitura atualmente pré-selecionam pedidos de **Hoje/Amanhã** mais itens com vínculo `di.ativo` em designações anteriores. A interface escolhe Hoje, Amanhã ou datas do histórico **depois da resposta**. A mesma instância de `departamentos-ui.mjs` é reutilizada por Separação, Designações, Mapas e Relatórios; não se pode reduzir o conjunto antes de distinguir os usos dessas guias.

O painel de **Pedidos** possui RPC e filtros próprios; o botão **Limpar filtros** já volta a Hoje. A **Consulta simplificada** permanece exclusiva do dia atual. **Não alterar esses fluxos** para resolver a consulta compartilhada.

## 3. Contrato proposto para o próximo incremento

1. Criar uma **RPC de consulta nova e somente leitura** com período exato (`hoje` ou `amanha`), mantendo a RPC v2 atual para compatibilidade e histórico. Não mudar a assinatura de uma RPC consumida por dispositivos antigos.
2. No servidor, validar período e sessão/perfil/lojas **antes** de consultar itens. Para a visão operacional, incluir: (a) itens comerciais com previsão exata escolhida; (b) vínculos necessários de **designações realmente não finalizadas** fora desse dia, com validação de conclusão e cancelamento. Nunca derivar esse critério apenas de `di.ativo` ou `situacao`.
3. Para **Designações/Relatórios**, manter a consulta histórica integral e os snapshots independentes: mesmo quando pedido comercial é reimportado, editado ou cancelado, a designação não deve ser reconstruída. Apenas remoção autorizada de pedido cancelado segue sua regra específica.
4. A Edge Function `bigmais-producao` deverá aceitar um parâmetro de período **somente nas operações de leitura compatíveis**, sem passar parâmetro de usuário diretamente a SQL dinâmico e sem ampliar CORS, grants ou acesso por loja.
5. `departamentos-ui.mjs` deverá carregar novamente os dados apenas quando necessário ao trocar Hoje/Amanhã ou mudar para aba histórica. Estado de seleção, paginação, mapa e designação pendente precisam de testes; nunca confirmar gravação após uma consulta incompleta.
6. Não modificar `bigmais_exp.producao_itens_internos_v2`, rotinas de mutação, coletor e tablet durante a primeira fase. A rotina interna atende fluxos protegidos e requer revisão independente.
7. Publicar com reversão simples: voltar a frontend/Edge para a consulta v2 anterior. A RPC antiga e os dados históricos devem permanecer intactos.

## 4. Validação antes de publicação

**Medições obrigatórias:** repetir o SQL de diagnóstico em dia operacional; registrar linhas na resposta, tempo de rede + servidor e quantidade de pedidos por loja. Comparar Hoje, Amanhã, histórico e designações antigas, especialmente quando existem designações finalizadas com `di.ativo=true`.

**Cenários obrigatórios:** perfil Admin, usuário com uma loja e usuário com lojas 8/9; novo envio, alteração comercial após envio, cancelamento autorizado, designação finalizada antiga, designação não finalizada antiga, data de Brasília ao virar a meia-noite, impressão, mapas, coletor com pendência offline, tablet do açougue e consulta simplificada do dia.

**Requisitos de segurança:** não criar função `SECURITY DEFINER` pública sem autorizações explícitas. Se uma nova RPC for criada, conceder `EXECUTE` somente ao papel técnico indispensável e revisar Search Path. Não implementar ajuste de permissão para “fazer passar” o filtro.

**Critério de aprovação:** nenhum item elegível perdido, nenhum pedido de loja não autorizada exposto, designações seladas e snapshots preservados, comparação representativa de volume e latência, testes regressivos aprovados.

## 5. Questões técnicas paralelas observadas

O inventário de índices confirma `pedidos_loja_prevista_idx`, índices de `pedido_pk` e índice de `item_id` para vínculo ativo. **Não adicionar outro índice sem EXPLAIN e volume representativo.** O linter de desempenho apontou 18 chaves estrangeiras sem índice de cobertura e 13 índices sem uso observado; essas advertências não autorizam criar ou excluir índices automaticamente.

O linter de segurança sinalizou funções `SECURITY DEFINER` com execução para `anon` (2) e `authenticated` (66), além de proteção contra senhas vazadas não ativada. Algumas funções são acessos públicos intencionais, outras fazem autenticação interna; inspecionar função a função antes de revogar permissões. Consulte os <https://supabase.com/docs/guides/database/database-linter> avisos originais. O diagnóstico não alterou autenticação, RLS, política de lojas, grants nem senha de ninguém.

## 6. Estado desta etapa

- Diagnóstico SQL versionado e testado em modo somente leitura.
- Diagnóstico e plano registrados para profissionais de TI.
- **A interface ainda utiliza a v2/v1 legadas**, que continuam incluindo Hoje + Amanhã e os vínculos de designações antigas. A **v3 está instalada em modo sombra**, sem consumidores na Edge Function ou no frontend; não existe mudança funcional perceptível.
- A próxima alteração operacional deve ser pequena, aditiva e testada, nunca uma remoção geral de itens históricos.


## 7. Candidata de leitura operacional v3 — fase sombra (19/12/2026)

**Contrato aditivo inicialmente preparado em modo sombra (antes da integração controlada descrita na seção 9):** `public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)`.
O SQL `supabase/producao/candidata-consulta-operacional-v3.sql` captura a definição exata da v2, verifica seu MD5 e gera a variante **sem reescrever a v2**. O código mantém as mesmas verificações de sessão, autorização por área, lojas, privacidade, projeção de campos e versão de importação. A chamada aceita **somente** áreas `departamentos` e `mapas`, com período `hoje` ou `amanha`; qualquer valor diferente é rejeitado.

O pré-filtro da variante reduz os pedidos comerciais à data civil escolhida (`America/Sao_Paulo`) e mantém itens de designações vinculadas que **não estejam finalizadas nem canceladas**. Toda designação finalizada permanece consultável pelo contrato histórico **v2**. Na etapa inicial, a Edge ainda não utilizava a v3. Depois da integração restrita registrada na seção 9, somente os perfis operacionais delegados nas guias Separação e Mapas usam a nova consulta. Admin, Designações e Relatórios continuam nos contratos completos anteriores.

A função fica restrita a `service_role`, sem `EXECUTE` para `PUBLIC`, `anon` ou `authenticated`. Os testes em `supabase/producao/testar-consulta-operacional-v3.sql` são agregados, não exibem dados de colaboradores e comprovam equivalência de esquema, subconjunto de itens, escopo por loja (Admin/delegado), bloqueio de datas/áreas indevidas e grants. Os testes iniciais foram executados em transação com `ROLLBACK`. Reversão exclusivamente da candidata: `supabase/producao/reverter-consulta-operacional-v3.sql`, **apenas se nenhum cliente passar a utilizá-la**.

**Simulação com pedidos reais de datas anteriores, sem alterar pedidos:**

| Dia simulado | Pré-seleção v2 | Seleção v3 projetada |
|---|---:|---:|
| 18/12/2026 | 2.467 itens | 1.860 itens |
| 19/12/2026 | 913 itens | 17 itens |

Esses totais são de seleção de `pedidos_itens` e vínculos de designação, **não** tempos de resposta, nem a contagem efetiva de um usuário/loja, pois a RPC também aplica autorização e importações. A ativação inicial foi limitada aos perfis delegados após testes SQL e automáticos. **Antes de ampliar a outros perfis**, medir latência real por loja, testar a navegação Hoje/Amanhã e as guias históricas, comprovar que designações seladas não mudem e homologar em dispositivo com coletor/tablet. Se ocorrer regressão, usar a reversão documentada na seção 9.

## 8. Resultado da instalação da candidata sombra (19/12/2026)

**Supabase oficial:** migração aditiva `20261219154235_producao_consulta_operacional_shadow_v3_20261219` concluída e registrada no histórico. Foi criada **somente** `public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text)`; a consulta v2 mantém o MD5 original `ddab21e7951c278d10c62cdb2a15c736`. Na data desta medição, a função v3 estava sem ligação à Edge/interface; a liberação delegada posterior está registrada na seção 9. `anon` e `authenticated` não têm EXECUTE; `service_role` é o único papel de API autorizado, com as mesmas verificações internas de sessão e lojas da v2.

**Homologação SQL:** os testes de retorno, subconjunto, bloqueio de áreas/datas, sessão administrativa, perfil operacional e não ampliação do escopo de lojas passaram primeiro dentro de transações com `ROLLBACK` e novamente após a implantação. Não houve alteração em registros de pedidos, designações, coletor ou permissões existentes.

**Comparação do JSON de resposta do PostgreSQL em 19/12/2026 (amostra de consulta de Hoje, área Separação):**

| Amostra autorizada | RPC v2 — itens | RPC v3 — itens | Tamanho estimado v2 | Tamanho estimado v3 |
|---|---:|---:|---:|---:|
| Admin | 913 | 17 | 2.271.424 bytes | 27.152 bytes |
| Atendimento delegado (amostra) | 913 | 17 | 2.271.424 bytes | 27.152 bytes |

Tamanhos obtidos por `pg_column_size(jsonb)`. Não são tamanhos de resposta HTTP nem medição isolada de latência SQL; a seleção reflete um dia sem pedidos previstos e pode variar de acordo com loja, sessão e novos pedidos. A melhoria real de tempo e rede ainda exige medição e homologação em uso operacional. Em especial, para uma consulta delegada multiloja, o teste comprovou que v3 não adicionou nenhum item fora dos autorizados pela v2, mas não substitui testes por um usuário de loja única.

**Integração parcial concluída na seção 9:** a Edge recebe Hoje/Amanhã para as leituras delegadas; a interface refaz a consulta ao trocar o dia, enquanto o histórico permanece na v2. O fluxo administrativo permanece intacto. A expansão exige validação real de usuários vinculados às lojas 8/9 e de designações, com reversão do roteamento para v2 caso apareça alguma regressão.

## 9. Integração gradual por perfil — consulta v3 delegada (19/12/2026)

A primeira ativação da v3 está **limitada aos acessos delegados** que usam Separação e Mapas. O administrador não foi migrado porque a resposta v1 administrativa contém dados extras, incluindo `diagnostico`, 120 designações e 9 habilitações na amostra do dia; a projeção v3, deliberadamente restrita, não oferece esses registros. Permitir substituir v1 pela v3 sem remodelar o contrato removeria recursos da gestão.

- A Edge `bigmais-producao` aceita somente `{op:'consulta_operacional_v3',area:'departamentos'|'mapas',periodo:'hoje'|'amanha'}`, com a sessão existente, validação da área e do escopo de lojas; a própria RPC conserva autorização por perfil e loja. Rejeita payload inesperado, passado ou período histórico. O endpoint continua compatível com `consulta_area_v2`.
- O frontend `global/js/portal-supabase.js` envia v3 **somente** nos modos delegados Separação/Mapas; Designações/Relatórios permanecem na consulta v2; Admin permanece no fluxo v1. A UI envia o período antes da consulta e faz nova requisição na troca entre Hoje/Amanhã, retirando os dados e seleções anteriores enquanto carrega. Nunca reutiliza conjunto parcial em histórico.
- **Reversão rápida:** restaurar a versão anterior do roteamento em `global/js/portal-supabase.js` e republicar o HTML com nova versão de cache para voltar a `consulta_area_v2`; a Edge ainda suporta esse contrato. Manter a RPC v3 instalada para diagnóstico, sem excluir função ou designações.
- Antes de expandir a outros perfis, testar em navegador autorizado usuário com uma loja, colaborador ligado às lojas 8/9, navegação Hoje/Amanhã e Mapas, designação concluída antiga e acesso em sessão expirada. A primeira publicação é uma **liberação técnica controlada**, não prova de testes físicos em diferentes dispositivos.


## 10. Candidata administrativa v4: metadados preservados, ainda fora do portal (19/12/2026)

**Por que não trocar Admin diretamente pela v3:** a consulta administrativa v1 é um contrato amplo. Além de itens, retorna diagnósticos, coleções de designações, colaboradores, habilitações, indicadores de execução e revisão. Na amostra observada havia **120 designações** e **9 registros de habilitação** que a resposta v3 não devolvia. A função administrativa também compartilha operações de mutação; modificá-la em produção para reduzir linhas seria arriscado.

**Alternativa aditiva, exclusivamente leitura:** `public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text)`. O arquivo `supabase/producao/candidata-consulta-admin-operacional-v4.sql` extrai **somente o bloco de listagem** da v1 por meio de `pg_get_functiondef`, verifica o hash SHA lógico MD5 `3af3fed9510eee0bbbe51445e852d862`, rejeita se houver comandos de mutação no bloco e substitui apenas os predicados de seleção comercial por **Hoje ou Amanhã**, mais itens vinculados a designações não finalizadas/não canceladas. O restante do JSON administrativo permanece o mesmo. O lock transacional de leitura, a revisão de importação, o controle Admin e o monitoramento são preservados. A candidata não recebe operações de escrita nem altera a v1, a v2 ou a v3.

**Autorização:** sessão Admin ativa, permissão `gerenciar_usuarios`, escolha restrita a `hoje`/`amanha`, acesso direto permitido apenas a `service_role`; `anon` e `authenticated` sem `EXECUTE`. Uso futuro via backend autenticado, nunca a partir do navegador direto.

**Teste realizado:** compilação da v4 e chamadas das duas datas dentro de `BEGIN...ROLLBACK`, confirmando equivalência dos campos `modo`, `homologacao`, `revisao`, `status_elegiveis`, `colaboradores`, `habilitacoes` e `designacoes`, presença de `diagnostico`, itens sempre subconjunto da resposta v1 e rejeição de sessão/período/perfil indevidos. O ensaio não deixou função persistida. Testes SQL versionados: `supabase/producao/testar-consulta-admin-operacional-v4.sql` e regressão Node `tests/producao-admin-consulta-v4.test.mjs`.

**Escopo por lojas:** leitura agregada da autorização atual encontrou 5 perfis operacionais ativos, 2 com lojas adicionais, 3 sem; nas lojas 8 e 9, 3 e 4 perfis autorizados respectivamente. Isso não revela os funcionários e **não prova** comportamento no navegador; para isso ainda são necessários ensaios de permissão e interface com usuários reais autorizados. Script de auditoria read-only: `supabase/producao/diagnostico-escopo-lojas-8-9-v1.sql`.

**Próximo passo antes de alterar a tela Admin:** instalar a v4 como alternativa sem consumidor, repetir o teste SQL e medir tamanho/tempo de resposta em dia com pedidos. Depois implementar roteamento Admin por guia, distinguindo Separação/Mapas de Designações/Relatórios; nunca reutilizar o conjunto parcial em histórico, e documentar reversão por troca de roteamento. Na fase inicial, a v4 ainda não estava ligada ao endpoint; a integração posterior é detalhada na seção 11. Reversão exclusiva da função candidata, se não houver consumidores: `supabase/producao/reverter-consulta-admin-operacional-v4.sql`.


## 11. Ativação controlada da consulta Admin v4 — fallback e histórico (19/12/2026)

**Primeiro resultado pós-migração:** a função `bigmais_exp_producao_admin_operacional_v4` foi instalada sob migração `20261219203917_producao_admin_consulta_operacional_shadow_v4_20261219`. O hash da v1 permaneceu `3af3fed9510eee0bbbe51445e852d862`. A comparação das respostas `jsonb` da amostra Admin apresentou:

| Medida | v1 antiga | v4 Hoje |
|---|---:|---:|
| Linhas de itens do banco | 913 | 17 |
| `pg_column_size` estimado | 2.509.656 bytes | 73.360 bytes |
| Designações no contrato | 120 | 120 |
| Habilitações no contrato | 9 | 9 |

O teste comparou integralmente as coleções de designações e habilitações, a revisão e a presença do diagnóstico. **Não é métrica de latência HTTP ou de carregamento da interface**. A v4 de Amanhã apresentou as mesmas 17 linhas nesta amostra sem pedidos previstos.

**Integração limitada:** o módulo principal seleciona a v4 apenas quando o **Admin abre Separação ou Mapas**. A Edge Function `bigmais-producao` valida JWT, conta administrativa e período `hoje`/`amanha`, encaminhando a leitura à função protegida por `service_role`. A própria v4 valida a sessão Admin e a ação `gerenciar_usuarios`. As guias Designações e Relatórios continuam em v1; os delegados continuam em v3/v2. A interface é reaberta ao alternar entre uma guia operacional e uma histórica, evitando que uma resposta parcial seja reutilizada em outro fluxo. A troca Hoje/Amanhã limpa itens e seleções e solicita uma nova resposta.

**Proteção de disponibilidade:** se a chamada v4 do Admin falhar, o orquestrador realiza uma tentativa pela **v1 antiga com `p_dados={}`**, pois a operação `listar` não aceita parâmetros extras. A interface mantém a filtragem de data do lado do cliente nesse fallback, sem interromper designações ou mudar o backend de escrita. Erros de sessão expirada permanecem sujeitos à autenticação em ambas as consultas. O coletor e o tablet não foram modificados.

**Rollback:** restaurar no `global/js/portal-supabase.js` o roteamento da leitura Admin para `{op:'departamentos',dados:{}}` e versionar `index.html`. Deixar v4 instalada, mas sem chamadas, até avaliar o incidente. A Edge continua aceitando v1 e v2; nunca remover designações ou desabilitar autenticação para fazer uma consulta voltar.

**Validação exigida após publicação:** testes por usuário Admin real em Separação Hoje e Amanhã, alternância com Designações e Relatórios antigos, impressão de mapa, geração de designações autorizadas com revisão correta, simulação de falha da v4 e confirmação de fallback. Ver também `tests/producao-admin-v4-integracao.test.mjs` e `tests/producao-admin-consulta-v4.test.mjs`. A publicação não substitui homologação de equipamento.

## 12. Instrumentação local de desempenho por contrato (19/12/2026)

O navegador registra até oito consultas bem-sucedidas **nesta abertura da área**, em memória volátil; nada é enviado a outro serviço, gravado em tabelas ou persistido em localStorage. O painel recolhido em **Produção > Separação** e **Mapas** mostra, conforme a permissão, **Desempenho da consulta** ou **Diagnóstico operacional**.

- **Consulta**: admin-v4, admin-v1-fallback, admin-v1, delegado-v3, delegado-v2 (apenas rótulos predefinidos, não dados de usuários).
- **Período**: Hoje/Amanhã nas guias operacionais; períodos históricos nas guias de histórico.
- **Itens**: total de linhas retornadas à interface já autorizada.
- **Resposta**: duração da chamada no navegador, incluindo tráfego e processamento do servidor.
- **Preparação**: intervalo restante até concluir validação, filtros e construção JS/DOM (não é pintura da tela).
- **Total**: desde o começo do carregamento até o fim da preparação da interface; não representa tempo SQL isolado.

A v4 continua com fallback seguro na v1 em caso de falha. A medição identifica **a rota realmente usada** no retorno final, sem mudar payloads, grants, autenticação, RPC, separação de designações ou fluxo de escrita. Não se registam número de pedido, CPF, nome, token, loja nem identificador de sessão. O histórico das medições é descartado ao sair da instância da interface ou atualizar a página.

**Homologação necessária para concluir o comparativo:** medir no navegador real o Admin e usuários das lojas 8 e 9, em dia de pedidos reais, comparar Hoje/Amanhã, validar Mapas/Designações/impressão e coletor com pendências offline. A coleta local não constitui ainda um ganho comprovado de velocidade. A implantação é somente de interface; a Edge v20 e as funções SQL v3/v4 não precisam de atualização. Para reverter, restaurar os arquivos producao/departamentos-ui.mjs, global/js/portal-supabase.js e a versão do script no index.html, sem tocar no banco.


## 13. Reaproveitamento da consulta e avaliação do pré-filtro (30/12/2026)

Alteração de interface homologada no DEV: clique repetido na mesma aba operacional (Separação ou Mapas) com resposta confirmada, sessão válida e data de Brasília inalterada preserva a instância e a seleção. O mesmo período confirmado também não causa nova montagem. Falha de consulta, mudança de área/período ou data operacional exigem nova leitura; Atualizar dados mantém consulta explícita. A resposta de uma consulta operacional iniciada na véspera e recebida após a virada do dia é descartada para evitar rotular a base com a data errada. Nenhuma resposta é persistida ou compartilhada entre sessões ou abas. A consulta não substitui a revalidação da gravação, e o fallback administrativo permanece.

### Diagnóstico SQL (somente leitura)

V2 oficial e experimental têm hashes diferentes; V3 e V4 são idênticas nos dois bancos nesta coleta. A V3 atende delegados; a V4 atende Admin. Não restaurar a definição antiga de V2 experimental nem substituir o histórico. As duas funções operacionais selecionam itens por data ou vínculo de designação aberta. O arquivo `supabase/producao/diagnostico-prefiltro-union-v3-v4-20261230.sql` compara o predicado atual com a união distinta dos dois conjuntos usando EXCEPT nos dois sentidos.

| Banco | Dia | Atual | Alternativa | Ausentes | Adicionais |
|---|---|---:|---:|---:|---:|
| Oficial | 30/12 | 778 | 778 | 0 | 0 |
| Oficial | 31/12 | 175 | 175 | 0 | 0 |
| Experimental | 30/12 | 218 | 218 | 0 | 0 |
| Experimental | 31/12 | 106 | 106 | 0 | 0 |

EXPLAIN ANALYZE do pré-filtro isolado de Hoje no oficial, duas execuções intercaladas, cache aquecido: atual 48,057 e 47,940 ms, alternativa 2,493 e 4,720 ms; blocos compartilhados encontrados no cache 1.358 versus 509, sem leituras de disco. Não é teste da RPC inteira, nem prova equivalência da projeção JSON ou autorização. Nenhuma RPC, tabela, índice, grant ou dado foi alterado. A alternativa SQL continua candidata: comparar JSON integral por perfil/loja, snapshots e metadados; avaliar ordem dos arrays, planos completos, concorrência e latência antes de migrar. Não antecipar o filtro por loja na projeção histórica sem comprovar que não muda agregações.

Testes: `tests/producao-reaproveitamento-consulta.test.mjs`. Homologação em navegador autenticado: clique repetido, Hoje/Amanhã, troca Separação/Mapas/Designações/Relatórios, Atualizar dados após importação, falha, virada do dia, criação de designação e impressão. Reversão de interface: restaurar os dois módulos e a referência de versão no index. Sem reversão de banco necessária.


## 14. Homologação integral e aplicação — 30/12/2026

A alternativa foi instalada primeiro no Supabase experimental e depois no oficial, pela migração `otimizar_prefiltro_operacional_v3_v4_20261230`. A migração valida as definições originais por hash, captura respostas completas de sessões autorizadas representativas de perfil/escopo/ações para Hoje/Amanhã, substitui somente o CTE de seleção e compara novamente o JSON integral (inclusive arrays e metadados). Uma divergência aborta a transação. A V2 histórica não é alterada. As duas execuções concluíram com sucesso; os hashes pós-migração são iguais entre ambientes: V3 `c9d97d81df66fdbeb430b701bb527ec0`, V4 `d5ecb0bbad4fb292017a714337e555f7`. ACL permanece restrita a postgres/service_role, search_path vazio e statement_timeout 55s. Nenhuma alteração em pedidos, designações, tabelas, índices ou Edge Functions.

Scripts: `supabase/producao/otimizar-prefiltro-operacional-v3-v4-20261230.sql` e `supabase/producao/reverter-prefiltro-operacional-v3-v4-20261230.sql`. Reversão protegida por hashes, sem alteração dos dados. A comparação do pré-filtro anterior não é medição da latência integral após publicação. A homologação em navegador real continua necessária para confirmar usabilidade e desempenho percebido.

## Hotfix de egress — 30/12/2026

Amostra de 24 h: 4.570 POSTs na Edge Function de produção, aproximadamente 492 MB em respostas com Content-Length informado. Redução conservadora: atualização ociosa do coletor de 30 para 60 s; fila visível do tablet de 20 para 30 s; confirmação já aplicada reutiliza a leitura original; última confirmação de fila evita uma listagem extra. Falhas consecutivas com pendências: 10, 20, 40 e no máximo 60 s; reconexão e novas baixas continuam disparando sincronização. Nenhuma mudança no contrato RPC, IndexedDB, autenticação, agenda, designações ou banco. Validar em equipamento após publicação e comparar egress em janelas equivalentes. O ganho real não foi medido.


## 31/12/2026 — Redução de tentativas de encerramento recusadas

Os logs oficiais apontaram 179 erros P0001 em `finalizar` (itens pendentes ou em revisão). O tablet mantinha a mesma tentativa em cada ciclo de consulta e forçava o resumo histórico por qualquer mensagem de encerramento. O controle volátil por designação e assinatura do estado mantém a recusa visível e aguarda 120 s, salvo alteração relevante ou atualização explícita. O resumo é forçado somente após encerramento confirmado ou ação explícita. Não altera a validação do servidor, a frequência normal da fila, as designações ou a persistência offline. O pré-filtro V2 alternativo apresentou equivalência de 4.197 itens e uma amostra integral melhor em Designações, mas houve regressão em Mapas e timeout no ensaio restrito; não publicar a candidata SQL sem nova homologação. A redução efetiva de carga deve ser medida após os tablets receberem a atualização.


## 31/12/2026 — Projeção única de itens da consulta V2

A RPC `public.bigmais_exp_producao_consulta_v2(uuid,uuid,text)` aplica a projeção por área durante a primeira agregação JSON, em vez de agregar todos os campos e remontar o array. Metadados de designações são agregados somente quando a área os entrega. Preservados predicados de acesso, escopo, ordem declarada, regras históricas, assinatura, timeout e ACL. Testes com snapshot repetível e funções temporárias revertidas: oito comparações integrais no experimental e cinco no oficial (Separação, Mapas, Relatórios, Designações Atendimento/Admin), todas idênticas; sessão inválida rejeitada. Medições isoladas oficiais em ms: 6212/4458,8; 2611,5/1113,3; 10629,1/2794,2; 14404,5/4940,6; 7575,7/2801,1. Não representam média de produção nem redução comprovada de egress. A versão experimental da RPC diverge e não deve receber o SQL oficial integral. Migração e reversão protegidas pelos hashes ddab21e7951c278d10c62cdb2a15c736 e 2461f9de64b180975bff70262c72d912. Sem mudança operacional visível; manual e FAQ permanecem válidos. Monitorar tempos, timeouts e validar novamente a interface autenticada.
