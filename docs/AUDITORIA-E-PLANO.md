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


---

## Revisão ampliada — 19/12/2026

### Fontes e alcance
- Conferidos repositórios de origem e publicação: ambos no commit `fd56c8a` no início da revisão, antes desta candidata.
- Inventário de árvore: **270 entradas** entre diretórios, código, SQL, documentação, testes e arquivos de apoio.
- Lidos/inspecionados: HTML principal, páginas independentes (coletor, açougue, motorista, horas, consulta de separação), controladores de Produção, manual, fluxos de documentação, scripts de cache, histórico de mudanças, e definições ativas das RPCs de consulta no Supabase oficial.
- Consultado o estado do banco **sem executar alterações**: **1.241 pedidos**, **120 designações** e **482 itens com snapshot** neste instante; em **19/12/2026**, não havia pedidos com previsão para hoje ou amanhã na consulta pontual. São contagens temporais, **não** métricas de operação contínua.
- Não foi feito inventário automático de uso de todos os seletores CSS em navegadores, nem teste autenticado de todas as combinações de perfis/lojas, equipamento físico e fila offline. Os itens que dependem disso continuam pendentes.

### Achados atualizados e decisões

| Priorização | Evidência | Decisão nesta etapa | Trabalho futuro / aceite |
|---|---|---|---|
| **Alta** | Em `Produção > Pedidos`, `Limpar filtros` apagava inicio/fim e podia consultar todos os períodos. A RPC aceita intervalo opcional. | **Corrigido nesta candidata:** limpar restaura a data de **Hoje** em ambos os campos, preservando escolha manual de outro período. | Testar em dispositivo e confirmar que a requisição contém as datas; usar teste automatizado de regressão. |
| **Alta** | `producao/departamentos-ui.mjs` usa Hoje na tela, mas as RPCs de itens selecionam **hoje e amanhã** no servidor, além das designações existentes. | **Manter contrato em vigor**; não aplicar corte apenas no navegador nem eliminar designações históricas. | Opcional: desenhar contrato paginado/parametrizado para obter só Hoje quando o botão Amanhã não foi usado, com mensuração e teste de transição de data. |
| **Alta** | O orquestrador `global/js/portal-supabase.js` possui **10.611 linhas** e responsabilidades misturadas. | Criado catálogo detalhado de módulos e chamadas; sem extração ampla no portal ativo. | Modularizar um controlador por PR, com paridade de sessão, navegação e permissões. |
| **Alta** | Snapshots coexistem com registros legados e diversas funções SQL `v740`; nem todo caminho de 7.4.0 está ativo no frontend. | Documentar os dois regimes, preservar designações e não reinterpretar o histórico. | Teste transacional controlado de alteração/cancelamento e sincronização antes de ativar novo fluxo completo. |
| **Alta** | O workflow `validar-janela-producao.yml` estava configurado para *push* apenas numa branch antiga de desempenho. | **Corrigido nesta candidata:** executa em PR/main quando mudam Produção e documentos relevantes, com testes gerais. | Exigir execução verde no PR e na publicação. |
| **Média** | A página principal carrega **16 folhas CSS** diretas (incluindo Produção e Horas), e há outras de páginas autônomas e arquivos `-dev`. | Inventário de responsabilidades e regras de não-exclusão. | Levantar referências/ordem de cascata, `@media`, PWA e impressão antes de remover qualquer arquivo. |
| **Média** | CSS/JS referenciados têm parâmetros de cache `?v=` distintos entre módulos, e o coletor tem cache estático próprio. | Mudança de cache **somente** para o módulo Pedidos afetado e seu orquestrador; sem tocar no coletor. | Criar matriz de versões por entrada, com teste no iPhone/Android e pendências offline preservadas. |
| **Média** | Existem redirecionadores antigos de Solicitações e Entregas, além de páginas independentes acessadas por QR Code. | **Não remover** com base apenas no nome ou na ausência no menu inicial. | Analisar navegação externa, links salvos, SW e logs antes de qualquer consolidação. |
| **Média** | O manual anterior cobria áreas gerais, mas faltava passo a passo por função e explicação de muitas guias. | **Manual ampliado** para acesso, agenda, colaboradores, DEV/TRC, estorno, entregas, Produção, coletor, açougue, consulta rápida, horas e administração, incluindo erros e treinamento. | Validar texto com operadores de cada área e atualizar a cada alteração visível. |
| **Média** | A regra de manual obrigatório em PRs de `feat:` já existe, mas mudanças operacionais rotuladas como `fix:` ainda dependem do checklist humano. | Reforçada a política de documentação e o modelo de PR; não tratar o teste como cobertura universal de mudanças funcionais. | Auditar PRs e exigir justificativa expressa para ausência de atualização do manual. |
| **Média** | Testes são bons para sintaxe e contratos, porém insuficientes para todas as combinações de permissão, tela, impressão e dispositivos. | Incluir teste específico para reset de data e manter suíte ampla no workflow. | Matriz de navegação por Admin, gestores, separadores, RH e lojas distintas. |

