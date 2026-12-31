# Catálogo de módulos e fluxos — guia para manutenção

**Base analisada:** código oficial sincronizado até 18/12/2026, revisto em 19/12/2026. **Objetivo:** permitir que um profissional de TI encontre rapidamente cada funcionalidade, seu código, suas integrações, os testes e os cuidados operacionais. Este catálogo descreve responsabilidades e pontos de entrada; não afirma que todos os fluxos foram testados em navegador autenticado.

## 1. Antes de abrir o código

O portal é um **frontend estático em GitHub Pages** com **Supabase** como serviço de autenticação, banco PostgreSQL, RPCs e funções Edge. O repositório de origem é **paixa-o/portal-bigmaisemcasa**; o conteúdo de **main** é sincronizado por workflow para **bigmaisemcasa/portal-bigmaisemcasa**. O domínio personalizado em implantação é https://portalbigmaisemcasa.com.br/; o endereço anterior de projeto é https://bigmaisemcasa.github.io/portal-bigmaisemcasa/. O GitHub Pages oficial publica da raiz do repositório em `main`.

Arquivos de orientação: [Manual dos usuários](MANUAL-DO-USUARIO.md) · [Mapa de carregamento](MAPA-DE-CARREGAMENTO.md) · [Arquitetura](ARQUITETURA-E-MAPA.md) · [Auditoria e prioridades](AUDITORIA-E-PLANO.md) · [Política de documentação](POLITICA-DOCUMENTACAO.md).

**Regra de referência:** conferir sempre código **e** estado do banco. Uma função ou migração versionada pode existir no repositório e no banco sem estar ativa na interface; gatilhos podem estar desabilitados. Da mesma forma, arquivos nomeados `-dev` podem ser dependências de versões publicadas. Não inferir estado operacional só pelo nome.

## 2. Entradas do sistema e responsabilidades

| URL / entrada | Finalidade | Código principal | Observações |
|---|---|---|---|
| `index.html` | Portal autenticado, tela inicial, áreas e diálogos | `global/js/portal-supabase.js`; `global/js/administracao/` | Reúne vários scripts clássicos e importações assíncronas; verificar ordem. |
| `consulta-separacao/index.html` | Consulta simplificada por número do pedido, no celular | `consulta-separacao/consulta.js`, `consulta-separacao/sw.js` | Consulta do dia, atualiza periodicamente, mostra sugestões inclusive vencidas sem avisar o separador. |
| `coletor/index.html` | Separação em coletor com fila offline | `coletor/app.mjs`, `coletor/offline.mjs`, `coletor/orientacao.mjs` | Preservar pendências; QR Code, cache e versão próprios. |
| `coletor/acougue.html` | Preparo de carnes no tablet | `coletor/app.mjs`, `producao/acougue-ui.mjs` | Compartilha entrada do app do coletor com modo de operação diferente. |
| `entregas/motorista/index.html` | Consulta individual do motorista | `entregas/motorista/motorista.js` | Permissões e interface independentes da gestão de entregas. |
| `horas/index.html` | Calculadora de horas em página própria | `horas/horas.js` | Integração com o portal em `horas/integrado.js`; diferenças de contexto. |
| `acompanhar/index.html` | Acompanhamento simplificado | `acompanhar/consulta.mjs` | Revisar endpoints de consulta antes de alterar. |
| `solicitacoes/index.html`, `entregas/index.html` | Endereços compatíveis com links antigos | Redirecionam para `index.html` | Não excluir sem mapear links/QR Codes externos. |
| `solicitacoes/devolucao/index.html`, `solicitacoes/estorno/index.html` | Entradas de compatibilidade | HTML específico | Conferir comportamento atual antes de alterar. |
| `recuperar-senha.html`, `admin/usuarios.html` | Recuperação e administração auxiliar | `global/js/recuperar-senha-nativo.js`; `admin/admin.js` | Verificar permissão e navegação. |

## 3. Portal principal: sequência de responsabilidades

