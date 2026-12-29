# Dashboard — manual de cálculos e histórico técnico

## Referência vigente — 29/12/2026

O [Manual do Dashboard](MANUAL-DASHBOARD.md) é a referência vigente de critérios, fórmulas, exemplos e permissões; consulte também sua [versão em PDF](MANUAL-DASHBOARD.pdf). O [manual geral em PDF](MANUAL-DO-USUARIO.pdf) apresenta o procedimento operacional no capítulo 18. As fases e anotações abaixo são registros históricos e não prevalecem sobre o manual técnico vigente.

### Populações e datas
- Demanda operacional recebida: `data_pedido`, status conforme indicador.
- Previsão de vendas: `data_prevista`, pedido não arquivado, modalidade ENTREGA ou RETIRADA e status PAGAMENTO AUTORIZADO, EM SEPARACAO, EM FATURAMENTO, PRONTO PARA ENTREGA, DISPONIVEL PARA RETIRADA ou ENTREGUE. Não exige NF. Outras situações não entram.
- Faturamento efetivo: `data_prevista` na Visão geral e `data_nota_fiscal` nas abas fiscais, status ENTREGUE, PRONTO PARA ENTREGA ou DISPONIVEL PARA RETIRADA, NF numérica não zerada e data informada. Este é o critério da importação, não confirmação de pagamento ou validade fiscal externa.
- A previsão é uma consulta independente, somente leitura: `public.bigmais_exp_dashboard_previsao_diaria_v1(p_data,p_loja)` chama a função interna `bigmais_exp.dashboard_previsao_diaria_v1`. Sessão ativa, consultar_dashboard e escopo por loja são verificados no servidor. A Visão geral usa a RPC de visão por entrega; as abas fiscais usam a RPC de resumo.

### Fórmulas da previsão diária
| Indicador | Numerador / valor | Denominador ou regra |
|---|---|---|
| Pedidos | Contagem de pedidos habilitados | Data prevista e lojas autorizadas |
| Venda prevista | SUM(pedidos.valor_origem) | Somente valores conhecidos; sem recálculo por itens |
| Valor médio por pedido | Venda prevista | Pedidos com valor atual informado |
| % entregas | Pedidos ENTREGA | Todos os habilitados x 100 |
| % retiradas | Pedidos RETIRADA | Todos os habilitados x 100 |
| Já faturados | Habilitados que atendem ao critério fiscal | NF de qualquer data |
| A faturar | Total habilitado menos já faturados | Mesma população da previsão |
| Itens | COUNT de linhas não cortadas com qtd_origem > 0 | Join por pedido_pk = pedidos.id; cada linha, não SKU distinto |
| Volumes | SUM(qtd_origem das linhas válidas UN) + SUM(qtd_origem das linhas válidas KG) | UN/UNIDADE inteira; KG/PESO fracionária; até 3 casas na apresentação |

Quantidades em UN e KG são somadas **somente neste indicador operacional convencionado**; não alteram as quantidades por unidade dos rankings, pesos físicos ou cálculos financeiros. Não expandir cestas: SKU ativo conta sua quantidade; componentes desmembrados contam pelas linhas reais. Linhas cortadas ou zeradas não entram. Quantidade nula/negativa, unidade desconhecida ou UN fracionária e pedidos sem linhas sinalizam carga parcial. Uma linha positiva não cortada conta como item mesmo quando sua unidade não é válida para volumes. Valores monetários nulos são excluídos da soma e do denominador do tíquete, com alerta de previsão parcial; sem base monetária, valor indisponível. Sem pedidos, mensagem orienta conferir importação. Arredondamentos são apenas de apresentação. Não há envio automático.

### Demonstração
Exemplo didático: 10 pedidos habilitados, 8 entregas, 2 retiradas, R$ 4.000 informados, 3 já faturados. Previsão = R$ 4.000; tíquete = 4.000 / 10 = R$ 400; entregas = 8 / 10 x 100 = 80%; retiradas = 20%; a faturar = 10 - 3 = 7. Se um pedido não tiver valor e os outros nove somarem R$ 3.600, o tíquete permanece R$ 400, mas a previsão é parcial.