### Regra temporal acordada para Produção

**Escolha operacional recomendada:** **Hoje por padrão; Amanhã sob seleção explícita.** Sem carregamento operacional automático de ontem. A RPC de Separação ainda reúne dados de hoje e amanhã, e a interface seleciona um dia; isso está **dentro da janela máxima acordada**, embora o volume possa ser reduzido adicionalmente em trabalho futuro. Para não destruir informações legítimas, manter fora dessa regra os **dados de designações já enviadas**, histórico consultado, registros do coletor, sugestões avulsas pendentes e Solicitações.

Na guia **Pedidos**, campos de data permitem pesquisa intencional do histórico para gestão, mas **Limpar filtros não pode gerar consulta ampla sem confirmação**. Dados comerciais antigos não designados não devem repovoar automaticamente Separação.

### Pontos ainda sujeitos à homologação operacional

1. **Permissões e lojas:** Admin e perfis restritos, usuário em duas lojas, páginas independentes e dados individualizados.
2. **Produção e designações:** nova designação com snapshot, edição posterior, pedido cancelado, item iniciado no coletor e impressão.
3. **PWA e offline:** atualização do portal, instalação iPhone, cache do coletor e sincronização sem perda de ações.
4. **Documentos:** DEV/TRC após edição, comprovante de estorno, planilha de RH e impressão de mapas.
5. **Desempenho:** latência real da API por operação; medir antes de mexer em consultas, índices e gatilhos.
6. **CSS/legados:** auditoria de referências em todas as páginas antes de qualquer exclusão.
7. **Ajuda:** conferir acesso ao manual no cabeçalho, celular e perfis autorizados.

**Conclusão técnica:** nesta fase há um ajuste pequeno e verificável em Produção, ampliação expressiva de orientação ao usuário e uma trilha técnica de manutenção. Não há migração de banco, exclusão de arquivos, alteração de permissões, refatoração invasiva, nem atualização de lógica do coletor e do açougue. Essas áreas continuam preservadas para evitar regressões.

---

## Continuidade da auditoria — 19/12/2026, após ativação do domínio

### Revisão de rotas, manutenção e datas

| Prioridade | Constatação verificada | Decisão e proteção |
|---|---|---|
| **Alta — corrigida na candidata** | `coletor/app.mjs` bloqueava o callback de primeiro acesso no domínio próprio por aceitar somente URLs `github.io`. | Acrescentar callback **exato** HTTPS do domínio novo, manter os dois antigos, atualizar versão/cache dos dois HTMLs do coletor e preservar fila offline. Provar por regressão automatizada; não consumir código real no teste. |
| **Média — corrigida na candidata** | O modal de QR Code do coletor exibia URL antiga; a Consulta de Separação copiava o link antigo e trazia QR Code estático anterior. | Atualizar endereço exibido, QR Codes SVG de destino e identificadores de cache do conteúdo afetado. A URL antiga continua como compatibilidade. |
| **Média — identificada, sem exclusão** | PWA principal, coletor, tablet e Consulta possuem manifestos e service workers independentes; a instalação antiga pode mostrar proposta de renomeação. | Documentar cada entrada, não unir manifestos nem remover caches offline; validar instalação e atalhos no navegador e no celular. |
| **Alta — pendente de medição** | As RPCs `bigmais_exp_producao_consulta_v2` e `bigmais_exp_producao_departamentos_v1` selecionam hoje+amanhã via `America/Sao_Paulo`, além de itens com designação ativa. | **Manter** hoje na UI e amanhã opcional; próxima otimização deverá filtrar por data **antes** de montar o conjunto de itens, por parâmetro validado no servidor, sem eliminar designações ou romper rotas históricas. Medir tamanho e tempo por área/loja antes/depois. |
| **Média — pendente** | Orquestrador grande, 16 CSS no HTML principal, arquivos de redirecionamento legados e coexistência v7.4.0/v7.3.4 no banco. | Não apagar sem testes de dependência, árvore de chamadas, comparação de comportamento e plano de reversão. |
| **Média — pendente** | CI exige manual para PR `feat:` mas não consegue provar que todo `fix:` com impacto foi documentado. | Política obriga revisão manual e justificativa explícita no PR; ampliar automação apenas quando houver regra testável que não bloqueie correções emergenciais. |

