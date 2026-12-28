## Correção pontual — 28/12/2026 — Desempenho de Produtos (7.3.8)

- A consulta de pendências passa a ocorrer apenas na guia correspondente, sem nova consulta para atualizar a contagem.
- Departamentos e unidades são reutilizados em memória por até um minuto na mesma abertura de Produtos; gravações, saída e nova entrada invalidam a lista.
- Consultas de catálogo, cadastro, permissões, histórico de pendências e validações do Supabase preservadas.

## 7.3.8 — 22/12/2026 — Permissões de Produtos e cadastros pendentes

- Sete ações de Produtos agora são configuráveis na Administração de acessos, com dependências e validação nas funções do Supabase.
- Produtos não encontrados no catálogo, mas presentes em pedidos recentes, aparecem como Pendentes de cadastro com sugestão de descrição, EAN, unidade e departamento.
- Perfil autorizado pode completar e confirmar o cadastro; o produto desaparece da lista pendente após gravação. Nenhum pedido existente é modificado.
- Valores de permissões existentes preservados: Administrador com todas as ações e Atendimento com consulta/impressão.
- Manual e testes atualizados; não alterar designações, Coletor ou Açougue.

## 7.3.7 — 21/12/2026 — Acessos rápidos, Produtos e impressão Argox

- Restabelecidos no login oficial os quatro atalhos validados no desenvolvimento: Consulta de protocolos, Consulta de separação, App do Coletor e App do Açougue, mantendo autenticação específica.
- Permissões de Produtos documentadas e exibidas conforme perfil: Admin gerencia catálogo/composições; Atendimento consulta, confere e imprime; demais sem acesso.
- Argox genérica: duas colunas sem SKU vazio; tipografia e espaçamento mais legíveis com verificação de altura e impressão A4 alternativa; Argox com marcas continua exibindo SKU.
- Novidades filtradas por página com comunicado geral mantido na tela inicial.
- Auditoria de paridade entre repositórios e Supabase: ajustes operacionais experimentais não foram copiados em massa.

## Correção pontual — 21/12/2026 — Busca de Cestas (7.3.6)

- Busca passa a aceitar CESTAS, KITS e COMBOS, além do singular. O SKU 43872 agora pode ser selecionado para criar sua composição.
- Mensagens de cesta não localizada e composição ainda não cadastrada diferenciadas.
- Sem alteração em pedidos, produtos ou designações.

## 7.3.6 — 21/12/2026 — Agenda, etiquetas de balança e manual

- Coletor: leitura de etiquetas de balança para produtos por unidade, sem usar valor variável e sem alterar designações.
- Agenda: participantes adicionais por loja, seleção compacta e consulta de detalhes, com autorização do servidor e controle de revisão.
- Manual completo em PDF e ajuda contextual por guia; versão de cache do coletor incrementada.
- Supabase oficial: três migrações da Agenda e alteração pontual de catálogo em duas RPCs existentes.

## 7.3.5 — 21/12/2026 — Produtos e cestas no portal oficial

- Gestão de Produtos e composição de cestas, com consulta, edição, exclusão protegida, filtros, departamentos e auditoria.
- Etiqueta Argox monocromática com capacidade condicionada à legibilidade de até 20 itens e alternativa A4.
- Quatro migrações aditivas aplicadas ao Supabase oficial; pedidos e designações preservados.
- Manual do usuário atualizado.

# Histórico de mudanças documentadas

## Ativação Admin da consulta diária v4 — 19/12/2026
- Separação e Mapas passam a consultar apenas o período escolhido para Admin, reduzindo os itens comerciais carregados quando não se utiliza o histórico.
- Designações, Relatórios e todas as operações administrativas de gravação continuam usando os contratos anteriores completos; a consulta v4 mantém diagnósticos, colaboradores e habilitações.
- Em caso de falha da v4, a leitura volta automaticamente à v1 com parâmetros compatíveis.
- Manual de treinamento, catálogo técnico e auditoria atualizados, com novos testes de leitura, autorização e fallback.
- A medição de volume de resposta no PostgreSQL não equivale a um teste de latência do navegador; seguem pendentes ensaios físicos por perfil, datas e lojas.


