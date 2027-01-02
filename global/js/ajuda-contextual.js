'use strict';
// Guia contextual sob demanda: sem imagens pesadas ou requisições adicionais na navegação.
// Documentação completa mantida no GitHub da mesma branch de desenvolvimento.
(function iniciarAjudaContextual(){
  const conteudo={
    home:{titulo:'Tela inicial',passos:[
      ['Módulos','Escolha uma função nos cartões. Apenas os módulos autorizados para o seu perfil serão exibidos.'],
      ['Agenda e solicitações','Consulte os compromissos próximos e as solicitações pendentes. Utilize o atalho da seção para abrir os detalhes.'],
      ['Acesso rápido','Os aplicativos independentes também podem ser abertos pela página de entrada; cada serviço mantém suas próprias regras de autenticação.']
    ]},
    solicitacoes:{titulo:'Solicitações DEV, TRC e EST',passos:[
      ['Consultar','Filtre por pedido, período, loja ou situação para localizar a solicitação.'],
      ['Criar','Use Nova devolução / troca e confira pedido, cliente, nota fiscal e produtos antes de salvar.'],
      ['Alterações','Edições e estornos obedecem ao status e às permissões; a pesquisa não altera automaticamente os produtos do pedido original.']
    ]},
    entregas:{titulo:'Gerenciar entregas',passos:[
      ['Consultar','Selecione a loja, o período e os filtros disponíveis.'],
      ['Lançar','Confira o motorista, o ajudante e os valores. O relatório de entregas não substitui o sistema comercial.'],
      ['Impressão','Use o relatório de conferência conforme as permissões do setor.']
    ]},
    producao:{titulo:'Produção e separação',passos:[
      ['Pedidos','As consultas operacionais iniciam em Hoje; selecione Amanhã quando necessário. Alternar telas já consultadas pode reutilizar dados da sessão. Use o botão Atualizar dados no topo da Produção para consultar novamente e confira a hora da última leitura. Gravações e sincronizações críticas continuam automáticas.'],
      ['Designar','Confira rotas, grupos, pedidos e produtos antes de enviar uma designação. Uma designação já enviada não deve ser recalculada ao mudar um pedido comercial.'],
      ['Sincronização do coletor','Uma resposta HTTP indica que o servidor respondeu, não necessariamente que confirmou o envio. Confira o código de erro e a fila; não apague os dados locais.'],
      ['Pendências de pedidos','Admin ou perfil operacional com Gerenciar pendências de pedidos e Consultar pedidos: Produção → Pendências. Use Baixar extensão 0.5.1 na Central para instalar o pacote ZIP. Importe o JSON da extensão v0.5.1 ou compatível. Quantidades ausentes usam referência proporcional editável, inclusive peso. Confira preços e alternativas; o cliente responde um item por vez e pode buscar outro produto por descrição no departamento ou escrever sua preferência. A página exibe cronômetro, preço unitário/kg sem quantidade sugerida e revisão final. A busca deve ser por produto semelhante; outra opção ou observação pode ser escrita no campo abaixo. Se disponível, a equipe inclui a nova opção; caso contrário, cancela o item pendente. As observações ficam no histórico. Importe em janela, use Ver para respostas e Enviar / recuperar link enquanto vigente. O WhatsApp de retorno é configurado pelo Admin na tela inicial da Central, botão Configurar WhatsApp, por loja e sem gerar link; o envio abre mensagem pronta para revisão. Conferência completa é somente leitura para perfis autorizados. Consulta independente de pendências pelo número mostra apenas decisões e produtos, sem dados pessoais ou texto livre. Consulte a fila por data e loja ou digite o número exato do pedido. Candidatos do coletor entram pré-selecionados. Confira as quantidades, busque sugestões do catálogo e confirme preço e disponibilidade. Cole texto com SKUs ou use OCR local quando disponível. Confira o destinatário antes de gerar e enviar o link e atualize as respostas manualmente. Links cancelados, vencidos ou de pedidos cancelados/arquivados não aceitam respostas. Marcar como processado não altera o pedido.'],
      ['Preferência de troca no coletor','Cada pedido exibe Cancelar o item, Autorizado ou Entre em contato, conforme Rotas. Cancelar item oculta a nova sugestão na falta; a quantidade e o motivo continuam disponíveis. Preferência ausente, inclusive em pedidos complementares, é Entre em contato. Nunca significa autorização.'],
      ['Coletor e açougue','O coletor registra a execução física e o tablet do açougue acompanha o preparo. Etiquetas de balança também identificam produtos vendidos por unidade: em UN, conte unidades inteiras; em KG, informe o peso real. O campo variável da etiqueta não define quantidade. No tablet, a fila continua automática (30 segundos com trabalho ou pendências e 60 segundos quando vazia e confirmada); os totais históricos são informativos, atualizados aproximadamente a cada três minutos, após registros ou com Atualizar. Consulte Histórico para os detalhes. Um encerramento recusado permanece visível e só é repetido automaticamente após dois minutos, ou antes se houver alteração na fila; Atualizar permite tentar de imediato.'],
      ['Impressão','Mapas e listas são auxiliares de conferência; o faturamento permanece no sistema comercial.']
    ]},
    colaboradores:{titulo:'Colaboradores, férias e folgas',passos:[
      ['Consulta','Escolha a aba Colaboradores, Férias, Folgas ou Agenda. Use os filtros de loja e período.'],
      ['Férias e folgas','Períodos em andamento e próximos aparecem antes dos já encerrados; verifique as datas individuais ao editar.'],
      ['Registros e jornadas','Abra a ficha do colaborador para consultar o histórico, a jornada e os registros disponíveis ao seu perfil.'],
      ['Permissões','Eventos de agenda não concedem acesso a registros funcionais reservados ao RH.']
    ]},
    agenda:{titulo:'Agenda interna',passos:[
      ['Consulta','Use os filtros, o calendário ou Eventos em lista para encontrar um compromisso.'],
      ['Detalhes','Abra os detalhes de um evento para consultar o responsável principal, participantes e observações disponíveis.'],
      ['Editar e excluir','As opções só aparecem quando o servidor autoriza o usuário a alterar aquele evento. Séries e ocorrências isoladas possuem regras diferentes.'],
      ['Agenda externa','Itens sincronizados com o Google são apenas para consulta e devem ser modificados na origem.']
    ]},
    acessos:{titulo:'Central administrativa',passos:[
      ['Cadastros','Gerencie vínculos de funcionários, cargos, perfis e lojas conforme a sua autorização.'],
      ['Revisão','Confira o escopo das lojas antes de salvar permissões. As alterações devem ser validadas pelo servidor.'],
      ['Segurança','Não compartilhe senhas, códigos individuais nem credenciais administrativas.']
    ]},
    horas:{titulo:'Cálculo de horas',passos:[
      ['Jornada','Informe entrada, intervalo e saída de acordo com a escala vigente.'],
      ['Resultado','Confira as horas trabalhadas e eventuais diferenças; o cálculo é um auxiliar e não altera a folha.']
    ]},
    dashboard:{titulo:'Dashboard',passos:[
      ['Abertura e fechamento','Visão geral: pedidos habilitados ainda não faturados e seu valor atual aparecem junto aos faturados, sem somar ao faturamento. Atendimentos por turno: uma tabela pela data prevista; habilitados = faturados + a faturar. Comparação dos motoristas usa todos os canais; diferença não comprova erro. Conciliação confere matematicamente valor final das linhas + taxa − desconto total de produtos − cashback; não comprova pagamento. Resumo diário: selecione Abertura (previsão) ou Fechamento (resultado dos faturados pela data prevista). Ambos mostram a última importação concluída vinculada aos pedidos das lojas selecionadas, em horário de Brasília. Fechamento mostra valor inicial/final do mesmo conjunto, redução ou acréscimo, pedidos pendentes e rupturas integrais de produtos não encontrados, excluindo todo pedido com cesta; taxa = ocorrências / linhas originalmente solicitadas com quantidade positiva em pedidos sem cesta. Acesso a Produtos é necessário para visualizar rupturas; dados ausentes não viram zero. Fechamento parcial é sinalizado.'],
      ['Admin','A conta administrativa recebe automaticamente as permissões do Dashboard. Outros perfis dependem de habilitação na Central administrativa.'],
      ['Visão geral — data prevista','Visão geral: todo o recorte usa data prevista de entrega ou retirada (data_prevista), inclusive gráficos, movimentação, descontos e situação operacional. NF válida e status elegível continuam obrigatórios para faturamento; pedidos sem previsão não são atribuídos a um dia. Ex.: NF 28/12, entrega 29/12: contabilizado em 29/12. As demais abas preservam seus critérios atuais, identificados no aviso. A previsão WhatsApp considera pedidos pagos ou POS a receber no atendimento, habilitados para separação ou já em etapas posteriores, inclusive sem NF. Consultas por base de data são reaproveitadas até nova consulta ou importação.'],
      ['Produtos e cestas','Todo pedido com cesta é analisado integralmente em Composições; faturamento = valor final do pedido, sem estimativas. Os demais produtos aparecem nos detalhes.'],
      ['Separadores, turnos e comissões','Produtividade usa a coluna SEPARADORES de Rotas, por chapa e data NF, sem duplicar pedidos com múltiplos nomes. Entregas apresenta turno e comissões registradas quando autorizado. Composições apresenta o valor efetivo do pedido com cesta, sem atribuir automaticamente inclusões à cesta e sem somar novamente ao faturamento.'],
      ['Rupturas e entregadores','Em Produtos, Relatório de rupturas (PDF) lista todos os SKUs com faltas integrais por departamento, com paginação automática, por data prevista de entrega ou retirada, em pedidos faturados. Taxa de falta = faltas / linhas solicitadas. Exclusões em página separada; estoque C5 manual opcional por loja. Em Entregas, consulte motoristas e ajudantes por loja, sem somar as funções.'],
      ['Rotina diária','Resumo diário: selecione a data prevista de entrega ou retirada (hoje por padrão) e a loja; copie a previsão para WhatsApp. Inclui pedidos pagos ou POS a receber no atendimento, habilitados para separação ou já em etapas posteriores, mesmo sem NF. Exclui pagamentos on-line não confirmados, pedidos em análise e cancelados. Itens são linhas ativas; volumes são a soma das quantidades em UN e KG, com até três casas decimais. Não é faturamento efetivo. Importar pedidos abre a mesma rotina de Produção, apenas para quem possui autorização de importação. Selecione Completo e Rotas da mesma extração, valide, confirme e feche para atualizar os indicadores.'],
      ['Manual e bases de cálculo','Abra Manual do Dashboard no topo da janela para consultar fórmulas, exemplos, percentuais e regras por aba. Os cartões distinguem faturamento, comparação e cobertura; use Conciliação para investigar diferenças.'],
      ['Permissões','Colaboradores: grupo Dashboard com acesso geral, abas independentes e gestão de grupos. A gestão de grupos compartilhados exige escopo global. O acesso respeita as lojas autorizadas.'],
      ['Leitura e receitas','Tabelas com dez registros por página; ações na primeira coluna. Em Composições, a receita genérica de cada modelo aparece logo após as cestas, com quantidade por cesta e total do pedido. A receita atual não confirma atendimento histórico.'],
      ['Gráficos e grupos','Os gráficos exibem valor e participação na base indicada. No Acompanhamento, Gerenciar grupos abre uma janela própria; Novo grupo ou Editar substitui a lista pelo cadastro, com catálogo, remoção individual e inclusão em lote. Voltar para grupos retorna à lista. Salve para aplicar.'],
      ['Acompanhamento','Selecione departamento, grupo ou pesquise SKU, EAN ou descrição. Consulte as vendas por data da NF e confira as linhas por pedido. Administradores com escopo global e consulta de produtos gerenciam grupos comerciais independentes de Produção.'],
      ['Composições','Consulte o valor efetivo dos pedidos com cesta por modelo. Pedidos com vários modelos ficam separados. Clique em Conferir para ver cestas, outros produtos originais e inclusões. Não é necessário cadastrar equivalências.'],
      ['Filtros','Escolha uma loja autorizada e um período de até 93 dias. Ao abrir o Dashboard ou clicar em Limpar, o período padrão vai do primeiro dia do mês atual até hoje, no horário de Brasília, independentemente da última data disponível na base. Pedidos futuros continuam consultáveis por seleção manual; a cobertura da base continua mostrando a última data importada. Os filtros são aplicados no servidor.'],
      ['Visão geral','Vendas usam pedidos faturados por data da NF. Valor inicial e final comparáveis usam pedidos com ambos os valores informados. Observe a cobertura; pedidos sem valor não entram no tíquete. Nota fiscal e pagamento são indicadores distintos.'],
      ['Comercial','Rankings por valor conhecido, bairros e clientes identificados. CPF não é exibido. Primeiras compras, canais e bandeiras aguardam integração.'],
      ['Produtos','UN e KG são separados; cortes não equivalem a ruptura. Pedidos com cesta são isolados nos rankings de cortes, inclusões e variações por peso; vendas por SKU permanecem integrais. Variação = final menos inicial. Clique nos cabeçalhos para ordenar. Os cálculos comerciais consideram Entregue, Pronto para entrega e Disponível para retirada, com NF numérica não zerada e data de emissão no período.'],
      ['Entregas','Compare a conclusão dos pedidos importados e os lançamentos dos motoristas de todos os canais, incluindo Televendas. O saldo não é divergência. Sem lançamento não significa zero entregas.'],
      ['Conciliação','Veja pedidos conciliados, divergentes e pendentes. Trocas, devoluções e estornos são separados por data de solicitação e status atual, com valores de EST, vínculos e motivos. Não reduzem automaticamente o faturamento.']
    ]},
    produtos:{titulo:'Cadastro de Produtos e Cestas',passos:[
      ['Pendentes de cadastro','Abra a guia para consultar produtos ausentes do catálogo. Use Buscar pendências para atualizar ou pesquisar; Limpar volta à lista completa. A consulta não é feita ao abrir a tela principal de Produtos.'],
      ['Consultar produtos','Pesquise por nome, SKU ou EAN; filtre por departamento e unidade. Os resultados são exibidos alfabeticamente, até 25 por página. Use Limpar para reiniciar os filtros.'], 
      ['Novo cadastro','Escolha Unidade ou Kg na lista. Selecione um departamento existente ou use + Novo departamento, ao lado de Cadastrar produto, para incluir outro (somente administrador).'],
      ['Editar produto','Em Consultar, encontre o produto e clique em Editar. Altere EAN, descrição, unidade ou departamento. O SKU permanece fixo para preservar vínculos.'],
      ['Excluir produto','Em Consultar, use Excluir. Produtos com pedidos, cestas ou vínculos de produção não podem ser excluídos. Quando permitido, confirme digitando o SKU exato.'], 
      ['Importação CSV','Para unidade, use UNIDADE ou PESO. São os valores já utilizados no banco; os rótulos Unidade e Kg são apenas mais claros na tela.'], 
      ['Composição genérica','Pesquise a cesta pelo nome ou SKU. No peso, a vírgula acompanha a digitação: 1 → 0,001 kg; 12 → 0,012 kg; 150 → 0,150 kg; 1500 → 1,500 kg. O total é atualizado na hora. Quantidades e volumes são inteiros; a capa-fardo não conta nos totais.'],  
      ['Imprimir A4','Use a composição genérica ou confira os SKUs comerciais antes da impressão; a impressão A4 reúne a composição em uma folha quando couber.'],
      ['Etiquetas Argox','Selecione composição genérica ou produtos com marca. A impressão agora é exclusivamente preta sobre fundo branco, sem cinza, sombras ou linhas duplicadas, no tamanho de referência (104,1 × 152,4 mm). Imprima 1 página por folha, em tamanho real (100%) e sem margens, se o rolo tiver essas medidas. Para cestas de até 20 itens mais a capa-fardo, o portal ajusta o espaçamento e mede as linhas reais sem reduzir a fonte abaixo de 9 pt; se não couber, orienta A4. Imprima só uma etiqueta para conferir o resultado.'], 
      ['Faturamento','O cadastro de cesta não desmembra automaticamente pedidos nem altera os itens a faturar.']
    ]}
  };
  const btn=document.getElementById('portalManualAjuda');if(!btn)return;
  let dlg=null,caixa=null;
  const titulo=()=>{
    if(document.getElementById('painelDashboard')?.hidden===false)return 'dashboard';
    if(document.getElementById('painelProdutos')?.hidden===false)return 'produtos';
    const pares=[['painelAgendaReal','agenda'],['painelColaboradoresReal','colaboradores'],['painelProducao','producao'],['painelEntregas','entregas'],['painelSolicitacoes','solicitacoes'],['painelAcessos','acessos'],['painelHorasIntegrado','horas']];
    for(const [id,pagina] of pares)if(document.getElementById(id)?.hidden===false)return pagina;
    return 'home';
  };
  function abrir(pagina){
    const guia=conteudo[pagina]||conteudo.home;
    if(!dlg){
      dlg=document.createElement('dialog');dlg.className='ajuda-contextual-dialog dialogAmplo modal-operacional-dev';
      dlg.setAttribute('aria-labelledby','ajudaContextualTitulo');
      const cab=document.createElement('div');cab.className='ajuda-contextual-cab';
      const h=document.createElement('h2');h.id='ajudaContextualTitulo';
      const fechar=document.createElement('button');fechar.type='button';fechar.className='sec';fechar.textContent='Fechar';fechar.onclick=()=>dlg.close();
      cab.append(h,fechar);
      caixa=document.createElement('div');caixa.className='ajuda-contextual-conteudo';
      dlg.append(cab,caixa);document.body.append(dlg);
    }
    dlg.querySelector('h2').textContent='Ajuda · '+guia.titulo;
    caixa.replaceChildren();
    const introd=document.createElement('p');introd.textContent='Instruções da página aberta. O que aparece no portal depende das permissões do seu perfil e da loja selecionada.';
    caixa.append(introd);
    for(const [assunto,descricao] of guia.passos){
      const sec=document.createElement('section'),h=document.createElement('h3'),p=document.createElement('p');
      h.textContent=assunto;p.textContent=descricao;sec.append(h,p);caixa.append(sec);
    }
    const full=document.createElement('a');full.textContent='Abrir manual completo em PDF';
    full.href='docs/MANUAL-DO-USUARIO.pdf';full.target='_blank';full.rel='noopener noreferrer';full.className='sec ajuda-contextual-link';
    caixa.append(full);
    dlg.showModal();
  }
  btn.addEventListener('click',e=>{e.preventDefault();abrir(titulo());});
  document.addEventListener('portal-ajuda-contextual',e=>abrir(e.detail?.pagina||titulo()));
  window.portalAjudaContextual={abrir};
})();