**Entrada:** o usuário abre `index.html`, identifica-se, recebe contexto de acesso e abre uma guia. O componente principal altera janelas e distribui chamadas às áreas. O servidor deve confirmar permissão; ocultar um botão é apenas experiência visual.

### Núcleo e utilitários
| Arquivo | O que procurar nele |
|---|---|
| `global/js/config.js` | Versão e identificação de ambiente. |
| `global/js/portal-supabase.js` | Orquestração geral: sessão, navegação, chamadas, formulários, produção e integrações. Arquivo amplo; extrair somente blocos testáveis. |
| `global/js/servico-supabase.js`, `global/js/api.js` | Requisições e contratos de comunicação, conforme chamadas existentes. |
| `global/js/auth.js`, `global/js/sessao.js`, `global/js/politica-sessao.js` | Autenticação, restauração e expiração de sessão; verificar quais são realmente carregados por cada entrada. |
| `global/js/validacoes.js`, `global/js/mascaras.js`, `global/js/formatadores.js`, `global/js/utilitarios.js` | Regras de preenchimento, formatação e funções compartilhadas. |
| `global/js/documentos-operacionais.js` | Geração/organização de documentos da operação. |
| `global/js/eventos-atualizacao.js` | Eventos de atualização e comunicação entre componentes. |
| `global/js/novidades-portal.js` | Texto das novidades mostrado após login; atualizar quando houver mudança relevante para o usuário. |
| `global/js/pwa.js`, `sw.js`, `manifest.json` | Instalação e atualização da entrada principal; não confundir com PWA do coletor. |
| `global/js/paginacao.js`, `global/js/paginacao-dev.js` | Paginação; verificar entradas antes de consolidar. |

### Administração, colaboradores e agenda
| Arquivo | Responsabilidade funcional |
|---|---|
| `global/js/administracao/navegacao-central.js` | Navegação e atalhos da central administrativa. Existe revisão isolada no PR #9, ainda não integrada nesta linha de base. |
| `global/js/administracao/permissoes.js` | Preparação do controle de permissões das áreas administrativas. |
| `global/js/administracao/regras-acesso.js`, `formularios-acesso.js` | Regras e formulários para perfis, acessos e vínculos. |
| `global/js/administracao/cadastros.js`, `filtros.js` | Cadastro e filtros de listas administrativas. |
| `global/js/administracao/funcionarios-locais.js` | Funcionários, lojas, vínculos e situação. |
| `global/js/administracao/equipe-colaboradores.js` | Lista e ficha central de colaboradores. |
| `global/js/administracao/jornadas-colaboradores.js` | Jornadas e histórico de horários. |
| `global/js/administracao/registros-colaboradores.js` | Registros, férias, eventos funcionais e documentos da pessoa. |
| `global/js/administracao/agenda-real.js` | Calendário e eventos de agenda. |
| `global/js/administracao/cargos-funcionais.js` | Catálogo de cargos profissionais. |
| `global/js/administracao/regras-acesso.js` | Regras e composição dos acessos efetivos, sem presumir que cargo = permissão. |

**Caminho de investigação:** `index.html` (botão) → manipulador em `global/js/administracao/` ou orquestrador → RPC Supabase de usuários/colaboradores → checagem de perfil e lojas → teste específico da ação. Para agenda externa, consultar `supabase/functions/agenda-externa-sync/` e `supabase/colaboradores/agenda-externa-*.sql`; a agenda externa não deve ter edição espelhada pelo portal.

A frequência da integração é definida pelos acionadores do Google Apps Script, fora do portal. Consulte o [procedimento de operação e desempenho](agenda-externa/OPERACAO-E-DESEMPENHO.md).

