# Arquitetura e mapa de manutenção

## Visão geral
O portal é um frontend estático hospedado no GitHub Pages, com JavaScript e CSS por áreas. A persistência e regras de autorização/negócio usam Supabase (PostgreSQL, RPC e Edge Functions). Existem interfaces especializadas para produção, coletor e açougue. Integrações de agenda e automações complementam o sistema.

Para rastreamento por **guia visível → arquivo → API → regras → teste**, consulte também o [Catálogo de módulos e fluxos](CATALOGO-DE-MODULOS-E-FLUXOS.md). O catálogo separa código realmente carregado das entradas legadas ainda dependentes de verificação.

## Entradas principais
| Caminho | Responsabilidade | Cuidados |
|---|---|---|
| `index.html` | Estrutura e diálogos da aplicação principal | Alterações podem afetar várias áreas. |
| `global/js/portal-supabase.js` | Orquestração do portal e integração de módulos | Arquivo grande; dividir progressivamente, sem alterar contratos públicos. |
| `global/js/administracao/` | Colaboradores, registros, agenda, cadastros e permissões | Verificar hierarquia e lojas. |
| `global/js/entregas/relatorios.js` | Filtrar/validar/paginar lançamentos, consolidar comissões e gerar o Excel OOXML local para RH. Declara `devRelatorios` e `devRH`, carregados antes do JS principal. | Não consulta Supabase nem controla permissões; manter a validação dos registros e valores antes do Excel. |
| `global/css/` | Estilos compartilhados | Evitar sobrescritas e regressões em mobile. |
| `producao/` | Gestão, designações, mapas, importação, açougue e filtros | Respeitar elegibilidade, data e imutabilidade. |
| `coletor/` | Aplicação do coletor, cache e operação offline | Não descartar fila local nem misturar versões do cache. |
| `solicitacoes/` | DEV/TRC, estornos e documentos | Manter consultas históricas próprias. |
| `supabase/functions/bigmais-producao/` | API de produção | Filtrar na origem; medir latência por operação. |
| `supabase/producao/` | SQL e histórico de correções | Conferir migrações efetivamente aplicadas no banco antes de repetir. |
| `tests/` | Testes de regressão JavaScript | Complementar com testes RPC e equipamentos. |
| `.github/workflows/` | Validação, sincronização e publicação | Evitar publicação automática de candidato sem homologação. |

## Memória de leituras da Central de Produção

`producao/cache-consultas.mjs` mantém respostas JSON autorizadas em memória volátil por sessão, contexto e dia. Atualização manual, revisão/escopo e mutações descartam as cópias. A autorização e validação de gravações permanecem no servidor. Sem migração SQL. Reversão: restaurar os arquivos da interface e referências de versão.

## Consultas temporais de Produção
O contrato aplicado de corte de dados está em `supabase/producao/proposta-janela-hoje-amanha-v733.sql` e sua reversão em `supabase/producao/reverter-janela-hoje-amanha-v733.sql`. Ele altera apenas a leitura de pedidos operacionais por data, usando `America/Sao_Paulo`, sem alterar o calendário comercial nem as tabelas. Pedidos vinculados a designações escapam desse corte; as RPCs do coletor e do açougue não são alteradas. A interface mantém os filtros históricos nas guias apropriadas. O banco oficial foi validado transacionalmente com reversão, e a migração foi registrada como `v733_producao_janela_hoje_amanha_operacional_20261217`. Repetir testes em novas alterações e não aplicar scripts sem conferir as definições atuais.

## Atualização do tablet de Açougue — revisão de 30/12/2026

A fila e as sugestões avulsas continuam usando consultas autorizadas a cada 20 segundos, somente com tela visível e conexão. A revalidação das revisões de execução e conferência precede a baixa. O resumo histórico é independente, temporário por sessão e dia de Brasília, com intervalo de 60 segundos, atualização manual e após gravações; não é usado para autorizar o preparo. O histórico detalhado continua sob demanda. `coletor/offline.mjs` recebe `somentePendencias: modoAcougue`: mantém o bloqueio local, a conciliação e a tentativa de envio dos registros antigos, sem consulta periódica da fila convencional vazia no tablet. No coletor comum o comportamento anterior permanece. O cache estático do coletor/tablet foi versionado em conjunto; IndexedDB e regras SQL não foram modificados.


