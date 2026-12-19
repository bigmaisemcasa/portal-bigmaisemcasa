# Mapa de carregamento do portal (7.3.4)

Este documento explica **quando e de onde** os componentes principais são carregados. É voltado para um profissional que precisa localizar rapidamente uma alteração no portal.

Para identificação detalhada de cada guia, RPC, folha CSS e serviço, consulte o [Catálogo de módulos e fluxos](CATALOGO-DE-MODULOS-E-FLUXOS.md).

## Entrada e navegação

- **`index.html`** é a entrada principal do portal, com login, guias, janelas e atalhos.
- **`global/js/portal-supabase.js`** orquestra sessão, estado da interface, autorização e chamadas ao backend. Mantém dependências de vários scripts clássicos carregados antes dele.
- **`global/js/administracao/navegacao-central.js`** conclui a navegação das telas administrativas.
- **`global/js/pwa.js`** registra/atualiza o service worker do portal principal. Não confundir com o PWA do coletor, que possui fila própria.

### Scripts incluídos no HTML inicial (ordem)

| Ordem | Arquivo | Responsabilidade principal |
|---|---|---|
| 1 | `global/js/mascaras.js` | Máscaras de campos |
| 2 | `global/js/utilitarios.js` | Funções utilitárias comuns |
| 3 | `global/js/politica-sessao.js` | Regras de sessão |
| 4 | `global/js/servico-supabase.js` | Comunicação compartilhada com Supabase |
| 5 | `global/js/eventos-atualizacao.js` | Eventos de atualização |
| 6–10 | `global/js/administracao/{permissoes,filtros,cadastros,regras-acesso,formularios-acesso}.js` | Regras e formulários administrativos |
| 11–15 | `solicitacoes/{regras-operacionais,formularios,consulta,operacoes-documentos,comprovantes}.js` | DEV/TRC, consultas e comprovantes |
| 16–17 | `entregas/{regras-operacionais,competencias-relatorios}.js` | Entregas, competências e relatórios |
| 18 | `solicitacoes/comunicacoes.js` | Comunicação das solicitações |
| 19–20 | `global/js/{validacoes,documentos-operacionais}.js` | Validações e documentos |
| 21–26 | `global/js/administracao/{funcionarios-locais,jornadas-colaboradores,registros-colaboradores,equipe-colaboradores,agenda-real,cargos-funcionais}.js` | Gestão de colaboradores, agenda, frequência e cargos |
| 27 | `horas/integrado.js` | Calculadora de horas integrada |
| 28 | `global/js/novidades-portal.js` | Conteúdo de novidades |
| 29 | `global/js/entregas/relatorios.js` | Validação e consolidação locais; XLSX RH |
| 30 | `global/js/portal-supabase.js` | Orquestrador principal |
| 31 | `global/js/administracao/navegacao-central.js` | Navegação administrativa |
| 32 | `global/js/pwa.js` | Atualização e instalação do portal principal |

**Atenção:** esses são os scripts referenciados diretamente na entrada `index.html`, não necessariamente o total de código em execução. Alguns arquivos carregam dependências próprias. A posição 29 deve continuar antes da 30 porque `portal-supabase.js` utiliza os nomes `devRelatorios` e `devRH` criados pelo módulo de relatórios.

## Módulos de Produção carregados sob demanda

A navegação principal importa os seguintes componentes apenas ao abrir a área correspondente:

| Caminho | Função |
|---|---|
| `producao/departamentos-ui.mjs` | Separação, designações, mapas e relatórios |
| `producao/painel-ui.mjs` | Painel de pedidos e informações de Produção |
| `producao/previa-ui.mjs` | Importação e prévia operacional |
| `producao/acougue-gestao.mjs` | Gestão de designações e sugestões do açougue |
| `producao/coletor-ui.mjs` | Integração da interface de coletor a partir do portal |

Os dados de Produção dependem de autenticação, loja, consulta RPC/Edge Function e regras de designação; não substitua uma chamada com dados estáticos apenas para acelerar a tela.

## Entradas independentes

| Entrada | Uso |
|---|---|
| `coletor/index.html` | Coletor de separação, com estado offline próprio |
| `coletor/acougue.html` | Tablet de preparo das carnes |
| `consulta-separacao/index.html` | Consulta simplificada por número do pedido |
| `entregas/motorista/index.html` | Interface específica do motorista |
| `horas/index.html` | Calculadora em página própria |
| `acompanhar/index.html` | Acompanhamento simplificado |
| `solicitacoes/index.html` | Entrada de solicitações |
| `solicitacoes/devolucao/index.html` | Fluxo de devolução |
| `solicitacoes/estorno/index.html` | Fluxo de estorno |
| `recuperar-senha.html` | Recuperação de acesso |

Existem ainda páginas de uso histórico e administração. **Não apagar** uma entrada apenas porque ela não é chamada diretamente pelo `index.html`: ela pode ser utilizada por link, QR Code, PWA instalado ou navegação externa.

## Como investigar um erro

1. Identifique a URL da página e a guia em uso.
2. Localize o campo/botão no HTML e a ação correspondente no arquivo JavaScript.
3. Confira qual operação é enviada à RPC ou à Edge Function, incluindo os parâmetros de loja e autorização.
4. Consulte logs e testes; não interprete erro de sessão como ausência de pedido.
5. Antes de alterar, avalie a versão do cache PWA e a existência de operações offline pendentes.
6. Atualize a documentação e execute os testes antes de publicar.

## Plano de modularização

**Concluído nesta etapa:** relatório local de Entregas/RH, isolado sem mudar o resultado e com testes de dados inválidos, filtro, comissão e Excel.

**Próximos candidatos de avaliação:** controladores de janelas e menus de administração, relatórios de entregas ainda dependentes de elementos da tela, e funções puras de apresentação. Para cada extração, avaliar dependências globais e efeitos colaterais antes de mover código.

**Não incluídos nesta etapa:** mudanças no login, hierarquia, importação comercial, designações, coletor offline, açougue ou banco de dados.