### Solicitações, DEV/TRC e estorno
| Arquivo | Responsabilidade |
|---|---|
| `solicitacoes/formularios.js` | Criação e edição de solicitações, validação de modalidade/endereço e campos. |
| `solicitacoes/consulta.js` | Pesquisa de pedidos e solicitações. |
| `solicitacoes/regras-operacionais.js` | Regras de apresentação e validação operacional. |
| `solicitacoes/operacoes-documentos.js` | Ações associadas a documentos e protocolos. |
| `solicitacoes/comprovantes.js` | Comprovantes e visualização/geração associados aos estornos. |
| `solicitacoes/comunicacoes.js` | Mensagens e canais auxiliares de atendimento. |
| `solicitacoes/*-dev.js` | Arquivos históricos / auxiliares; só remover após verificar referências por página. |
| `supabase/solicitacoes/` | Scripts SQL de negócio e grants; confrontar com banco aplicado. |

**Fluxo:** pesquisa pedido → valida loja/cliente → seleciona itens → grava DEV/TRC → acompanha/edita (quando permitido) → documento → estorno vinculado e comprovante, se aplicável. **Alto risco:** gravação duplicada, alteração de endereço sem confirmação, estorno repetido e permissões de loja.

### Entregas, comissão e RH
| Arquivo | Responsabilidade |
|---|---|
| `entregas/regras-operacionais.js` | Regras dos registros de entregas. |
| `entregas/competencias-relatorios.js` | Competências e preparação de dados de relatório. |
| `global/js/entregas/relatorios.js` | Filtros, validação, consolidação e geração do Excel RH, sem chamada ao banco. |
| `entregas/motorista/motorista.js` | Consulta do motorista na entrada própria. |
| `entregas/*-dev.js` | Candidatos de auditoria de uso; manter até comprovar ausência de referências. |

**Fluxo:** lançamento → histórico por pessoa e função → consolidação do filtro/competência → PDF/Excel → revisão e fechamento. O Excel gerado pelo módulo local teve comparação binária de regressão na v7.3.4; alterações futuras exigem repetir esse teste.

## 4. Produção: entradas e cadeia de dados

| Área visível | Módulo frontend | API / banco (visão geral) | Atenção |
|---|---|---|---|
| **Separação** | `producao/departamentos-ui.mjs` | Edge `bigmais-producao` e RPC `bigmais_exp_producao_departamentos_v1` | Elegibilidade, filtro Hoje/Amanhã e designação por pedido/departamento. |
| **Designações** | `producao/departamentos-ui.mjs` | RPCs de produção e tabelas de designação | Preservar histórico e execução; nunca recalcular envio por reimportação. |
| **Mapas** | `producao/mapas-producao.mjs`, `departamentos-ui.mjs` | Itens já consultados conforme permissão | Seleção de grupo, impressão e economia de papel. |
| **Relatórios** | `producao/departamentos-ui.mjs` | Histórico de designações e execução | Datas antigas são necessárias apenas em consulta histórica. |
| **Pedidos** | `producao/painel-ui.mjs` | RPC `bigmais_exp_producao_painel_v2` | Hoje por padrão; limpar filtros volta ao dia atual, histórico sob escolha explícita. |
| **Importação** | `producao/previa-ui.mjs`, `producao/importador-csv.mjs` | Edge `bigmais-producao`, rotinas SQL de importação | Completo + Rotas; preservar revisão e não duplicar pedidos. |
| **Açougue** | `producao/acougue-gestao.mjs`, `acougue-ui.mjs`, `acougue-periodo.mjs` | RPC `bigmais_exp_acougue_v1`, tabelas de sugestões | Ordens de preparo, pendências avulsas, prazo de 2 h. Fila a cada 30 s; resumo histórico a cada 60 s ou após ações. |
| **Consulta de separação** | `consulta-separacao/consulta.js` | Edge `bigmais-consulta-separacao` → RPC `bigmais_consultar_separacao_v1` | Página pública de consulta pelo número, só hoje; não altera status. |
| **Coletor** | `coletor/app.mjs`, `offline.mjs`, `producao/coletor-ui.mjs` | RPC `bigmais_exp_producao_coletor_v1` | Fila offline e idempotência; lista ociosa a cada 60 s, reenvio com espera progressiva de 10 a 60 s em falhas consecutivas, confirmação obrigatória sem releitura redundante. |

### Atualização central e memória de sessão