### Homologação recomendada por perfil e entrada

1. **Admin e gestores por loja:** login, filtros e atuação apenas nas lojas vinculadas, edição de DEV/TRC, consulta pessoal versus administrativa, impressão.
2. **Separador/coletor:** instalação a partir da entrada certa, primeiro acesso com conta de teste, leitura EAN e SKU, sincronização de pendência offline sem perda, retorno após atualização do service worker.
3. **Açougue/tablet:** somente designações do dia em operação, snapshots independentes, cancelamento autorizado, sugestões expiradas e alternativa aprovada sem duplicidade.
4. **Consulta simplificada:** somente pedidos designados para hoje, parcial apenas UN, sugestão destacada sem indicar expiração, link/QR no domínio próprio.
5. **Cliente:** acompanhamento pelo link individual protegido, sem vazar identificação de outro protocolo.
6. **Produção:** Hoje por padrão, Amanhã ao escolher, nada de ontem na Separação operacional, histórico de designações preservado mesmo após mudanças comerciais. Comparar número de linhas transferidas antes de parametrizar SQL.

**Limite deste levantamento:** a leitura estática, os testes do GitHub e a consulta read-only às definições SQL não substituem cenários físicos em coletor, tablet, iPhone e perfis multiloja. Sem migração SQL, alteração de permissões ou remoção de arquivos nesta etapa.

---

## Auditoria de consulta e qualidade — 19/12/2026, ciclo seguinte

- **Medição read-only:** mesmo sem pedidos comerciais previstos para Hoje ou Amanhã na consulta pontual, a seleção de itens retornaria **913 vínculos antigos** de designação com `ativo=true`; **896** ligados a designações com `finalizado_em` preenchido e **17** sem essa data. A situação cadastral `RASCUNHO` coexistia com finalização; não usar apenas esse texto para determinar operação em curso.
- **Consequência:** restringir a cláusula comercial de Hoje/Amanhã para só Hoje não removerá os 913 vínculos antigos; a consulta compartilhada precisa separar a lista operacional e a leitura de histórico antes de reduzir volume no servidor.
- **Estado:** **nenhuma alteração de RPC, grants, dados ou interface operacional** nesta fase. Ver diagnóstico em [Produção — janela](PRODUCAO-OTIMIZACAO-JANELA.md) e SQL somente leitura `supabase/producao/diagnostico-janelas-dia-v1.sql`. É proibido transformar a proposta em filtro simples por `situacao`, `ativo` ou `finalizado_em` sem teste de legado/coletor.
- **Arquitetura:** confirmar que o frontend reaproveita uma só instância da consulta entre Separação, Designações, Mapas e Relatórios, inclusive acesso delegado. Uma nova RPC somente Hoje deve coexistir com v2 histórica e demandar nova consulta na troca de aba/dia.
- **Segurança e desempenho:** linter de desempenho apontou 18 FKs sem índice de cobertura e 13 índices considerados sem uso. Linter de segurança gerou avisos para funções `SECURITY DEFINER` acessíveis a `anon` (2) e `authenticated` (66) e proteção contra senha vazada. Esses são **alertas para revisão individual**, não falhas exploradas ou autorização para mudar permissões automaticamente.
- **Manual obrigatório:** CI aprimorado para exigir `docs/MANUAL-DO-USUARIO.md` em `feat:`; se outros arquivos operacionais forem alterados sem atualização do manual, exige justificativa explícita e detalhada no PR. Mudanças documentais e SQL somente leitura não precisam alterar o manual de treinamento.

**Pendência prioritária:** medir com pedidos de um dia operacional e testar contrato de leitura por área/data em separação, histórico, coletor, impressões e usuários multiloja antes de qualquer migração SQL. Sem esta evidência, não publicar mudança de conjunto de itens.

### Fase de consulta operacional sombra v3 (19/12/2026)

- Preparada `public.bigmais_exp_producao_consulta_operacional_v3` como **candidata aditiva** sem clientes: novo período Hoje/Amanhã e separação de designações finalizadas para a RPC histórica v2. A atualização não modifica a v2, a consulta administrativa legada, a mutação nem o coletor.
- Proteção de acesso: somente `service_role` pode executar a candidata; autenticação e escopo por loja são os mesmos da v2. Área histórica é rejeitada na v3.
- Ensaios de seleção com dados de 18 e 19/12 apontaram 2.467→1.860 e 913→17 itens, respectivamente; são volumes **projetados**, não ganho de performance medido.
- Teste transacional em Supabase (rollback) passou para resposta administrativa, mapas, período e consulta delegada sem extrapolar lojas. Testes físicos e a integração Edge/JS ainda não realizados. Se houver atualização das funções durante a homologação, conferir o MD5 guardado e refazer análise de diff.

