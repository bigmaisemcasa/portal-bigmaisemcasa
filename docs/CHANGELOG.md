# Histórico de mudanças documentadas

## 01/01/2027 — Candidata de homologação de Pendências e Apps
- Central e configuração de WhatsApp, importação da extensão 0.5, links recuperáveis, respostas e conferência, consulta independente limitada. Padronização dos botões. Isolamento dos aplicativos instaláveis, sem apagar fila offline. Migração de produção independente e reversão versionada.

## 01/01/2027 — Projeção V3 e carregamento seletivo
- Consulta operacional V3 agrega somente os campos efetivamente enviados, evitando designações descartadas e dupla serialização.
- Produtos e Dashboard carregam sete scripts clássicos na primeira abertura autorizada; preservei ordem, permissões, invalidação de navegação e tentativa após falha. CSS e PWA independentes inalterados.

## 01/01/2027 — Consumo de recursos e produtos pendentes
- Consulta de snapshots por chave existente e elegibilidade por designação; produtos pendentes normalizados por SKU distinto antes de ordenar.
- Tablet: fila vazia confirmada a cada 60 s; trabalho e pendências a cada 30 s; totais históricos a cada 180 s, sem atrasar confirmação manual ou de preparo. Manual e ajuda atualizados.
- Testes de cache verificam coerência entre entradas, módulos e service worker, sem fixar versão obsoleta.

## 31/12/2026 — Projeção única da consulta V2
- Redução de processamento JSON e agregação de designações apenas quando necessária. Contrato e permissões preservados; migração e reversão protegidas por hash. Sem alteração de dados, interface ou coletor.

## 31/12/2026 — Controle de repetição no tablet do açougue
- Recusas de encerramento com fila inalterada aguardam 120 segundos antes de nova tentativa automática. Alteração relevante ou Atualizar permitem tentar novamente. A fila continua consultada a cada 30 segundos; o servidor continua confirmando cada encerramento. Histórico informativo não é forçado por recusas. Cache estático versionado, IndexedDB e contratos RPC preservados. Manual e ajuda contextual revisados.

## 31/12/2026 — Atualização central da Produção
- Botão único e horário de consulta; reaproveitamento limitado a leituras autorizadas da sessão e descarte por atualização explícita, escopo, data, revisão de importação ou gravação. Sem alterações no Supabase ou nos apps instalados. Filas críticas e revalidação de gravações mantidas. Manual e catálogo revisados; PDF necessita regeneração.

## 30/12/2026 — Relatório integral de rupturas
- Retirado o limite de dez SKUs por departamento no relatório e na prévia. Paginação automática, cabeçalhos repetidos, posição contínua e conferência dos totais. Critérios de ruptura, exclusões, período, escopo e estoque C5 preservados.
- RPC v3 retorna todos os SKUs; v2 mantém o contrato anterior para páginas já abertas, compartilhando a mesma implementação. Não altera pedidos nem faturamento.

## 30/12/2026 — Previsão diária de pedidos elegíveis
- Considera pagamento PAGO ou POS com AGUARDANDO_PAGAMENTO, status habilitado para separação ou etapa posterior, data prevista e lojas autorizadas. Exclui análise, cancelamento e pagamentos on-line pendentes.
- Preservados fechamento e indicadores fiscais, permissões e escopo. Manuais, PDFs e ajuda contextual atualizados. Migração e reversão em supabase/producao/.


## 30/12/2026 — Importação de pedidos
- Reaproveitamento local de leitura e hashes do par de CSVs, mantendo validação de sessão, revisão, normalização e prova remota.
- Resolução de catálogo por SKU distinto, com equivalência transacional testada no DEV e reversão protegida por hash.
- Agenda externa mantida na configuração atual por decisão do responsável.

## 30/12/2026 — Consultas operacionais de Produção
- V3 e V4 com pré-filtro por união distinta de IDs, homologado por igualdade integral de respostas e aplicado nos dois bancos. V2 e histórico preservados.
- Reaproveitamento da consulta da mesma aba e dia confirmado; atualização explícita, troca de período e revalidação de gravação preservadas.
- Manual PDF, ajuda contextual, testes, migração e reversão atualizados.

## 30/12/2026 — Otimizações validadas do Açougue e revisão estrutural
- Fila e sugestões a cada 20 segundos; resumo histórico a cada 60 segundos ou após ações e atualização manual.
- Tablet sincroniza a fila convencional somente se houver pendências; armazenamento oficial e conciliação preservados.
- Padronização de dependências e cache; mensagens do Dashboard reorganizadas sem mudança de cálculo; manual PDF, ajuda e auditoria atualizados.
- Agenda externa: diagnóstico registrado; acionadores Google ainda exigem ativação na conta institucional. Sem alteração de banco ou Edge Functions.

## 29/12/2026 — Revisão integral da documentação de 7.4.0
- Manual operacional reorganizado em 18 capítulos, com Produtos, Coletor, permissões e Dashboard integrados aos assuntos correspondentes.
- Manual técnico de cálculos consolidado em 13 capítulos, com bases de datas, conciliação, cestas, abertura, fechamento, turnos e rupturas.
- PDFs regenerados a partir do Markdown, com capa, índice paginado, cabeçalho e rodapé comuns; versão HTML atualizada.
- Revisão exclusivamente documental e de seus mecanismos de geração e distribuição; nenhuma regra operacional, SQL ou rotina de dados modificada.