`producao/cache-consultas.mjs` guarda até oito leituras autorizadas por sessão, contexto, área, período e filtros. O Admin pode compartilhar a V4 diária de Separação/Mapas; delegados conservam escopos separados. O controlador revalida acesso ao abrir e antes de reutilizar respostas em instância antiga. Importações/mutações invalidam a memória antes do envio; a validação no servidor permanece. Sem persistência, cache de gravações ou polling comercial adicional. Atualizar dados consulta a área aberta e invalida as demais. Respostas em trânsito não repovoam cache invalidado; coletor, fila do açougue e histórico de importações mantêm os próprios fluxos.

### Arquivos internos importantes da Produção
- `producao/grupos-separacao.mjs`: identificação e revisão dos grupos.
- `producao/permissoes.mjs`: regras auxiliares de exibição de acesso.
- `producao/previa-ui.mjs`: prévia / confirmação de operações e importação.
- `producao/producao.css`: apresentação das áreas de Produção.
- `supabase/functions/bigmais-producao/index.ts`, `handler.mjs` e `importador-csv.mjs`: ponto de entrada, despacho e leitura de arquivos na API.
- `supabase/producao/*.sql`: migrações, otimizações, histórico e reversões; nunca executar todo o diretório por ordem alfabética.

### Limitação de datas em vigor
1. A interface operacional oferece **Hoje** como padrão; **Amanhã** é explícito.
2. As principais RPCs de itens consultam pedidos previstos para **hoje e amanhã no servidor** e preservam itens vinculados a designações anteriores. A interface filtra a data selecionada sobre esse conjunto autorizado.
3. As guias de designações/relatórios permitem consultar períodos anteriores; essa necessidade histórica não autoriza voltar a carregar pedidos comerciais antigos não designados como rotina operacional.
4. O painel **Pedidos** usa data inicial/final de Hoje na entrada. O botão **Limpar filtros** deve restaurar Hoje, não consultar o histórico inteiro sem intenção. O usuário ainda pode selecionar uma data específica manualmente.
5. O filtro deve ser validado na RPC; um filtro exclusivamente no navegador não resolve sobrecarga do servidor.

**Evolução opcional e de maior risco:** parametrizar a RPC operacional para retornar **somente hoje** quando Amanhã não foi escolhido. Hoje a RPC reúne hoje+amanhã antes de filtrar a apresentação; reduzir mais exige contrato explícito, teste de troca de data e garantia de leitura de designações anteriores. Não fazer por alteração cosmética do frontend.

### Designações e mudanças do pedido
- O banco contém tabelas de itens designados, snapshots de envio, cabeçalhos e controle de pedidos retirados.
- Registros anteriores e posteriores às alterações de imutabilidade têm garantias diferentes: verificar quais designações de fato possuem snapshot.
- Rotinas com o sufixo `v740` podem existir mesmo quando parte dos gatilhos de 7.4.0 está desabilitada ou o frontend de candidato não foi integrado. **Nunca deduzir publicação pelo nome da função**.
- O pedido cancelado é exceção operacional; preservar baixas físicas e conferir fila offline antes de qualquer retirada.
- Sugestões com duas horas e consulta simplificada são fluxos distintos: a gestão recebe o resultado do prazo; o separador pode continuar visualizando a identificação da sugestão sem aviso de vencimento.

## 5. CSS e interfaces: onde procurar

**Folhas diretamente carregadas no portal principal:** `global/css/portal.css`, `pwa.css`, `relatorios-entregas.css`, `formularios-e-relatorios.css`, `administracao.css`, `acoes-solicitacoes.css`, `menus-acoes.css`, `tabelas-e-protocolos.css`, `janelas-e-tabelas.css`, `documentos-e-dialogos.css`, `solicitacoes-responsivo.css`, `estrutura-modais.css`, `foco-formularios.css`, `conforto-visual.css`, além de `producao/producao.css` e `horas/integrado.css`.

**Outras entradas** carregam arquivos como `global/css/variaveis.css`, `base.css`, `layout.css`, `componentes.css`, `identidade-visual.css`, `paineis.css`, `coletor/estilo.css`, `coletor/acougue.css`, `entregas/motorista/estilo.css` e `horas/estilo.css`.