| Linha de exemplo | Quantidade | Itens | Volumes |
|---|---:|---:|---:|
| Leite | 5 UN | 1 | 5 |
| Carne | 2,500 KG | 1 | 2,500 |
| Banana | 1,800 KG | 1 | 1,800 |
| Produto cortado | 0 UN | 0 | 0 |
| Total | — | 3 | 9,300 |

## Histórico de desenvolvimento (registros anteriores)

## Dashboard — fase 1 (candidata de desenvolvimento)

Esta fase contém apenas o núcleo de cálculo; ainda não é uma janela do portal. Não consultar diretamente o banco pelo navegador nem publicar em produção. A integração deve utilizar a sessão e a autorização por loja no servidor, com uma permissão específica editável de consulta. A branch base está em v7.3.4, enquanto o ativo está em v7.3.8; reconciliar a paridade antes de liberar.

## Indicadores e fontes
- Pedidos: bigmais_exp.pedidos (loja_id + pedido_id; id é a chave para itens), pedidos_itens (pedido_pk), pedidos_detalhes (pagamento). Escolher período e eixo de data explicitamente: data_pedido para demanda, data_nota_fiscal para faturamento e data_prevista para programação; não misturar.
- Valor inicial e final dos pedidos não cancelados, quantidade e tíquete médio (não equivalem a faturamento). Pedidos cancelados e demais status em grupos próprios; faturamento somente após validar nota e pagamento. Não exibir total parcial como completo se houver dado inválido.
- Conciliação por pedido: soma valor_origem dos itens + taxa_origem - desconto_total_produtos - cashback; comparar com valor_origem do pedido. Não somar desconto_promocao e desconto_cupom ao desconto agregado sem verificar a origem. Validar desconto_frete, não presumir que é adicional. Valores em centavos, sem tolerância arbitrária; dados ausentes/duplicados/órfãos precisam de diagnóstico.
- Unidades e KG separados; linhas de inclusão e corte pelos indicadores de origem, sem usar designações como venda final. Classificar ruptura, ajuste de peso e cancelamento separadamente. Ranking por SKU e unidade.
- Entregas: lancamentos_entregas é agregado por loja, data e entregador, sem pedido individual. Comparar quantidade lançada com pedidos ENTREGA/ENTREGUE por loja e data de referência; data_prevista é apenas aproximação até existir data real e vínculo pedido/entrega. Duplicidade de lançamentos e múltiplas tentativas precisam ser distinguidas. Não tratar retirada ENTREGUE como entrega. Mostrar diferenças sem atribuir causa automaticamente.
- Trocas/devoluções: solicitacoes tem pedido, loja, tipo, status, protocolo, produtos_valores e json_completo. Validar identidade do pedido e status de conclusão/estorno antes de descontar valores, deduplicar protocolos vinculados e separar data da venda da data da devolução. Não subtrair estorno já refletido no pedido.
- Dados indisponíveis (canal, primeira compra, bandeira, embalagem, bairro, volume) exigem conferir a persistência e os contratos de importação antes de disponibilizar. Não preencher com zero. Não importar PII adicional apenas para gráficos.

## Conferência com a exportação CONTROLE DE VENDAS
68 pedidos não cancelados, 59 entregas e 9 retiradas, valor inicial R$ 33.957,00, final R$ 30.255,35; produtos R$ 29.552,15 + R$ 721,18 taxas - R$ 17,98 descontos - R$ 0,00 cashback. 68 conciliados, sem duplicidade de cabeçalho e sem órfãos. 1.564 linhas: 2.596 UN e 318,402 KG. Algumas fórmulas têm limite 1478 (87 linhas excedem); datas exportadas como ######## e desconto_frete com valores anômalos. Validar formato original e datas no Google Sheets.

## Manual/ajuda/FAQ — conteúdo a integrar quando a interface existir
1. Abra Dashboard (permissão específica), selecione lojas autorizadas e período, escolha o eixo de data e consulte.
2. Veja pedidos, vendas e conciliação; não confunda valor final com faturamento. Abra a divergência para verificar dados da origem.
3. A aba Entregas compara lançamentos e pedidos; diferenças não significam automaticamente extravio. Trocas/devoluções concluídas aparecem separadas.
4. Se algum campo não foi importado ou a consulta não está completa, o indicador ficará indisponível.
5. Atualizar docs/MANUAL-DO-USUARIO.md e PDF, ajuda contextual e FAQ, changelog e catálogo de módulos após integração e homologação.