## Regras críticas
1. Designações encerradas preservam o registro do que foi designado; edição comercial posterior não reescreve o histórico. Pedido cancelado pode ser retirado conforme o fluxo autorizado.
2. Complementos e saldo físico exigem conferência e reserva atômica; não reutilizar saldo parcial, divergente ou com registros offline pendentes.
3. Acesso depende de perfil, permissão e loja habilitada; não usar apenas ocultação de botões como autorização.
4. O coletor precisa sincronizar pendências antes de limpeza de cache, troca de versão ou encerramento de sessão.
5. Restringir o conjunto de pedidos **operacionais** de produção não deve eliminar histórico, pedidos de solicitações nem designações em andamento.

## Contrato do módulo de relatórios de Entregas (7.3.4)
`global/js/entregas/relatorios.js` é carregado como **script clássico**, imediatamente antes de `global/js/portal-supabase.js` em `index.html`. Não o carregar com `async` nem transformá-lo isoladamente em ES Module sem adaptar o consumo.

| Nome | Responsabilidade | Entrada / saída |
|---|---|---|
| `devRelatorios.filtrar` | Filtragem de lançamentos já autorizados por período, loja, função, pessoa e busca. | Recebe registros e filtros; retorna lista ordenada, sem atualizar servidor. |
| `devRelatorios.conferirHistorico` | Valida IDs, datas, colaborador, quantidade, tarifa e comissão antes do uso local. | Lança erro para dados duplicados/inválidos. |
| `devRelatorios.resumir` | Agrupa quantidades e valores por função/pessoa. | Recebe lista; devolve totais e grupos. |
| `devRelatorios.paginar` | Divide a lista local. | Recebe lista, página e tamanho. |
| `devRH.consolidar` | Monta resumo e detalhamento diário para RH a partir de histórico conferido. | Exige competência `AAAA-MM` e histórico validado; devolve cabeçalhos, linhas e totais. |
| `devRH.excel` | Serializa XLSX sem macros, fórmulas ou dependências externas. | Recebe o resultado de `consolidar`; devolve `Uint8Array`. |

**Limites:** a autorização para exportar relatórios permanece no orquestrador e no servidor, não neste módulo. A retirada desse código de `portal-supabase.js` não altera os lançamentos, o banco ou a interface.

## Como localizar uma funcionalidade
Começar pelo texto do botão em `index.html`; procurar o handler em `global/js/` ou `producao/`; identificar a chamada RPC/Edge Function; localizar SQL em `supabase/`; conferir testes e permissões. Verificar sempre a versão efetivamente publicada e o estado do banco.

## Antes de refatorar
Registrar dependências de importação, eventos globais, cache do service worker, chamadas de RPC, parâmetros de URL e perfis de teste. Não remover arquivos só por não serem importados no `index.html`: coletor, tablet e links públicos têm entradas próprias.


### Consulta V2 — projeção por área

A projeção de itens e os filtros de entrega são aplicados na agregação SQL; a segunda montagem reutiliza o array resultante. Metadados de designações são produzidos apenas para a área que os utiliza. A autorização e escopo existentes permanecem na RPC. Consulte `docs/PRODUCAO-OTIMIZACAO-JANELA.md` e os scripts de migração/reversão em `supabase/producao/`.

## Central de Pendências e isolamento dos Apps

Módulos em producao/pendencias; consulta pública mínima em consulta-pendencias e função de borda institucional. O banco de produção usa tabelas novas pendencias_v1 e pendencias_contatos_v1 com RLS e RPCs restritas; código cifrado por chave exclusiva no Vault, consulta externa limitada por pedido e período. Nenhum pedido oficial é alterado pelas respostas. Não copiar contatos ou registros experimentais. Os Apps mantêm IDs e escopos de entrada independentes; Coletor e Açougue compartilham cache estático e fila offline. Download da extensão original 0.5 estático, com SHA-256 validado.