**Candidatos à análise, sem autorização para exclusão:** folhas nomeadas `*-dev*.css`, `revisao-dev*.css`, `fidelidade-dev*.css`, `relatorios-original-dev*.css` e similares, além de scripts auxiliares antigos. A existência de seletores iguais não basta para considerar duplicidade: podem representar responsividade, estados, ordem de precedência ou versões legadas. Validar por entrada, dispositivo e impressão.

## 6. Atualização do aplicativo e cache

Há **service workers separados**:
- `sw.js` para o portal principal, com navegação sem cache persistente de conteúdo comercial;
- `coletor/sw.js` para o coletor/tablet, mantendo arquivos estáticos próprios e sem cache de API;
- `consulta-separacao/sw.js` para a consulta pública;
- rotinas próprias em páginas secundárias quando presentes.

As consultas de API não devem ser armazenadas como se fossem dados permanentes. Ao mudar um módulo, avaliar seu `?v=...` no HTML ou no importador. **Nunca apagar o armazenamento do coletor para corrigir um cache sem antes confirmar a sincronização de pendências.** O número de versão do coletor pode diferir do portal; não alinhar só por aparência.

## 7. Testes, publicação e rastreabilidade

| Local | Por que existe |
|---|---|
| `tests/producao-periodo-operacional.test.mjs` | Janela de datas, histórico e interface da Produção. |
| `tests/producao-painel-filtros-hoje.test.mjs` | Hoje no painel Pedidos, Limpar filtros e documentação operacional. |
| `tests/producao-designacao-pedidos.test.mjs` | Regras de designação por pedido. |
| `tests/acougue-integracao-v730.test.mjs` | Integração de açougue e tablet. |
| `tests/acougue-desempenho-dev.test.mjs` | Frequência de histórico, virada de dia, falhas e conciliação. |
| `tests/consulta-separacao-parcial.test.mjs` | PARCIAL apenas UN e exibição de sugestões. |
| `tests/entregas-relatorios-*.test.mjs` | Integridade dos cálculos e arquivos do RH. |
| `tests/solicitacoes-edicao-endereco.test.mjs` | Edição de DEV/TRC e confirmação. |
| `tests/portal-evento-proprio-v732.test.mjs` | Evento e permissão. |
| `tests/estorno-comprovante.test.mjs` | Confirmação e comprovante de estorno. |
| `.github/workflows/validar-janela-producao.yml` | Verificação de sintaxe e regressões da Produção em PR/main. |
| `.github/workflows/validar-documentacao-funcional.yml` | Exige atualizar manual quando um PR apresenta nova funcionalidade. |
| `.github/workflows/atualizar-versao.yml` | Confere versão e configuração do pacote oficial. |
| `.github/workflows/sync-bigmais.yml` | Sincroniza o main da origem para o repositório oficial e injeta `CNAME` no commit do espelho. O domínio **não** deve ser associado ao Pages do repositório pessoal. |

**Antes de publicar qualquer mudança:**
1. Verifique as branches e PRs pendentes para não sobrepor trabalhos, especialmente o candidato de designações 7.4.0 e a revisão de navegação administrativa.
2. Identifique o botão e a entrada HTML; procure o manipulador, RPC e SQL aplicado. Relacione entradas independentes e perfis afetados.
3. Anote o comportamento anterior e o esperado; inclua testes automáticos e matriz de autorização/loja.
4. Não execute migração SQL antiga sem comparar assinaturas, dependências, migrações e gatilhos atuais.
5. Atualize **manual de uso** se houver mudança perceptível ao colaborador; atualize mapa técnico, changelog e novidades quando apropriado.
6. Confirme CI, publicação da origem, sincronização e GitHub Pages oficial. Só depois anuncie como ativo.
7. Quando a área for coletor, tablet, impressão, estorno ou designação, inclua verificação em equipamento/perfil real, não apenas testes de código.

## 8. Padrão para código novo