## Validação
- `node --test tests/dashboard-indicadores.test.mjs`
- Validar valores de desconto e frete em arquivos originais, status de faturamento e estorno, data real das entregas e paridade com produção.
- Integrar endpoint somente de leitura no ambiente dev confirmado, com filtro de loja aplicado no servidor, período limitado, paginação/agrupamento e sem PII.
- Testar escopo de acesso, cancelamento, retornos parciais, ausência de itens e grandes períodos. Não publicar em produção neste ciclo.


## Fase 2: prévia visual

A janela utiliza os componentes e classes do portal, carrega módulos sob demanda e limpa resultados ao sair ou encerrar sessão. A amostra fictícia permite consultar 27–28/12/2026 por loja de exemplo e navegar entre cinco áreas. Não usa dados reais ou credenciais. Acesso visual provisório restrito ao administrador; não é autorização de servidor nem substitui a permissão específica futura. O banco experimental retornou timeout. Antes de conectar dados reais, validar descontos, escopo de loja, período, completude, autorização e paridade de versão. PDF pendente de atualização junto à homologação.


## Fase 3 — consulta real (28/12/2026)
- RPC privada com autorização por sessão ativa, perfil admin, permissões de consulta e escopo de lojas; wrapper público SECURITY INVOKER, sem acesso anônimo. Agregação no banco, resposta sem CPF, sem endereço e sem lista de itens individuais. Limite de 93 dias. Ranking por valores conhecidos, clientes com CPF de 11 dígitos (sem exibir documento; identificação depende da origem). Último mês disponível por padrão. Não substituir ausência por zero em indicadores financeiros.
- Teste transacional no DEV para 26/11–15/12: 1.046 pedidos não cancelados, 956 conciliados, 90 pendentes, 0 divergentes. Sem importação nova e sem alterações no portal ativo.
- Separador comercial, primeira compra, canais, volumes, sacolas e bandeiras aguardam persistência e validação de importação. Permissão própria editável e manual PDF pendentes. Não tratar designações como separação comercial. Comparação de entrega agregada usa data prevista. Totais de valor comparável usam a mesma população; pagamento e NF independentes.


### Correção de integração — 28/12/2026
O transporte REST retorna `{data, ms}`; o adaptador do Dashboard extrai `data` antes da renderização. O lote informado (990 pedidos/18.890 linhas) passou na prévia, mas não foi concluído. A rotina experimental de gravação foi alinhada às regras de status e reimportação do ativo; reenviar os mesmos arquivos após conferir o histórico.


### Comparativos de peso
Os quatro totais adicionais (peso inicial/final e valor inicial/final) usam os mesmos pares não nulos das diferenças, excluindo cortes e inclusões. Percentual = diferença monetária / valor inicial. Não houve mudança na população de pedidos não cancelados; faturamento será definido separadamente.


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


## Auditoria de 28/12/2026 — registro histórico
Consulte [relatório técnico](DASHBOARD-AUDITORIA-20261228.md) e [manual operacional consolidado](MANUAL-DASHBOARD.md). As fases acima são histórico; as fórmulas vigentes são as do manual consolidado. Conciliação preserva fórmula original; valor residual em linha inativa fica pendente. Indicadores de vendas e inclusões exigem linha atendida. O tíquete médio geral usa todos os pedidos com valor final informado.