## Capacidade de etiquetas Argox com até 20 itens — DEV, 21/12/2026
- Impressão Argox passa a escolher o perfil de fonte e espaçamento pela **altura real renderizada no navegador**, em vez de estimar apenas o comprimento das descrições.
- Testes de perfis com fonte entre 10,5 e 9 pt para cestas maiores, reduzindo margens/espaçamentos sem reduzir abaixo de 9 pt; cestas com **20 itens + capa-fardo** podem caber conforme as descrições de cada produto.
- Cabeçalho e resumo mais concisos. A coluna SKU fica mais estreita na composição genérica sem marcas, disponibilizando maior largura para os nomes. Itens com marca conservam coluna SKU completa.
- O último elemento da etiqueta, incluindo observação da capa-fardo, precisa caber dentro das margens medidas; quando não couber, a Argox é bloqueada com orientação para imprimir em A4 ou ajustar descrições. Não há truncamento silencioso.
- O formato, fontes térmicas monocromáticas, uma página por cesta, composição A4 e quantidades permanecem preservados.
- Conferência visual de estresse realizada no Chromium com nomes reais do catálogo, sem criar produtos/cestas de teste ou alterar dados. Homologação física na Argox ainda obrigatória.

## Argox monocromática sem fundo cinza — DEV, 21/12/2026
- Etiquetas de cestas passam a gerar **marcação própria em linhas**, independente da tabela HTML do portal; isso elimina a herança de zebra, cores, sombras e cabeçalhos duplicados observada na impressão física.
- Impressão térmica definida exclusivamente como **preto (#000) sobre branco (#fff)**, removendo gradientes, transparências, filtros, pseudoelementos e efeitos de impressão na composição Argox. Quantidades, SKU, produtos e embalagem permanecem presentes.
- Separadores e rótulos pretos, sem blocos cinza. O modo A4 permanece com sua tabela e todas as regras de lote anteriores.
- Documentação sincronizada no manual Markdown/PDF, ajuda contextual e novidades; nenhum dado do banco, cesta ou pedido foi alterado.
- A correção da apresentação não substitui a configuração física do driver, densidade e limpeza do cabeçote da impressora.

## Etiquetas de balança para produtos por unidade — DEV, 21/12/2026
- O coletor reconhece EAN-13 de balança válido com prefixo `2` e EAN curto para itens designados como **UN**, além de **KG**, somente quando a identificação é inequívoca e o modo real está ativo.
- As consultas de sugestão do backend experimental foram alinhadas (RPC atual e rota legada) com a interface, inclusive leitura offline do catálogo previamente consultado.
- Em **UN**, não usa peso ou preço codificado no campo variável: exige quantidade inteira efetivamente separada; em **KG**, solicita peso líquido real. O botão de quantidade integral permanece disponível para UN.
- Código inválido, sem vínculo ou que identifique mais de um produto não gera baixa automática. Permanecem prioritários SKU/EAN exatos, autenticação, designações independentes e regras existentes.
- O cache do PWA foi versionado para atualizar coletor e app de açougue instalados; nenhuma tabela, pedido, designação ou produto foi alterado.
- Manual Markdown/PDF, ajuda contextual e novidades atualizados para o desenvolvimento.

## Legibilidade das etiquetas Argox — desenvolvimento, 21/12/2026
- Corrigido o risco de **redução dupla**: a saída Argox já utiliza página personalizada de 104,1 × 152,4 mm e agora orienta imprimir **uma página por folha**, **100%**, sem margens (somente se a mídia física tiver essas dimensões).
- Tipografia Argox ampliada (mínimo de 9,5 pt) e cor preta, cabeçalho e SKU reforçados, divisórias com contraste; não gera imagens rasterizadas nem depende de screenshots.
- Composição extensa: estimativa de ocupação impede impressão potencialmente truncada ou ilegível, com orientação para usar A4 em vez de reduzir a fonte.
- A4 permanece com uma folha para o lote, sem alteração em quantidades, SKUs, composições ou dados. Estilos alterados apenas no modo Argox.
- Manual Markdown, ajuda contextual, PDF e novidades alinhados com novo procedimento de teste de impressão física. Ajustes de velocidade, densidade e limpeza continuam no driver/impressora e exigem conferência prática.

## Campo de peso com vírgula móvel nas cestas — DEV, 21/12/2026
- **Produtos > Cestas e etiquetas:** campo de peso unitário passa a reutilizar o formatador de quantidade de **Devolução/Troca** já existente, deslocando a vírgula conforme são digitados números: 1 → 0,001 kg; 12 → 0,012 kg; 150 → 0,150 kg; 1500 → 1,500 kg.
- O peso individual, o total de cada produto e o peso da cesta são recalculados durante a digitação; o formato no banco continua em quilogramas com três casas decimais.
- Não altera a tela de Devolução/Troca, seus contratos ou quantidades por unidade; não altera dados do banco.
- Ajuda contextual, manual Markdown, manual PDF e novidades sincronizados com o comportamento novo; somente desenvolvimento.

## Gestão de cadastro de produtos — DEV, 20/12/2026
- Removido o aviso explicativo sobre duas páginas por folha da área de impressão Argox; as opções de impressão e a orientação no manual permanecem.
- No cadastro individual, os botões **+ Novo departamento** e **Cadastrar produto** agora aparecem na mesma linha, com adaptação a telas menores.
- Produtos > Consultar: nova coluna **Ações** para administradores com **Editar** e **Excluir**. A ficha é aberta dentro do painel, com SKU somente para leitura, EAN, descrição, Unidade/Kg e departamento.
- Edição protegida por snapshot original (evita sobrescrever alterações de outra sessão), validação de dados e de EAN duplicado, sem mudar SKU nem ID.
- Exclusão definitiva somente quando não houver vínculos conhecidos com pedidos, cestas, açougue ou grupos de produção. Digitar o SKU exato e confirmar são obrigatórios. O banco mantém as proteções por chaves estrangeiras.
- Alterações e exclusões registradas em tabela experimental de auditoria com controles de acesso e RLS; apenas administradores autorizados podem usar as novas RPCs.
- Manual Markdown, ajuda contextual, novidades e manual PDF (18 páginas) atualizados. Nenhum produto real foi modificado no desenvolvimento durante a implementação.

## Peso em gramas, seleção de unidades e departamentos — DEV, 20/12/2026
- O editor de peso das cestas interpreta a digitação apenas com algarismos como gramas: **150 → 0,150 kg**, 1000 → 1,000 kg. A digitação com separador continua aceita (ex.: 1,500). O cálculo é convertido para quilogramas e continua respeitando três casas decimais.
- O cadastro individual de produtos agora usa seleção **Unidade** e **Kg**, preservando no banco as categorias **UNIDADE** e **PESO**. A importação CSV aceita esses códigos e seus rótulos correspondentes, sem criar uma terceira unidade.
- Departamentos deixam de depender de texto livre na tela: o administrador escolhe entre valores do cadastro real ou cria um novo pela própria página. O novo departamento é registrado em tabela experimental protegida e aparece nos filtros mesmo sem produtos, sem alterar os produtos legados.
- Manual Markdown e PDF sincronizados; PDF integral revisado em tabelas, hierarquia, quebra de páginas, exemplos e terminologia, incluindo ilustração da máscara de peso e do formulário de cadastro.
- Supabase e GitHub alterados apenas em desenvolvimento, sem dados fictícios. Testes físicos e testes reais com login permanecem necessários.

## Refinamento do manual, A4 e cestas — desenvolvimento, 20/12/2026
- Manual completo em PDF reconstruído com tabelas verdadeiras em colunas, células quebrando linhas, cabeçalhos e paginação legível; a seção de erros comuns deixa de aparecer como texto separado por barras.
- A4 representa um lote de N cestas em **uma folha**: informa total de cestas, volumes e peso do lote; mostra quantidades por cesta e totais multiplicados. Argox continua uma página lógica por cesta.
- Impressão genérica deixa SKU em branco; nenhum traço é colocado na coluna quando não existe código.
- A linha **Capa Fardo** é mantida como embalagem para montagem, mas excluída da contagem de itens diferentes e volumes na tela, nos alertas e nas impressões. O cadastro original permanece intacto.
- Campos de peso: clique seleciona o valor, digitação decimal com vírgula sem máscara automática, até três casas decimais, alinhamento numérico e peso zero com placeholder.
- Na tela inicial, o botão Ajuda / Manual adota o mesmo acabamento neutro dos botões Novidades e Meu perfil; módulos de cabeçalho vermelho conservam estilo próprio.
- Alterações apenas no DEV; testes de impressão e uso real da Argox ainda devem ser conferidos no equipamento.

## Ajustes de impressão, participantes e manual PDF — DEV, 20/12/2026
- Etiquetas: saída compacta na Argox em páginas de referência 104,1 × 152,4 mm, com orientação de duas páginas por folha no driver. A4 abre somente o diálogo de impressão, sem nova guia.
- Impressão com composição genérica sem marca **ou** com SKUs comerciais conferidos, em ordem alfabética. Os SKUs comerciais continuam temporários e não são registrados na composição.
- Cadastro: EAN numérico preservando zeros iniciais, quantidade e volumes inteiros, peso individual em kg com três casas decimais e alerta quando quantidade/volumes não corresponderem à descrição nominal da cesta.
- Agenda: seleção compacta e pesquisável de participantes (até 30), também durante a criação do evento. Gravação de novo evento e participantes em transação única com regras existentes de loja/permissão.
- Colaboradores > Agenda agora também abre Detalhes, preservando a edição autorizada.
- Produtos: removido segundo botão de ajuda; resta o Ajuda/Manual do cabeçalho.
- Manual: arquivo PDF completo com 15 páginas e cinco ilustrações vetoriais de exemplo, servido no portal. Conteúdo-fonte segue documentado em Markdown no GitHub; PDF incluído na publicação por lista explícita de arquivos.
- Nenhuma alteração no portal oficial. Validação física Argox e homologação de criação de eventos com usuários reais permanecem necessárias.

## Correções de Produtos, filtros, Argox e Manual — DEV, 20/12/2026
- Busca de produtos por nome, SKU ou EAN, filtros reais de departamento e unidade, ordenação alfabética por descrição e paginação de 25 registros na nova RPC v2 do Supabase experimental.
- Busca de cestas por nome ou SKU com seleção explícita do produto composto; sem confundir produtos comuns com cestas e sem criar registros de exemplo.
- Correção da requisição inválida que produzia HTTP 400 quando o modo SKU/EAN/descrição estava selecionado sem termo; mensagens mais específicas para erros de validação.
- Impressão de Argox com uma página por cesta, apresentando em cada etiqueta o modelo da cesta, quantidade, SKU e descrição dos itens em ordem alfabética. Marcas continuam somente na memória durante a impressão.
- Campo de quantidade de etiquetas compacto, filtros responsivos e Ajuda/Manual com contraste adequado tanto no cabeçalho branco inicial quanto no vermelho dos módulos.
- Manual interno e documento do GitHub atualizados; nenhuma alteração no banco oficial ou portal ativo. Tamanho final da mídia Argox ainda deve ser testado no equipamento físico.

## Ajuste de navegação de Produtos — desenvolvimento, 20/12/2026
- Substituído o modal independente de Produtos por um painel nativo do portal, no mesmo padrão de Agenda, Produção e Colaboradores.
- A área mantém as abas Consultar, Cadastrar/importar e Cestas e etiquetas. O cartão da tela inicial e a navegação superior abrem o mesmo painel; ← Início retorna à tela principal.
- Preservados os contratos do banco experimental, as autorizações já existentes, a consulta paginada, as composições genéricas e a impressão A4/Argox. Nenhuma migração ou alteração de produto, cesta ou pedido.
- O link de impressão de volumes enviado pela operação é uma referência de modelo; a etiqueta de cesta continua sem informações pessoais de clientes. O formato físico da mídia Argox segue pendente de confirmação no equipamento.
- Documentação, ajuda contextual, cache e testes de regressão da navegação atualizados. Somente DEV; nada alterado no portal oficial.

## Publicação para testes reais no desenvolvimento — 20/12/2026 (não publicada no oficial)
- Janela **Produtos**, com catálogo paginado, cadastro individual e importação CSV com conferência prévia. Inclusões restritas à autorização administrativa; os registros anteriores não são sobrescritos.
- Cestas com composição genérica sem marcas, quantidades, peso individual, volumes, totais e versionamento isolado do sistema de pedidos.
- A4 genérico ou com SKUs conferidos e etiquetas Argox ordenadas alfabeticamente, em quantidade equivalente ao número de cestas. Formato Argox inicial sujeito à definição da mídia.
- Agenda com detalhes e associação de participantes adicionais ao evento, preservando o responsável principal e regras atuais de autorização e edição.
- Classificação de férias e folgas por proximidade, quebra de textos longos no histórico de jornadas e nas tabelas.
- Ajuda contextual sob demanda e novidades específicas por página; entradas independentes ampliadas no acesso rápido.
- Migrações aplicadas SOMENTE em Supabase DEV (lnvasplogizmwksncqhs): catalogo_cestas_v1_dev_20261220 e agenda_participantes_v1_dev_20261220.
- Sem criação de produtos, cestas ou eventos fictícios; sem edição de pedidos, designações e registros existentes. GitHub oficial e Supabase oficial inalterados.
- **Publicado no DEV:** a candidata foi integrada à branch publicada `develop-v5.0.8` e validada pelo GitHub Pages com sucesso. PR #7 mesclado. Testes estáticos e CI aprovados; permanecem pendentes testes práticos em contas autorizadas, celulares e impressora Argox. Nada foi promovido ao portal oficial.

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


### 28/12/2026 — correção de login no desenvolvimento
- Sincronizado o grupo de sete permissões de Produtos já existentes no catálogo experimental, sem conceder permissões adicionais nem desativar a validação de contexto. Cache do controlador atualizado. Integração completa de Produtos v7.3.8 permanece sujeita à homologação de paridade.


## Candidata Dashboard — 28/12/2026

- Prévia integrada ao padrão de navegação e cartões do portal de desenvolvimento, com dados fictícios e acesso visual provisório ao administrador.
- Filtros, cinco áreas, motor de cálculos, ajuda contextual e manual Markdown. Sem chamadas ao Supabase; prévia incorporada à branch de publicação DEV. PDF será atualizado na homologação.

- Preservada a correção de login do catálogo de Produtos. Sem publicação em produção.


## Dashboard com dados reais — 28/12/2026
- Consulta agregada autenticada no Supabase experimental; limites de período e loja, gráficos e seis abas, sem demonstração fictícia na interface. Sem alterações em produção. Indicadores não persistidos continuam indisponíveis. Manual PDF pendente.


### Correção DEV — importação e Dashboard (28/12/2026)
- Alinhado o importador interno à produção: aceita EM ANALISE e PAGAMENTO PENDENTE, preserva linhas ausentes na reimportação como cortadas com valor e quantidade zero, com histórico. Mantidas as regras de identidade, situação final, autorização e revisão.
- Dashboard extrai `data` da resposta REST; cache atualizado.


### Dashboard DEV — ajustes de apresentação e variação de peso
- Removidos cartões agregados UN/KG, normalizados rótulos de situações e adicionados comparativos inicial/final de peso e valor. Regra de status inalterada. Manual Markdown e ajuda atualizados; PDF pendente de revisão de homologação.


### Dashboard — faturamento e pós-venda (28/12/2026)
Esta regra substitui o recorte comercial anterior de pedidos não cancelados. Vendas, produtos, rankings e conciliação usam data da nota fiscal e status Entregue, Pronto para entrega ou Disponível para retirada, com número de NF numérico não zerado e data informada (critério da base, não validação SEFAZ). Indicadores operacionais usam data do pedido; entregas, data prevista/lançamento. Pós-venda usa data da solicitação e situação atual; não equivale à data do estorno financeiro. DEV/TRC são contados separadamente; valores vêm de valorEstorno e valorDevolvido de EST, validados em formato monetário brasileiro, sem somá-los, sem contar valores de pedido não pago como estorno, e com protocolos duplicados ou inválidos sinalizados. Não deduzir novamente do faturamento sem conciliar o pedido, a nota de devolução, o pagamento e a origem. Motivos categorizados sem expor texto livre. CPF e endereço não são enviados. Manual PDF pendente de homologação.


### Dashboard — leitura e conciliação de entregas (28/12/2026)
Clique no cabeçalho de qualquer tabela para ordenar; clique novamente para inverter. Valores monetários, percentuais e datas são ordenados pelo valor, não alfabeticamente; ausentes ficam no fim. O gráfico diário apresenta eixos e barras por data, sem preencher dias sem registros com zero. Em um único dia, apresenta faturamento, pedidos e tíquete médio dos pedidos com valor informado. Variações de peso e valor são final menos inicial: positivo = acréscimo, negativo = redução. As taxas e valores informados são somas de campos presentes; ausências não são zero. Promoções, cupons, desconto agregado de produtos, desconto de frete e cashback são exibidos individualmente, com cobertura, sem somar categorias sobrepostas nem abater novamente do faturamento. A conferência de entregas distingue status de pedido e lançamentos de motorista: sem lançamento = ausência de registro, diferença indisponível; mostra última data por loja. Manual PDF pendente.

### Composições — primeira etapa (28/12/2026)
No desenvolvimento foram inseridas somente as composições ausentes 24021 (versão 11), 43871 (3) e 43872 (2), copiando os componentes, quantidades, peso e volumes do ativo e preservando autoria e data de origem como metadados históricos. O autor de origem não possui conta correspondente no DEV; não foi criada conta nem atribuída a outro usuário. A composição 43870 versão 3 já existente no DEV foi preservada (possui descrição alternativa de biscoito diferente do ativo). A sincronização foi feita por SKU unívoco e não sobrescreve composições.
Dashboard: composição cadastrada, linha original cortada com quantidade final zero e ao menos uma inclusão de produto não composto no mesmo pedido é uma candidata, não confirmação. A tabela de candidatos preserva valor e ruptura registrada na origem; os rankings de cortes e rupturas separam esse grupo. Inclusões dos pedidos candidatos ficam a atribuir; não são automaticamente componentes nem inclusões comerciais. Os totais brutos da origem permanecem no resumo. Faturamento, conciliação e produtos efetivamente vendidos permanecem inalterados.
Próxima etapa: grupos de equivalência aprovados, identificando SKU, família/tipo, conteúdo líquido e unidade-base (g, ml ou unidade), e versão de composição. Não usar peso de embalagem/estimativa logística como volume líquido (óleo, leite, detergente etc.). Exemplo açúcar 2 kg: 2 pacotes de 1 kg do SKU 865 podem atender a demanda, se o refinado for aprovado como equivalente. Alteração de tipo exige autorização; descrição apenas sugere candidatos. Usar quantidade efetiva da linha, alocar somente uma vez por pedido/componente, separar excesso e falta. Não inferir vínculo histórico automaticamente com a composição atual ou com SKUs usados só na impressão. Registrar vínculo confirmado por usuário ou fonte rastreável, versão, quantidades e valor alocado; ambiguidades e múltiplas cestas sem atribuição ficam pendentes. Manual PDF pendente.


### Equivalências de composição — DEV
Produtos > Equivalências, restrito a administrador com consultar_produtos e gerenciar_cestas e sessão ativa. Crie um grupo por família de produto, escolha unidade-base G, ML ou UN e cadastre o componente genérico exato e cada SKU de embalagem, informando conteúdo por unidade. Exemplo: Açúcar 2kg = 2000 G; SKU 865 = 1000 G se aprovado pelo responsável. Busca de catálogo sugere SKUs; não aprova nem deduz conteúdo automaticamente. Edite ou desative vínculos, com versão e auditoria. Cada chave só pertence a um grupo; unidade de grupo é fixa. A conferência no Dashboard agrega necessidade (cestas x unidades do componente x conteúdo) e oferta (quantidade efetivamente incluída x conteúdo do SKU) por pedido e grupo; faltas/excedentes são calculados antes da agregação, sem compensar pedidos diferentes. Apenas SKUs vendidos por embalagem são aceitos nesta etapa. Composição atual não prova a histórica, e oferta de um pedido pode ter inclusões avulsas. Nenhum caso é confirmado automaticamente, nem se altera faturamento, pedidos ou rankings de produtos vendidos. Componentes não mapeados ficam explícitos. Não foram pré-aprovadas equivalências de catálogo; manual PDF e confirmação individual pendentes.


### Dashboard — Composições por pedido
Na aba Composições, consulte modelos cadastrados e pedidos faturados no período, incluindo os que mantiveram o SKU composto. Remoções integrais aparecem primeiro. A lista é paginada em 50; selecione um pedido para ver linhas do SKU composto, inclusões candidatas (não compostas, positivas, não cortadas), demais produtos e receita atual por cesta. Valores por modelo se referem ao próprio SKU; diferença indicativa = inclusões candidatas menos valor original removido, não representa valor final confirmado da composição. Casos sem inclusões, com valores incompletos, múltiplas composições ou diferenças permanecem explícitos. Nenhum vínculo é confirmado automaticamente; equivalências continuam como consulta auxiliar. A consulta usa sessão ativa e mesmas permissões e lojas do Dashboard, data da NF, até 93 dias, sem CPF/endereço e sem gravação de pedidos. Manual PDF e confirmação persistente das atribuições pendentes.


### Dashboard — Acompanhamento de produtos
Abra Acompanhamento, selecione loja e período no Dashboard e escolha grupo, departamento ou pesquisa por SKU/EAN/nome. Os filtros se combinam. Consulte valor de itens faturados, pedidos, linhas, SKUs, desconto registrado, departamentos e ranking de até 50 combinações de SKU/departamento/unidade, com detalhes paginados por pedido. Somente itens positivos não cortados de pedidos que atendem ao critério fiscal do Dashboard entram. Valores de itens não são faturamento líquido do pedido: não rateamos cupons, frete ou estornos; desconto de item é exibido sem novo abatimento. Departamentos são normalizados quanto a caixa e acentuação. Não somar contagens de pedidos por departamento ou grupo. Gerenciar grupos: administrador com escopo global e consultar_produtos, além das permissões de Dashboard, cadastra nome e SKUs (busca de catálogo ou colagem), edita ou inativa. Grupos compartilhados, independentes de Produção, podem se sobrepor; consulta usa composição atual do grupo, inclusive no histórico. Controle de revisão e auditoria no servidor. Nenhum grupo pré-criado sem seleção do usuário. Manual PDF e homologação visual pendentes.


### Composições — atalho de conferência
Na lista de pedidos, use Conferir na coluna Ação para selecionar o pedido e abrir diretamente seu detalhe, inclusive após ordenar a tabela. A seleção manual continua disponível e limpa o detalhe anterior ao mudar de pedido. O valor de produtos adicionados representa possíveis componentes; a diferença é produtos adicionados menos cesta removida, não perda confirmada. Sem mudança na regra financeira ou no banco.


### Dashboard — gráficos percentuais e gestão de grupos (28/12/2026)
Todos os gráficos exibem participação e base de referência: pedidos por status/forma de pagamento/conciliação/motivos sobre seus registros; bairros sobre faturamento total informado, rotas sobre faturamento de entregas e produtos do ranking sobre o total dos produtos elegíveis (não apenas Top 10). A modalidade mantém percentual sobre entregas e retiradas. Acompanhamento usa valor dos itens da consulta e evolução diária em colunas, com % do período e tabela detalhada; em um dia mostra indicadores. Valores ausentes não são zero; se a base for nula, zero ou negativa, percentual indisponível. Negativos preservam sinal. Grupos: lista pesquisável por nome/situação, Novo, Editar, Usar, seleção do catálogo, adicionar resultados ou colar SKUs em lote, ver descrição/departamento, remover individualmente, salvar/inativar com revisão e aviso de descarte. A consulta de membros é restrita às permissões existentes; nenhum grupo é criado automaticamente. Sem alteração de pedidos, faturamento ou separação. Manual PDF e homologação visual pendentes.


### Dashboard — leitura e receitas por modelo (28/12/2026)
Tabelas com 10 registros por página; classificação local antes do recorte, ou da página retornada pelo servidor nas listas de pedidos e vendas. Ações na primeira coluna, fixa na rolagem horizontal. Gráfico diário com margem entre a escala e a primeira barra. Em Composições, a receita atual de cada SKU aparece logo após as cestas, com quantidade por cesta e total multiplicado pela quantidade original (ou final para cesta incluída). Não atribui componentes nem confirma histórico. Receitas 24021, 43871 e 43872 já idênticas ao ativo; 43870 sincronizada na ordem 10, preservando ID e incrementando a revisão. Manual PDF e homologação visual pendentes.


### Dashboard — percentuais, canais e composições (28/12/2026)
Percentuais dos rankings sobre os totais da categoria, não da página ou Top 20. Descontos sobre faturamento e pedidos faturados, produtos sobre valor total, cortes e inclusões sobre suas respectivas categorias, rupturas sobre total de rupturas, peso sobre peso inicial, pós-venda por tipo, rotas sobre entregas, detalhamento sobre total filtrado. Base nula ou não positiva: percentual indisponível. Entregas: conclusão = entregues importados / previstos importados. Lançamentos de motoristas incluem outros canais, como Televendas; saldo entre bases não indica falha nem identifica canal. Composições: variação esperada = inclusões candidatas menos valor de referência das cestas removidas; percentual sobre referência. Não alerta por diferença de preço. SKUs efetivamente faturados determinam o faturamento. Inclusões avulsas e múltiplas cestas ainda exigem atribuição. Sem mudança no banco ou nos cálculos financeiros. Manual PDF e homologação visual pendentes.


### Dashboard — janela de gestão de grupos (28/12/2026)
Em Acompanhamento, Gerenciar grupos abre uma janela modal independente dos indicadores. A lista de grupos é apresentada primeiro; Novo grupo ou Editar abre apenas o formulário de cadastro na mesma janela. Voltar para grupos retorna à lista. Fechar grupos ou Esc respeita o aviso de descarte e não fecha durante a gravação. Após salvar, a lista é atualizada na própria janela e o grupo ativo fica selecionado no filtro; Usar fecha a janela e consulta as vendas. Nenhuma mudança de permissões, regras de negócio ou banco de dados. Manual PDF e homologação visual pendentes.


### Dashboard — permissões independentes (28/12/2026)
Em Colaboradores, as permissões do grupo Dashboard são editáveis para perfis não administrativos: acesso à visão geral e sete abas independentes; Gerenciar grupos depende de Acompanhamento e escopo global (grupos compartilhados). Administrador protegido mantém todas as permissões, conforme regra do portal. Nenhum perfil operacional recebe acesso automático. A visão geral inclui totais comerciais e operacionais agregados; resumo de produtos e pós-venda só aparece com a permissão respectiva. O servidor não envia rankings de clientes, produtos, entregas, composições ou conciliação sem a autorização correspondente; consultas de detalhe validam permissão e loja. Produtividade continua sem dados comerciais de separador até importação. Cadastro de equivalências permanece no módulo Produtos com suas permissões existentes. Manual PDF e homologação visual pendentes.


### Dashboard — auditoria e manual consolidado (28/12/2026)
Revisão visual, denominadores explícitos, comparação inicial/final sem duplicidade, qualidade de dados e alinhamento dos rankings de venda com Acompanhamento. Manual dedicado em HTML e Markdown, relatório técnico em docs/DASHBOARD-AUDITORIA-20261228.md. Sem mudança do critério fiscal ou da fórmula financeira base. Ativo preservado.


### Dashboard — rotina diária (28/12/2026)
Botão do manual padronizado; resumo de um dia por data NF com cópia manual para WhatsApp; importador compartilhado em janela própria com autorização de Produção, sem alteração de RPCs. Manual operacional HTML e Markdown atualizados; complemento PDF pendente de revisão visual.


### Dashboard — resumo do dia vigente
Data padrão alterada para hoje no fuso America/Sao_Paulo; mensagem sinaliza parcial do dia conforme última importação. Mantidos filtros por data e loja e critério fiscal de faturamento.


### Dashboard — previsão diária (29/12/2026)
Resumo WhatsApp por data prevista de atendimento, status habilitados e valor atual informado. RPC própria, somente leitura, com autorização e escopo por loja. Indicadores fiscais permanecem inalterados. Manual HTML, Markdown e ajuda atualizados; revisão do PDF geral pendente.


### Dashboard — itens e volumes da previsão diária (29/12/2026)
Contagem de linhas ativas e unidades inteiras; um volume estimado por linha KG, sem somar pesos e sem expandir cestas. Exceções sinalizam carga parcial. Mesma população da previsão, sem alterar os totais financeiros. Manual HTML e Markdown atualizados; PDF pendente.


### Dashboard — volume operacional por peso (29/12/2026)
Previsão diária: volumes = soma de quantidades em UN e KG, preservando decimais; 2,5 KG correspondem a 2,5 volumes. Sem mudança de população, itens, permissões ou cálculo financeiro. Manual HTML, Markdown e ajuda atualizados. PDF geral pendente.


### Documentação consolidada — Dashboard (29/12/2026)
Manual geral PDF complementado com rotina diária e fórmulas, manual específico HTML/Markdown e manual técnico de cálculos atualizados. Corrigida a distinção entre volume operacional UN + KG e quantidade física de embalagens; histórico preservado. Nenhuma alteração de regras, código da aplicação ou banco nesta revisão.


### Coletor — preferência de substituição (29/12/2026)
Exibição por pedido e na baixa; Cancelar item oculta novas sugestões e preserva registro anterior em correção. Uso de opcao_troca já importada; projeção adicional no retorno legado, snapshot preservado. Sem alterar baixas ou fila offline. Manual Markdown e ajuda atualizados; capítulo 9 do PDF a revisar. Homologação física e publicação em produção pendentes.


### Dashboard — relatório executivo de rupturas e entregadores (29/12/2026)
RPC por data NF e escopo autorizado; ranking de rupturas integrais sem composições, PDF nativo e estoque C5 manual opcional por loja/data. Entregadores por função, loja e data de lançamento. Valor médio por pedido; produtividade comercial ainda exige fonte confirmada. Manual HTML/Markdown, cálculos e ajuda atualizados; PDF geral pendente.


### Complemento do manual e validação de cache (29/12/2026)
Capítulo de rupturas e entregadores acrescentado ao PDF operacional. Atualizados testes de versão estática do coletor para a preferência de troca, preservando verificações de cache, identidade e fila offline. PDF executivo com geração local; estoque opcional não persistido.


### Complemento — separadores, turnos, comissões e composições (29/12/2026)
A coluna opcional SEPARADORES (Rotas) é importada como texto. O formato individual é CHAPA - NOME. Pedidos com vários responsáveis, formato não reconhecido ou sem informação ficam em categorias separadas, sem atribuir o mesmo pedido integralmente a mais de uma pessoa. Em Produtividade, pedidos, linhas ativas, UN, KG, valor final do pedido e participação por chapa/loja usam data NF; % = pedidos da linha / total faturado no escopo. Não mede horas trabalhadas nem comissão. A ausência da coluna em arquivo legado preserva a informação anterior; quando a coluna existe, o valor vazio pode limpar a informação em uma nova importação. Reenvio idêntico apenas completa dado ausente quando o pedido ainda pertence ao lote original. Para recuperar histórico, exporte e importe novamente os arquivos de origem, conferindo cobertura.
Turno: TURNO_ENTREGA_RETIRADA de Rotas, agrupado por loja, modalidade e descrição de atendimento; remove prefixo técnico de código/loja/modalidade quando reconhecido, mantendo os demais valores. Exibe pedidos, faturamento e % sobre todos os faturados do período.
Comissões: soma de valor_comissao dos lançamentos de motoristas e ajudantes, por data de lançamento e loja, separadas por função e total financeiro. Ausências sinalizadas; não confundir comissão registrada com pagamento. Exige Consultar Entregas além da permissão de Dashboard Entregas. Quantidade de entregas não é somada entre funções.
Composições: faturamento direto = soma de valor_origem de linhas compostas ativas com quantidade positiva. Inclusões candidatas = valor dos demais SKUs incluídos em pedidos com composição removida, sem afirmar que integram a cesta. Faturamento dos pedidos com cestas = soma do valor final do pedido uma vez por pedido; inclui outros produtos e taxas/descontos da origem, não é venda exclusiva de cestas. Não somar estes três indicadores nem deduzir do faturamento geral. Valores incompletos sinalizados; não há atribuição confirmada de inclusões a cada cesta.

Implementação no desenvolvimento; PDF geral a sincronizar. Produção não alterada.


### Leitura de EAN curto e etiqueta de balança — candidata
EANs numéricos de 1 a 14 dígitos são comparados pelo conteúdo significativo, preservando SKU literal e bloqueando códigos zerados. Ex.: EAN 0000000000604 corresponde a EAN cadastrado 604, não ao SKU 604. Se o código curto digitado também for SKU de outro produto, não selecionar automaticamente. Etiquetas válidas de balança aceitam identificação curta preenchida com zeros, mantendo UN/KG do cadastro. Sugestões online usam o catálogo autorizado; offline usa somente produtos já conhecidos, com bloqueio de colisões identificáveis. Confirmação grava o SKU escolhido, não o EAN. Confira etiquetas físicas reais e sincronização antes de homologar; não apague fila ou dados offline.

Correção candidata EAN curto, SQL guardado por contrato, cache estático atualizado; sem intervenção em produção.


Planejamento por turno: data prevista, apenas pedidos habilitados, valor atual e participação sobre todos os habilitados do recorte; o quadro fiscal usa data NF. Na guia Produtos, rankings de remoções e inclusões também apresentam faturamento do mesmo SKU/unidade no recorte fiscal; valores já contidos no faturamento geral, sem somar os rankings entre si. Não confundir corte com faturamento.


Manual PDF atualizado para 33 páginas: indicadores (32) e complemento do coletor (33). Estrutura, sumário e paginação conferidos; revisão visual integral na homologação.


### Candidata isolada de homologação — paridade Produtos
Restaurados cadastro pendente, permissões por ação, cache leve e formato Argox do ativo; integradas Equivalências e tentativa densa de impressão. Dashboard somente com catálogo v1 habilitado. Manual Markdown e ajuda contextual alinhados; PDF operacional a revisar após a validação visual. Sem publicação no ativo.


### Relatório de rupturas — data prevista e legibilidade (29/12/2026)
RPC v2 por data prevista de entrega/retirada, sem alterar o contrato fiscal v1. Indicadores de exclusão em página exclusiva, taxas com denominador explícito e janela reorganizada. Manual HTML e Markdown revisados; página 31 do PDF operacional também revisada; validação visual pendente.

### Sincronização do coletor — paridade com o ativo (29/12/2026)
A candidata preserva o hotfix de produção: aguarda até 30 segundos por operação de comunicação e diferencia ausência de rede de resposta HTTP não confirmada, mostrando o código (por exemplo 403 ou 409). Se não houver confirmação, os registros locais são preservados; não limpar dados do navegador para resolver a falha. Conferir a fila e retomar a sincronização após corrigir a causa. O cadastro de sugestões e as regras de EAN e preferência continuam ativos; a chave de IndexedDB do ambiente não muda.


### Preparação 7.4.0-rc1
Pacote seletivo sem deploy e manual PDF de 34 páginas (Produtos, permissões, Argox e sincronização). Preservação de identidade oficial conferida; revisão visual e edição oficial do PDF pendentes.

### 29/12/2026 — leitura simplificada de Produtos e Cestas
O resumo de Produtos separa movimentação (linhas), valores das alterações e qualidade dos dados. Uma linha é um registro de produto, não uma unidade. Inclusões atendidas são linhas adicionadas, não cortadas, com quantidade final positiva. As inclusões em pedidos com cesta removida são candidatas e podem incluir avulsos. O percentual das inclusões sem cesta removida divide as linhas do SKU pelo total de linhas incluídas e atendidas dessa categoria, não pelo Top 20. Cortes de produtos comuns excluem as composições pendentes; faltas registradas são cortes classificados como Não encontrado e não equivalem necessariamente à regra mais restrita do PDF de rupturas.
Regra substituída pela apuração integral dos pedidos com cesta, descrita abaixo.


### 29/12/2026 — regra definitiva de pedidos com cesta

Todo pedido faturado que contém SKU de cesta cadastrada, mesmo removido ou incluído, integra o grupo de cestas. Valor efetivo = soma do valor final dos pedidos (valor_origem), cada pedido uma vez; inclui avulsos, taxas e descontos da origem. Um único modelo recebe o total do pedido; vários modelos ficam em grupo próprio. Não é necessário mapear componentes. Outros produtos originais e inclusões são exibidos nos detalhes, sem deduzir valores. Cortes, inclusões e variações por peso de pedidos com cesta são isolados dos rankings comuns. O PDF de rupturas considera pedidos sem cesta, por data prevista, com os demais cortes excluídos discriminados. Faturamento geral e vendas efetivas por SKU permanecem integrais, sem somar o grupo de cestas novamente.
Exemplo validado (01 a 29/12): 29 pedidos com cesta, R$ 14.981,35, sendo 28 pedidos de modelo único e um com vários modelos (R$ 2.292,20). 1.481 pedidos sem cesta; 4.046 rupturas elegíveis. Não há faturamento potencial. Campos de valor ausente são sinalizados, não substituídos por estimativas.


### Homologação efetiva — preservação de hotfix oficial
**Cancelamento posterior:** quando os arquivos oficiais informarem que um pedido anteriormente entregue foi cancelado, a importação aceita a mudança se houver motivo de cancelamento e a data original do pedido permanecer igual. O histórico é preservado. Reaberturas de pedidos finalizados e divergências de identidade continuam bloqueadas. Se a gravação não for confirmada, consulte o histórico, valide e reenvie os mesmos arquivos.
Teste transacional DEV: bloqueio sem motivo, cancelamento com motivo e SEPARADORES preservado, reabertura bloqueada; rollback. Contrato oficial de importação revisado na base 77d22eb0169063c1dbd6780d416ff19c4a6d70c5.


### Identificação da candidata 7.4.0-rc1
Padronizados metadados, cabeçalho, rodapés e arquivo de versão do desenvolvimento. Apenas identificação visual e de release; nenhuma alteração funcional, de banco, sessão ou fila offline. O pacote oficial converte os quatro rótulos para v7.4.0 apenas na montagem seletiva.


### Versionamento uniforme dos aplicativos
Portal, Coletor, Açougue, Consulta de separação, Minhas Entregas, Cálculo de Horas e Acompanhamento exibem v7.4.0-rc1 no desenvolvimento. A promoção seletiva gera v7.4.0 nos mesmos pontos, preservando as páginas oficiais independentes. O cache estático do coletor muda de versão sem tocar IndexedDB, fila, autenticação ou dados. Se o coletor apresentar aviso de atualização, finalize a operação e use o botão de atualização existente. Os identificadores de cache de módulos não alterados permanecem intencionalmente independentes.


### Correção de 29/12/2026 — Admin e data prevista
Visão geral usa a data prevista de entrega ou retirada, inclusive o gráfico e a situação operacional. Faturamento continua exigindo NF válida e status elegível. Pedido faturado em 28/12 para entrega em 29/12 entra em 29/12. Demais abas conservam suas bases atuais. Admin (conta administrativa) recebe automaticamente todas as nove permissões do Dashboard; os demais perfis continuam com concessões individuais, respeitando lojas e sessão.


### Dashboard — abertura e fechamento
Visão geral: pedidos habilitados ainda não faturados e seu valor atual aparecem junto aos faturados, sem somar ao faturamento. Turnos: uma tabela por data prevista; habilitados = faturados + a faturar. Comparação dos motoristas abrange todos os canais; diferença não comprova erro. Conciliação confere valor final das linhas + taxa − desconto total de produtos − cashback, não confirma pagamento ou entrega. Resumo diário: Abertura (previsão dos habilitados) ou Fechamento (resultado dos faturados), ambos por data prevista e com última importação concluída vinculada aos pedidos das lojas selecionadas, em horário de Brasília. Fechamento: valores inicial e final do mesmo conjunto, redução ou acréscimo, pedidos pendentes, itens e volumes (unidades + KG), rupturas integrais por falta, excluindo integralmente pedidos com cesta. Taxa de ruptura = linhas integralmente removidas por falta / linhas originalmente solicitadas com quantidade positiva em pedidos sem cesta. Rupturas e carga efetiva do fechamento dependem de permissão Produtos; valores ausentes são sinalizados. Fechamento parcial é identificado.


### Período padrão do Dashboard
Ao abrir o Dashboard ou clicar em Limpar, o período padrão vai do primeiro dia do mês atual até hoje, no horário de Brasília, independentemente da última data disponível na base. Pedidos futuros continuam consultáveis por seleção manual; a cobertura da base continua mostrando a última data importada.


### Solicitações — link individual na abertura (30/12/2026)
A prévia de WhatsApp de DEV/TRC/EST não concluída nem cancelada inclui o mesmo link individual já emitido pela RPC, em formato `/a/#` seguido de 22 caracteres Base64URL (128 bits preservados). O atalho decodifica localmente e redireciona ao acompanhamento existente. Sem novo serviço, chamadas adicionais ou migração de banco. Emissão indisponível mantém prévia e aviso; detalhes, rota, conclusão, cancelamento e e-mail financeiro preservados. Atualizado manual Markdown; revisar PDF na próxima geração.