Cada nova funcionalidade deve indicar: **(a)** objetivo e usuário; **(b)** arquivo de entrada e handler; **(c)** operação de API/RPC; **(d)** regras de autorização e loja; **(e)** efeitos em dados; **(f)** comportamento diante de erro/repetição/offline; **(g)** testes; **(h)** instrução de uso no manual; **(i)** como reverter. Funções puras podem ser extraídas do orquestrador gradualmente, com contrato e testes, mas não reunir refatoração ampla com correção emergencial de Produção.

**Não remover nem renomear arquivos enquanto existirem referências em páginas auxiliares, QR Codes, service workers, URLs salvas ou caches instalados.** Priorizar clareza sem comprometer a operação.


### Domínio personalizado — preservação no espelho (19/12/2026)

O repositório oficial `bigmaisemcasa/portal-bigmaisemcasa` usa `portalbigmaisemcasa.com.br`. O workflow de sincronização força o destino `main`; por isso, após o checkout da origem, ele **cria e comita o arquivo `CNAME` somente no checkout transitório**, antes do push ao repositório oficial. O `main` pessoal não ganha o arquivo e evita reivindicar o mesmo domínio em um possível site Pages pessoal. O SHA do espelho será diferente do SHA de origem devido ao commit sintético de configuração; conferir por conteúdo e ancestralidade, não por igualdade de SHA. Não criar outro `CNAME` em `paixa-o/portal-bigmaisemcasa` sem avaliar Pages na origem.

DNS Registro.br: quatro registros A `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` no ápice e `www` CNAME para `bigmaisemcasa.github.io`. Em GitHub Settings > Pages confirmar DNS, certificado e **Enforce HTTPS** antes de divulgar. Verificar `/recuperar-senha.html`, primeiro acesso, link individual `/acompanhar/#...`, PWA, coletor/tablet, QR Codes, e configuração de redirecionamento permitida no Supabase Auth. Nenhum token deve ser incluído em links de teste ou na documentação.

### Acompanhamento público no novo domínio

A Edge Function `bigmais-consulta-cliente` valida rigidamente o cabeçalho `Origin`. A origem `https://portalbigmaisemcasa.com.br` foi acrescentada à lista explícita, preservando `https://bigmaisemcasa.github.io` e `https://paixa-o.github.io`, sem liberar `*` ou outros domínios. Os arquivos versionados da função são `supabase/functions/bigmais-consulta-cliente/index.ts` e `handler.mjs`; o teste de regressão `tests/consulta-cliente-dominio.test.mjs` confere os preflights. Para atualizar produção, efetuar deploy manual com os dois arquivos, mantendo `verify_jwt=false`, conforme a versão original, pois o acesso é público por código individual/protocolo, com validações e limites no backend. O frontend de `/acompanhar/` chama esta função via POST; sua liberação CORS é independente da configuração DNS e de HTTPS do Pages. Para troca de domínio, conferir a configuração **Auth > URL Configuration > Redirect URLs** para recuperar senha/primeiro acesso.

### Outras Edge Functions afetadas pelo domínio personalizado

Na inspeção do Supabase em 19/12/2026, as funções `bigmais-consulta-separacao`, `bigmais-autenticacao`, `bigmais-recuperacao`, `bigmais-portal`, `bigmais-primeiro-acesso` e `bigmais-producao` tinham allowlists limitadas aos domínios GitHub. Para garantir uso do domínio próprio, a origem `https://portalbigmaisemcasa.com.br` foi acrescentada explicitamente, sem remover origens anteriores. As funções de recuperação e primeiro acesso também precisaram aceitar o callback exato `https://portalbigmaisemcasa.com.br/recuperar-senha.html`. Os arquivos estão em `supabase/functions/<slug>/` e o teste `tests/supabase-origens-dominio.test.mjs` verifica essas regras. Para qualquer deploy, comparar o código com a versão **ativa** e preservar os valores `verify_jwt`: `true` para `bigmais-portal` e `bigmais-producao`; `false` para as quatro funções públicas específicas. Não relaxar a validação de origem para `*`.