## 13. Relatório executivo de rupturas e entregadores
Na aba Produtos, abra Relatório de rupturas (PDF). Selecione o período pela data prevista de entrega ou retirada e as lojas autorizadas; somente pedidos faturados com situação elegível, NF e data de emissão informadas; consulte e baixe o PDF. Panorama com total de rupturas, pedidos afetados, valor original removido, participação por departamento e cobertura do Top 10. Cada departamento mostra até dez SKUs por ocorrências, com desempate por valor original e SKU. Só itens originalmente pedidos e totalmente removidos (quantidade final zero, original positiva, flag cortado), motivo Não encontrado, excluindo integralmente todos os pedidos com cesta cadastrada. Uma página exclusiva do PDF separa cortes integrais de composição, outras remoções, cortes fora do critério, outros cortes de composição e outros produtos cortados em pedidos com cesta. Rupturas sem valor permanecem no ranking e são sinalizadas à parte. Quantidade removida = soma da original, sem misturar UN/KG; unidade conflitante fica indisponível. Taxa de falta = rupturas / linhas originais solicitadas do SKU e departamento; participação no departamento = rupturas do SKU / total de rupturas do departamento; % Top 10 = rupturas dos dez SKUs / total do departamento. Exemplo: SKU em 20 linhas originais com 4 rupturas, em departamento com 40 rupturas: 20% do SKU e 10% do departamento. Valor original é demanda removida, não perda financeira confirmada.
Para incluir estoque C5, selecione uma única loja, marque a opção, informe data e hora (Brasília) e preencha saldo por SKU na unidade indicada. Vazio = N/I; zero = saldo informado. Dados usados apenas no PDF, não gravados. Saldo atual positivo não comprova divergência histórica; conferir estoque da época e unidade. Não há consulta automática ao C5.
Na aba Entregas, motoristas e ajudantes por loja, nome, dias distintos com lançamento, quantidade, média por dia (quantidade / dias com lançamento) e participação no total da mesma função. Exemplo: 60 entregas em 5 dias = 12 por dia; em total de 300, participação 20%. Não somar ajudantes a motoristas. Lançamentos incluem outros canais e não comprovam vínculo individual com pedidos importados. No resumo diário, Valor médio por pedido substitui Tíquete médio previsto, mantendo a fórmula.

### Complemento — separadores, turnos, comissões e composições (29/12/2026)
A coluna opcional SEPARADORES (Rotas) é importada como texto. O formato individual é CHAPA - NOME. Pedidos com vários responsáveis, formato não reconhecido ou sem informação ficam em categorias separadas, sem atribuir o mesmo pedido integralmente a mais de uma pessoa. Em Produtividade, pedidos, linhas ativas, UN, KG, valor final do pedido e participação por chapa/loja usam data NF; % = pedidos da linha / total faturado no escopo. Não mede horas trabalhadas nem comissão. A ausência da coluna em arquivo legado preserva a informação anterior; quando a coluna existe, o valor vazio pode limpar a informação em uma nova importação. Reenvio idêntico apenas completa dado ausente quando o pedido ainda pertence ao lote original. Para recuperar histórico, exporte e importe novamente os arquivos de origem, conferindo cobertura.
Turno: TURNO_ENTREGA_RETIRADA de Rotas, agrupado por loja, modalidade e descrição de atendimento; remove prefixo técnico de código/loja/modalidade quando reconhecido, mantendo os demais valores. Exibe pedidos, faturamento e % sobre todos os faturados do período.
Comissões: soma de valor_comissao dos lançamentos de motoristas e ajudantes, por data de lançamento e loja, separadas por função e total financeiro. Ausências sinalizadas; não confundir comissão registrada com pagamento. Exige Consultar Entregas além da permissão de Dashboard Entregas. Quantidade de entregas não é somada entre funções.
Composições: valor efetivo é a soma do valor final dos pedidos com cesta, incluindo outros produtos. Cada pedido é contado uma vez; valores ausentes são sinalizados.

Planejamento por turno: data prevista, apenas pedidos habilitados, valor atual e participação sobre todos os habilitados do recorte; o quadro fiscal usa data NF. Na guia Produtos, rankings de remoções e inclusões também apresentam faturamento do mesmo SKU/unidade no recorte fiscal; valores já contidos no faturamento geral, sem somar os rankings entre si. Não confundir corte com faturamento.

### 29/12/2026 — leitura simplificada de Produtos e Cestas
O resumo de Produtos separa movimentação (linhas), valores das alterações e qualidade dos dados. Uma linha é um registro de produto, não uma unidade. Inclusões atendidas são linhas adicionadas, não cortadas, com quantidade final positiva. As inclusões de pedidos com cesta são tratadas no grupo de cestas. O percentual das inclusões em pedidos sem cesta divide as linhas do SKU pelo total de linhas incluídas e atendidas dessa categoria, não pelo Top 20. Cortes de produtos comuns excluem todos os pedidos com cesta; faltas registradas são cortes classificados como Não encontrado e não equivalem necessariamente à regra mais restrita do PDF de rupturas.
Todo pedido faturado que contém SKU de cesta cadastrada, mesmo removido ou incluído, integra o grupo de cestas. Valor efetivo = soma do valor final dos pedidos (valor_origem), cada pedido uma vez; inclui avulsos, taxas e descontos da origem. Um único modelo recebe o total do pedido; vários modelos ficam em grupo próprio. Não é necessário mapear componentes. Outros produtos originais e inclusões são exibidos nos detalhes, sem deduzir valores. Cortes, inclusões e variações por peso de pedidos com cesta são isolados dos rankings comuns. O PDF de rupturas considera pedidos sem cesta, por data prevista, com os demais cortes excluídos discriminados. Faturamento geral e vendas efetivas por SKU permanecem integrais, sem somar o grupo de cestas novamente.