### Implantação de alternativa somente leitura — 19/12/2026

- Instalada a nova RPC **v3 em modo sombra**, apenas para leitura operacional por serviço, sem consumidor na interface ou na Edge Function. A v2 permanece inalterada (hash conferido), e nenhum pedido/designação foi atualizado.
- Verificado no Supabase: `anon` e `authenticated` **sem EXECUTE** na candidata; `service_role` autorizado. Regressões de contratos Admin/delegado, áreas e datas e subconjunto por loja passaram.
- O JSON PostgreSQL da amostra caiu de **2.271.424 para 27.152 bytes** e de **913 para 17 itens**. Esta medida não demonstra redução de tempo no navegador e não é equivalente ao tráfego HTTP.
- **Risco remanescente:** roteamento da Edge, recarga ao mudar Hoje/Amanhã/histórico, identidade do usuário multi-loja, seleção de itens e preservação dos snapshots. Naquela etapa, a consulta operacional ainda utilizava os contratos antigos. A integração delegada posterior está registrada no tópico seguinte e requer validação em equipamento real.

### Integração restrita da v3 — 19/12/2026

- Descoberta confirmada: para Admin, a função administrativa v1 devolve `diagnostico` e coleções completas de designações/habilitações; a v3 não as devolve. **Por segurança, a integração inicial não afeta Admin.**
- Para perfis delegados autorizados, o acesso a Separação/Mapas passa pelo endpoint `consulta_operacional_v3`, com período exato e reconsulta na troca Hoje/Amanhã; histórico e mutações permanecem no contrato v2. Os seletores de outros dias são limpos para evitar associação indevida.
- **Pendência de homologação:** testes reais de um perfil de loja única, dupla loja e navegação móvel; medidas de tempo por loja/aba no dia com pedidos. A v3 não é retroativa e nunca remove designações do banco.


### Investigação do fluxo Admin e lojas 8/9 — 19/12/2026

- **Admin:** a v1 usa um bloco de listagem de aproximadamente 30 KB que preserva metadados e monitoramento, e outros ramos para alterações de estado. A v3 não devolve tudo que a gestão precisa. Foi preparada uma **v4 independente e só leitura**, removendo ramos de mutação e filtrando no banco itens pela data operacional sem eliminar designações não finalizadas. O hash da função original é obrigatório.
- **Teste inicial:** homologação de criação e resposta em transação revertida, confirmando preservação integral de `designacoes`, `habilitacoes`, `colaboradores`, `revisao` e diagnóstico, além do bloqueio de usuário delegado, sessão inválida e data fora de Hoje/Amanhã.
- **Lojas:** 5 perfis operacionais ativos no banco, sendo 2 com lojas adicionais; autorizações agregadas de 3 perfis para loja 8 e 4 para loja 9. Sem identificar pessoas ou alterar cadastro. A atribuição individual e o respeito aos filtros exigem homologação física por sessão e loja.
- **Segurança:** candidata restrita a `service_role`; sem mudança de grants ou RLS existentes. Não modificar/limpar histórico, designações independentes, filas offline ou as permissões Admin.
- **Pendente:** instalação aditiva da v4 somente após CI; comparação de tamanho/latência e integração administrativa por guias em outro ciclo.

### Consulta Admin v4 integrada — 19/12/2026

- O caminho Admin de Separação/Mapas passou a ter consulta por dia via v4, com tentativa automática de leitura pela v1 caso a v4 falhe. Requer conta Admin e sessão ativa; v4 não concede privilégio a perfis delegados.
- As designações, habilitações, colaboradores, monitoramento e revisão de importação são preservados. Histórico de Designações/Relatórios continua na v1, sem reusar o conjunto operacional reduzido. Mutações, tablet, coletor e permissões existentes continuam intocados.
- Medição da amostra Admin no Postgres: 913 para 17 itens e 2.509.656 para 73.360 bytes no JSONB, **sem comprovação de latência real**. É necessária homologação no navegador e com pedidos em dia de operação.
- Reversão: retirar o roteamento Admin v4 no orquestrador, atualizar versão do HTML e continuar usando v1. Não realizar DML para reverter consulta.