### Redirecionamento exato para primeiro acesso e recuperação (19/12/2026)

As Edge Functions `bigmais-recuperacao` e `bigmais-primeiro-acesso` utilizam o `Origin` já validado na allowlist para selecionar o callback `https://portalbigmaisemcasa.com.br/recuperar-senha.html` quando a requisição vem do domínio personalizado. Para origens antigas permanecem os fluxos anteriores baseados no segredo `BIGMAIS_RECUPERACAO_URL`; a homologação local autorizada continua prioritária. Essa mudança não concede novas permissões nem altera tokens, códigos de uso único ou credenciais. O Supabase Auth também precisa ter a **Redirect URL exata** autorizada em Authentication > URL Configuration, sob gerenciamento no Dashboard; o conector atual não oferece operação para consultar ou editar essa configuração. Não consumir códigos de ativação para testar enquanto a allowlist do Supabase Auth não estiver confirmada. Testes de regresão estão em `tests/retorno-dominio-auth.test.mjs`.

### Rotas oficiais, links, QR Codes e instalação independente (19/12/2026)

- **Entrada principal:** `index.html`, `manifest.json`, `sw.js` e `global/js/pwa.js`. Aparece como **Portal Bigmais em Casa**.
- **Coletor:** `coletor/index.html` e `coletor/acougue.html` utilizam `coletor/app.mjs`; `coletor/sw.js` versiona o cache **somente de arquivos estáticos**. O primeiro acesso exige uma URL de retorno em lista explícita em `coletor/app.mjs`; manter sincronizada com `global/js/portal-supabase.js` e as funções `bigmais-primeiro-acesso` e `bigmais-recuperacao`. O QR Code oficial está em `coletor/acesso-qr.svg` e é mostrado no diálogo do `index.html`.
- **Consulta simplificada:** `consulta-separacao/index.html`, `consulta.js`, `manifest.json`, `sw.js` e `acesso-qr.svg` são independentes do aplicativo principal. O campo de compartilhamento e o QR Code apontam ao domínio próprio. O SW só usa rede para consultas e não armazena resultados de clientes.
- **Compatibilidade:** endereços `github.io` existentes não devem ser removidos abruptamente. Usar `portalbigmaisemcasa.com.br` em novos compartilhamentos. **Ao alterar domínio, URL de primeiro acesso ou QR Code**, revisar estes arquivos, o manifesto, a URL de retorno no Supabase Auth, o cache de cada PWA e os testes de navegação. Nunca limpar o banco local de pendências do coletor durante atualização.
- **Regressão:** `tests/rotas-publicas-dominio.test.mjs`, `tests/acougue-integracao-v730.test.mjs`, `tests/consulta-separacao-parcial.test.mjs` e workflow `validar-dominio-pages.yml`.

### Diagnóstico de leitura diária da Produção — manutenção

Documento de decisão: [Otimização da janela](PRODUCAO-OTIMIZACAO-JANELA.md). Script seguro: `supabase/producao/diagnostico-janelas-dia-v1.sql` (somente `SELECT`, sem objetos novos). Serve para contagem de itens comerciais Hoje/Amanhã e vínculos históricos ainda marcados como ativos. Em 19/12/2026, **913** vínculos históricos ainda participariam da consulta, embora não houvesse pedidos comerciais do dia ou do seguinte; **896** desses vínculos tinham `finalizado_em` na designação. `situacao` e `ativo` não devem ser interpretados isoladamente como execução pendente. Somente uma RPC de leitura separada da histórica pode reduzir isso sem risco; medir e validar permissões antes.

### Consulta operacional v3 — procedimento para TI

Candidata em `supabase/producao/candidata-consulta-operacional-v3.sql` (somente nova função; mantém v2 intacta). Teste de contrato em `supabase/producao/testar-consulta-operacional-v3.sql`, teste JS em `tests/producao-rpc-shadow-v3.test.mjs` e script de reversão em `supabase/producao/reverter-consulta-operacional-v3.sql`. A nova assinatura tem `p_periodo` e rejeita qualquer área diferente de Separação/Mapas. O pré-filtro ocorre antes da projeção, selecionando um dia exato mais itens de designações não finalizadas; histórico permanece na v2. **Ainda não há ligação da v3 no Edge nem na interface**. Ver runbook e comparativo em [otimização de janela](PRODUCAO-OTIMIZACAO-JANELA.md).