## Preparação da leitura administrativa v4 — 19/12/2026 (sem mudança no portal)
- Criada candidata de leitura Admin que conserva o contrato de gestão e extrai apenas os itens comerciais de Hoje/Amanhã junto a designações ainda abertas.
- Preservadas v1, v2, v3, operações de gravação e acesso a designações antigas. O teste SQL foi executado em transação com `ROLLBACK`, sem alterar a base.
- Acrescentados scripts de verificação de perfil Admin, lojas 8/9 e bloqueio de execução direta de RPC privilegiada, além de testes Node.
- **Sem uso pela interface ou Edge nesta etapa.** Antes de ativar, é obrigatória comparação em uso real, com perfis e dispositivos autorizados.


## Produção: integração delegada da consulta v3 — 19/12/2026
- A leitura delegada em Separação/Mapas consulta Hoje por padrão e Amanhã quando selecionado, usando uma nova requisição após a mudança de dia.
- Admin, Designações, Relatórios, gestão do açougue e coletor mantêm as consultas anteriores; designações, permissões, pedidos e ações de gravação não foram modificados.
- Adicionada validação estrita de área, período e sessão ao endpoint v3 da Produção. As URLs antigas e a consulta v2 permanecem disponíveis para retorno.
- O manual e o catálogo técnico foram revisados, com testes regressivos e roteiro de reversão. A confirmação de velocidade, seleção e apresentação no equipamento depende de homologação funcional em sessão autorizada.


## Consulta operacional v3 instalada em modo sombra — 19/12/2026 (sem alteração na tela)
- Preparado contrato aditivo `bigmais_exp_producao_consulta_operacional_v3` para Separação e Mapas com período exato Hoje/Amanhã e conservação de designações ainda não finalizadas.
- A RPC v2 permanece como leitura histórica; nenhuma mutação de pedidos, designações ou escopo por loja foi realizada.
- Verificações transacionais com rollback aprovaram contrato, limites de loja para Admin e delegado e segurança de execução da candidata.
- A v3 foi instalada e verificada na migração `20261219154235_producao_consulta_operacional_shadow_v3_20261219`, mas ainda **não** é consumida pela Edge Function ou frontend. Os testes agregados de sessão e lojas passaram; o volume da resposta de exemplo caiu de 2.271.424 bytes (913 itens) para 27.152 bytes (17 itens), sem prova de ganho de latência. Impacto na experiência do usuário e latência real: **nenhum ganho anunciado** até homologação.


## Auditoria de carga e documentação obrigatória — 19/12/2026 (sem alteração funcional)
- **Diagnóstico do banco:** script somente leitura para medir itens da janela Hoje/Amanhã e vínculos de designação históricos; sem excluir ou modificar pedidos, itens e designações.
- **Achado prioritário:** 913 itens vinculados a designações antigas ainda entram na pré-seleção em dia sem pedidos comerciais; 896 pertencem a designações com `finalizado_em` preenchido. Separar consultas operacionais e históricas é pré-requisito para evitar regressões.
- **Documentação e CI:** reforçada obrigação de atualizar manual para funcionalidades novas e justificar explicitamente no PR correções/refatorações operacionais sem impacto para usuários. Criados teste unitário da política e guia técnico de otimização segura.
- **Não alterado:** RPCs, Edge Functions, filtros da tela, PWA, autenticação, regras por loja, Supabase e histórico. **Nenhum ganho de latência anunciado ou medido com pedidos reais nesta etapa.**


