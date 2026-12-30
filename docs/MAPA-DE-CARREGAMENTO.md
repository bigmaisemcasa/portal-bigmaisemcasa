# Mapa de carregamento do portal (referência 7.4.0)

Este documento explica **quando e de onde** os componentes principais são carregados. É voltado para um profissional que precisa localizar rapidamente uma alteração no portal.

Para identificação detalhada de cada guia, RPC, folha CSS e serviço, consulte o [Catálogo de módulos e fluxos](CATALOGO-DE-MODULOS-E-FLUXOS.md).

## Entrada e navegação

- **`index.html`** é a entrada principal do portal, com login, guias, janelas e atalhos.
- **`global/js/portal-supabase.js`** orquestra sessão, estado da interface, autorização e chamadas ao backend. Mantém dependências de vários scripts clássicos carregados antes dele.
- **`global/js/administracao/navegacao-central.js`** conclui a navegação das telas administrativas.
- **`global/js/pwa.js`** registra/atualiza o service worker do portal principal. Não confundir com o PWA do coletor, que possui fila própria.

### Scripts incluídos no HTML inicial (ordem)

Inventário da entrada oficial em 30/12/2026, após a revisão estrutural. São 41 referências diretas, sem duplicação literal de caminho. A ordem é um contrato de scripts clássicos: não converter para `async` ou módulo isolado sem conferir os consumidores.

| Ordem | Arquivo | Responsabilidade |
|---:|---|---|
| 1 | `global/js/mascaras.js` | Utilitários, estado ou integração compartilhada |
| 2 | `global/js/utilitarios.js` | Utilitários, estado ou integração compartilhada |
| 3 | `global/js/politica-sessao.js` | Utilitários, estado ou integração compartilhada |
| 4 | `global/js/servico-supabase.js` | Utilitários, estado ou integração compartilhada |
| 5 | `global/js/eventos-atualizacao.js` | Utilitários, estado ou integração compartilhada |
| 6 | `global/js/administracao/permissoes.js` | Administração, colaboradores, agenda ou permissões |
| 7 | `global/js/administracao/filtros.js` | Administração, colaboradores, agenda ou permissões |
| 8 | `global/js/administracao/cadastros.js` | Administração, colaboradores, agenda ou permissões |
| 9 | `global/js/administracao/regras-acesso.js` | Administração, colaboradores, agenda ou permissões |
| 10 | `global/js/administracao/formularios-acesso.js` | Administração, colaboradores, agenda ou permissões |
| 11 | `solicitacoes/regras-operacionais.js` | Solicitações e documentos |
| 12 | `solicitacoes/formularios.js` | Solicitações e documentos |
| 13 | `solicitacoes/consulta.js` | Solicitações e documentos |
| 14 | `solicitacoes/operacoes-documentos.js` | Solicitações e documentos |
| 15 | `solicitacoes/comprovantes.js` | Solicitações e documentos |
| 16 | `entregas/regras-operacionais.js` | Entregas e relatórios |
| 17 | `entregas/competencias-relatorios.js` | Entregas e relatórios |
| 18 | `solicitacoes/comunicacoes.js` | Solicitações e documentos |
| 19 | `global/js/validacoes.js` | Utilitários, estado ou integração compartilhada |
| 20 | `global/js/documentos-operacionais.js` | Utilitários, estado ou integração compartilhada |
| 21 | `global/js/administracao/funcionarios-locais.js` | Administração, colaboradores, agenda ou permissões |
| 22 | `global/js/administracao/jornadas-colaboradores.js` | Administração, colaboradores, agenda ou permissões |
| 23 | `global/js/administracao/seletor-participantes.js` | Administração, colaboradores, agenda ou permissões |
| 24 | `global/js/administracao/registros-colaboradores.js` | Administração, colaboradores, agenda ou permissões |
| 25 | `global/js/administracao/equipe-colaboradores.js` | Administração, colaboradores, agenda ou permissões |
| 26 | `global/js/administracao/agenda-real.js` | Administração, colaboradores, agenda ou permissões |
| 27 | `global/js/administracao/cargos-funcionais.js` | Administração, colaboradores, agenda ou permissões |
| 28 | `horas/integrado.js` | Calculadora integrada |
| 29 | `global/js/novidades-portal.js` | Utilitários, estado ou integração compartilhada |
| 30 | `global/js/entregas/relatorios.js` | Entregas e relatórios |
| 31 | `global/js/produtos/equivalencias.js` | Catálogo, equivalências e cestas |
| 32 | `global/js/produtos/gestao-catalogo.js` | Catálogo, equivalências e cestas |
| 33 | `global/js/dashboard/composicoes-pedido.js` | Indicadores, relatórios e gestão de grupos do Dashboard |
| 34 | `global/js/dashboard/grupos-acompanhamento.js` | Indicadores, relatórios e gestão de grupos do Dashboard |
| 35 | `global/js/dashboard/acompanhamento.js` | Indicadores, relatórios e gestão de grupos do Dashboard |
| 36 | `global/js/dashboard/rupturas.js` | Indicadores, relatórios e gestão de grupos do Dashboard |
| 37 | `global/js/dashboard/painel.js` | Indicadores, relatórios e gestão de grupos do Dashboard |
| 38 | `global/js/portal-supabase.js` | Orquestração principal |
| 39 | `global/js/ajuda-contextual.js` | Ajuda por área |
| 40 | `global/js/administracao/navegacao-central.js` | Administração, colaboradores, agenda ou permissões |
| 41 | `global/js/pwa.js` | Instalação e atualização |

### Folhas de estilo carregadas diretamente (19)

- `global/css/portal.css`
- `global/css/gestao-produtos.css`
- `global/css/ajuda-contextual.css`
- `global/css/pwa.css`
- `global/css/relatorios-entregas.css`
- `global/css/formularios-e-relatorios.css`
- `global/css/administracao.css`
- `global/css/acoes-solicitacoes.css`
- `global/css/menus-acoes.css`
- `global/css/tabelas-e-protocolos.css`
- `global/css/janelas-e-tabelas.css`
- `global/css/documentos-e-dialogos.css`
- `producao/producao.css`
- `horas/integrado.css`
- `global/css/solicitacoes-responsivo.css`
- `global/css/estrutura-modais.css`
- `global/css/foco-formularios.css`
- `global/css/conforto-visual.css`
- `global/css/dashboard.css`

A presença de um CSS nesta lista não comprova que todos os seletores sejam utilizados. Validar cascata, modais, impressão e mobile antes de qualquer retirada. A leitura não representa tráfego efetivo, que depende de cache, compressão e rede.

O Dashboard e Produtos hoje têm scripts clássicos carregados na entrada principal, embora suas consultas sejam abertas sob demanda. A migração para carregamento assíncrono exige preservar a ordem dos consumidores, a restauração de sessão e as permissões. Para gerar o inventário, execute `node scripts/auditar-estrutura.mjs --syntax`.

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