**Histórico da candidata v3 (19/12/2026):** instalada inicialmente em modo sombra no Supabase sob migração `20261219154235_producao_consulta_operacional_shadow_v3_20261219`, quando ainda não recebia chamadas da Edge ou da interface. Depois disso foi integrada somente para leitura operacional delegada, conforme a seção de roteamento abaixo. Confirmei na inspeção que a v2 não foi modificada. Os testes agregados Admin/delegado e grants passaram; consulta Hoje em amostra de 19/12 retornou 913 itens (v2) e 17 itens (v3), com `pg_column_size` de 2.271.424 bytes e 27.152 bytes respectivamente. Esses valores não representam latência. Para integrar, consultar seção 8 do [roteiro da janela](PRODUCAO-OTIMIZACAO-JANELA.md), incluindo as trocas de abas e permissões.

### Roteamento da v3 por perfil — 19/12/2026

`global/js/portal-supabase.js` decide `consultaV3Delegada` quando o usuário não é Admin e acessa a aba `departamentos` ou `mapas`. O módulo `producao/departamentos-ui.mjs` recebe `consultaOperacionalV3=true`, restaura o dia antes da consulta e atualiza a resposta do servidor ao trocar Hoje/Amanhã. A função `bigmais-producao` encaminha `consulta_operacional_v3` à RPC protegida `bigmais_exp_producao_consulta_operacional_v3`. Para `designacoes`/`relatorio`, o delegado ainda usa `consulta_area_v2`; Admin permanece no controlador v1. A publicação muda somente leitura operacional de usuários delegados; todas as mutações continuam no fluxo anterior. O teste está em `tests/producao-v3-integracao-delegada.test.mjs`. Consulte as seções 7–9 do [roteiro de Produção](PRODUCAO-OTIMIZACAO-JANELA.md).


### Candidata somente leitura para Admin — consulta v4 (19/12/2026)

Para manter dados administrativos indisponíveis na v3, a função `bigmais_exp_producao_admin_operacional_v4` é gerada a partir **apenas da listagem** `bigmais_exp_producao_departamentos_v1('listar')`, com hash de origem obrigatório e sem ramos de mutação. Deve retornar os mesmos metadados, diagnósticos, colaboradores, designações e habilitações, mas carregando apenas itens comerciais da data selecionada e vínculos ainda não finalizados. SQL e regressões em `supabase/producao/candidata-consulta-admin-operacional-v4.sql` e `tests/producao-admin-consulta-v4.test.mjs`. **Não trocar `bigmais_exp_producao_departamentos_v1` por v4 nos endpoints de mutação.** A candidata não está conectada à Edge ou ao frontend. Veja [otimização de janela](PRODUCAO-OTIMIZACAO-JANELA.md), seção 10.

### Admin v4 ligada à operação com fallback seguro — 19/12/2026

`supabase/functions/bigmais-producao/handler.mjs` aceita `consulta_admin_operacional_v4` apenas para leitura por período Hoje/Amanhã e retorna `itens`, `designacoes`, `habilitacoes`, `colaboradores` e `diagnostico` completos. `global/js/portal-supabase.js` escolhe a v4 quando Admin abre Separação/Mapas, usando o módulo UI diário já existente. Se a v4 falhar, o backend antigo é consultado com `{op:'departamentos',dados:{}}`, sem repassar `periodo` à v1 (que rejeita dados extras). Ao migrar entre abas operacionais e históricas, a instância é recriada e a consulta integral volta ao fluxo v1. **Não utilizar v4 para mutação ou histórico.** Contrato e rollback documentados na [seção 11](PRODUCAO-OTIMIZACAO-JANELA.md). Testes de endpoint Admin em `tests/producao-admin-v4-integracao.test.mjs`.