## Continuidade da auditoria e rotas públicas — 19/12/2026 (candidata, após domínio próprio)
- **Coletor:** corrige a whitelist de callback do primeiro acesso quando acessado pelo domínio próprio, preservando as origens anteriores e o fluxo de código único.
- **PWA:** atualiza somente os identificadores do código e do cache estático do coletor/tablet afetado; fila de ações offline não é apagada por esta mudança.
- **Compartilhamento:** QR Codes e URLs exibidas para coletor e Consulta de Separação passam a apontar diretamente a `portalbigmaisemcasa.com.br`.
- **Produção:** confirmado diretamente nas RPCs atuais o filtro comercial Hoje/Amanhã (fuso `America/Sao_Paulo`) e a exceção de designações ativas; sem mudança no SQL ou nas regras já acordadas.
- **Documentação e CI:** manual atualizado, catálogo de entradas ampliado, novos testes automatizados e inventário de riscos. Sem exclusão de páginas, alterações em contas, lojas ou permissões.


## Revisão de manutenção e manual — 19/12/2026 (hotfix da 7.3.4, sem migração)
- **Produção > Pedidos:** **Limpar filtros** agora volta para o dia atual no horário de Brasília. Antes apagava as datas e poderia pesquisar todos os períodos sem intenção. Pesquisa histórica continua possível mediante preenchimento explícito.
- **Janela de Separação:** mantém **Hoje** como padrão e **Amanhã** opcional; a RPC já restringe itens comerciais a hoje/amanhã e preserva designações existentes. **Não** altera coletor, tablet, regras de sugestão, importação nem tabelas.
- **Manual de uso:** ampliado por guias e tarefas para treinamento, incluindo exemplos de DEV/TRC, estorno, entregas/RH, colaboradores, Produção, açougue, coletor, Consulta de separação, horas e administração.
- **Manutenção:** adicionado catálogo de arquivos e fluxos, auditoria com prioridades e workflow para validação em PR/main. Política exige revisão do manual em toda mudança funcional visível, mesmo quando classificada como correção.
- **Cache:** atualizadas apenas as referências do painel Pedidos e do orquestrador principal para carregar o ajuste.
- **Verificação:** suíte automatizada e testes de regressão do novo filtro; confirmar em navegador autorizado após implantação. Sem exclusão de documentos ou alteração do banco.


## Hotfix de autorização da edição DEV/TRC — 17/12/2026
- **Diagnóstico confirmado:** a função pública `bigmais_exp_editar_solicitacao_dev813` tem execução autorizada para `authenticated`, mas chama a função interna `bigmais_exp_editar_dev_trc`, cujo `EXECUTE` estava revogado para essa função invocadora. A tentativa falhava com `42501` mesmo em perfil Admin.
- **Correção no banco:** conceder apenas `EXECUTE` à role técnica `authenticated` na função interna. A `anon` e o `PUBLIC` continuam sem execução; não se alteram permissões de negócio, perfil, loja, SQL das funções, registros de solicitações ou estornos.
- **Proteções mantidas:** `auth.uid()` ativo, `pode_exp` por operação/loja, status `Em andamento`, ausência de estorno vinculado, revisão otimista e validação dos campos na própria função interna.
- **Rastreio:** `supabase/solicitacoes/hotfix-grant-edicao-dev-trc-v734.sql`. A correção do formulário anterior continua preservada.
- **Verificação:** confirmar permissões técnicas após a migração e realizar teste de gravação apenas com usuário autorizado; uma consulta ao banco sem nova edição não deve alterar o protocolo DEV-261217-0020.


## Correção de edição DEV/TRC — 17/12/2026 (hotfix da v7.3.4)
- **Coleta x entrega em loja:** a validação de endereço deixa de bloquear a edição só porque a consulta de CEP está em andamento. A consulta externa continua auxiliar; CEP, UF e campos obrigatórios seguem validados.
- **Salvamento:** a interface confere a modalidade, endereço e revisão por uma releitura autorizada após a escrita. Uma resposta inconclusiva não dispara nova gravação automática.
- **Falhas:** mensagens orientam o campo incorreto ou o bloqueio; os dados preenchidos são preservados para conferência. Erros de conflito/desfecho incerto exigem reabertura antes de reenviar.
- **Escopo:** mudanças apenas nos formulários, transporte de erros, validação de CEP, orquestrador de Solicitações e cache dos scripts; sem migração ou alteração de registros de pedidos/estornos/designações.
- **Validação:** regressões automatizadas específicas de edição de DEV/TRC e demais testes de código; confirmação operacional em perfil autorizado após publicação.


