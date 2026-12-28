'use strict';
// Guia contextual sob demanda: sem imagens pesadas ou requisições adicionais na navegação.
// Documentação oficial disponível no manual PDF do portal.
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
      ['Pedidos','As consultas operacionais iniciam em Hoje; selecione Amanhã quando necessário.'],
      ['Designar','Confira rotas, grupos, pedidos e produtos antes de enviar uma designação. Uma designação já enviada não deve ser recalculada ao mudar um pedido comercial.'],
      ['Coletor e açougue','O coletor registra a execução física e o tablet do açougue acompanha o preparo. Etiquetas de balança também identificam produtos vendidos por unidade: em UN, conte unidades inteiras; em KG, informe o peso real. O campo variável da etiqueta não define quantidade.'],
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
    produtos:{titulo:'Cadastro de Produtos e Cestas',passos:[
      ['Consultar produtos','Pesquise por nome, SKU ou EAN; filtre por departamento e unidade. Os resultados são exibidos alfabeticamente, até 25 por página. Use Limpar para reiniciar os filtros.'], 
      ['Pendentes de cadastro','Abra a guia para consultar produtos ausentes do catálogo. Use Buscar pendências para atualizar ou pesquisar; Limpar volta à lista completa. A consulta não é feita ao abrir a tela principal de Produtos.'],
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