### 29/12/2026 — regra definitiva de pedidos com cesta
Todo pedido faturado que contém SKU de cesta cadastrada, mesmo removido ou incluído, integra o grupo de cestas. Valor efetivo = soma do valor final dos pedidos (valor_origem), cada pedido uma vez; inclui avulsos, taxas e descontos da origem. Um único modelo recebe o total do pedido; vários modelos ficam em grupo próprio. Não é necessário mapear componentes. Outros produtos originais e inclusões são exibidos nos detalhes, sem deduzir valores. Cortes, inclusões e variações por peso de pedidos com cesta são isolados dos rankings comuns. O PDF de rupturas considera pedidos sem cesta, por data prevista, com os demais cortes excluídos discriminados. Faturamento geral e vendas efetivas por SKU permanecem integrais, sem somar o grupo de cestas novamente.
Exemplo validado (01 a 29/12): 29 pedidos com cesta, R$ 14.981,35, sendo 28 pedidos de modelo único e um com vários modelos (R$ 2.292,20). 1.481 pedidos sem cesta; 4.046 rupturas elegíveis. Não há faturamento potencial. Campos de valor ausente são sinalizados, não substituídos por estimativas.


### Visão geral — data de entrega ou retirada
Visão geral: todo o recorte usa data prevista de entrega ou retirada (data_prevista), inclusive gráficos, movimentação, descontos e situação operacional. NF válida e status elegível continuam obrigatórios para faturamento; pedidos sem previsão não são atribuídos a um dia. Ex.: NF 28/12, entrega 29/12: contabilizado em 29/12. As demais abas preservam seus critérios atuais, identificados no aviso. O resumo WhatsApp continua sendo previsão de pedidos habilitados, inclusive sem NF. Consultas por base de data são reaproveitadas até nova consulta ou importação.


Visão geral usa a data prevista de entrega ou retirada, inclusive o gráfico e a situação operacional. Faturamento continua exigindo NF válida e status elegível. Pedido faturado em 28/12 para entrega em 29/12 entra em 29/12. Demais abas conservam suas bases atuais. Admin (conta administrativa) recebe automaticamente todas as nove permissões do Dashboard; os demais perfis continuam com concessões individuais, respeitando lojas e sessão.


### Dashboard — abertura e fechamento
Visão geral: pedidos habilitados ainda não faturados e seu valor atual aparecem junto aos faturados, sem somar ao faturamento. Turnos: uma tabela por data prevista; habilitados = faturados + a faturar. Comparação dos motoristas abrange todos os canais; diferença não comprova erro. Conciliação confere valor final das linhas + taxa − desconto total de produtos − cashback, não confirma pagamento ou entrega. Resumo diário: Abertura (previsão dos habilitados) ou Fechamento (resultado dos faturados), ambos por data prevista e com última importação concluída vinculada aos pedidos das lojas selecionadas, em horário de Brasília. Fechamento: valores inicial e final do mesmo conjunto, redução ou acréscimo, pedidos pendentes, itens e volumes (unidades + KG), rupturas integrais por falta, excluindo integralmente pedidos com cesta. Taxa de ruptura = linhas integralmente removidas por falta / linhas originalmente solicitadas com quantidade positiva em pedidos sem cesta. Rupturas e carga efetiva do fechamento dependem de permissão Produtos; valores ausentes são sinalizados. Fechamento parcial é identificado.


### Período padrão do Dashboard
Ao abrir o Dashboard ou clicar em Limpar, o período padrão vai do primeiro dia do mês atual até hoje, no horário de Brasília, independentemente da última data disponível na base. Pedidos futuros continuam consultáveis por seleção manual; a cobertura da base continua mostrando a última data importada.