## Ajuste da Consulta de separação — 17/12/2026 (página independente da v7.3.4)
- **Itens UN:** passa a mostrar **PARCIAL** quando a quantidade encontrada for maior que zero e inferior à designada, com as quantidades **Encontrado** e **Faltam**.
- **Itens KG:** continuam com as indicações anteriores; não foi criada parcialidade por peso.
- **Sugestões:** preservadas todas as sugestões que a API já fornece, inclusive vencidas, sem indicação de vencimento ou decisão ao separador.
- **Pedidos:** consulta continua exclusivamente para a data vigente, conforme fuso `America/Sao_Paulo`.
- **Alcance:** alteração restrita à apresentação da página de Consulta de separação, sem migração ou alteração de dados/Supabase. Atualizado o cache do script de `v=2` para `v=3`.
- **Validação:** testes automatizados de status, apresentação e regras mantidas, mais suíte geral antes da publicação.


## 7.3.4 — reorganização técnica, 17/12/2026
- **Entregas/RH:** separação dos cálculos locais, filtros, conferência e geração do Excel para `global/js/entregas/relatorios.js`. O orquestrador principal permanece responsável por sessão, permissões, consulta e abertura de arquivos.
- **Sem mudança no uso:** os menus, os procedimentos e os relatórios gerados devem permanecer iguais. O manual operacional não muda por se tratar exclusivamente de reorganização de código.
- **Testes:** 58 casos automatizados aprovados, incluindo comparação direta com o código oficial 7.3.3: valores, filtros, agrupamentos e bytes do Excel idênticos, além de ordem dos scripts e regressões das demais áreas.
- **Reversão:** recuperar o bloco original de `portal-supabase.js` e remover a inclusão isolada do módulo no HTML; não há migração de banco.



## 7.3.3 — 17/12/2026
**Produção:** consulta operacional restrita aos pedidos de hoje e amanhã, pelo fuso de Brasília. Itens vinculados a designações ativas continuam disponíveis mesmo fora desse período; itens não designados de pedidos antigos não são carregados no conjunto operacional.

- **Interface:** Hoje por padrão; Amanhã ao selecionar. Os filtros antigos continuam nas guias de histórico de designações/relatórios.
- **Banco:** pré-seleção materializada de itens relevantes antes do cálculo das informações de separação, sem modificar registros.
- **Integridade:** histórico das 52 designações existentes preservado na validação. Nenhum pedido foi excluído.
- **Segurança:** permissões de loja e perfil mantidas.
- **Testes:** testes de regressão do GitHub e teste transacional das três RPCs com reversão integral.
- **Migração:** `v733_producao_janela_hoje_amanha_operacional_20261217`.
- **Reversão:** `supabase/producao/reverter-janela-hoje-amanha-v733.sql`.
- **Observação:** aplicativo do coletor, tablet do açougue, consultas históricas comerciais e Solicitações não receberam alterações de código nesta versão.

## 7.3.2 — 17/12/2026
Padronização do link de Consulta de separação e correções de permissão para eventos próprios e eventos compartilhados entre colaboradores das lojas autorizadas, sem liberar registros funcionais indevidos.

## 7.3.1 — 17/12/2026
Otimizações iniciais da gestão do açougue, proteção de novos envios contra edição posterior dos pedidos e encerramento automático de sugestões pendentes após duas horas. Preservação de histórico existente.

## Antes desta linha de base
A história completa de alterações e reversões permanece no registro de commits do GitHub e nas migrações aplicadas do Supabase. Os números anteriores não devem ser inferidos apenas pelos arquivos que ficaram na branch principal.
