'use strict';

// Identificador editorial independente da versão técnica. Alterar somente em mudanças significativas.
// Manter o mesmo id em hotfixes; revisar o conteúdo na preparação de cada lançamento.
const PORTAL_COMUNICADO_ATUAL = {
  "id": "2026-12-v740-dashboard-coletor",
  "titulo": "Novidades do Portal Bigmais em Casa — 7.4.0",
  "introducao": "Novos indicadores e relatórios, melhorias no coletor e preservação das funcionalidades existentes.",
  "blocos": [
    [
      "Dashboard e permissões",
      [
        "Indicadores por loja e período: Visão geral, Comercial, Produtos, Produtividade, Entregas, Conciliação, Composições e Acompanhamento.",
        "Acessos editáveis; histórico dos separadores depende da reimportação da coluna SEPARADORES.",
        "Importação de pedidos, resumo WhatsApp diário, volumes UN + KG, turnos, comissões, grupos e análise integral de cestas."
      ]
    ],
    [
      "Produtos e rupturas",
      [
        "Relatório PDF completo por departamento, pela data prevista de entrega ou retirada dos pedidos faturados; sem pedidos com cesta.",
        "Taxa de falta e participação no departamento com denominadores explícitos; estoque C5 opcional manual, por loja e data.",
        "Faturamento efetivo integral dos pedidos com cesta, sem estimativa de componentes; pendências, ações de Produtos e cache preservados."
      ]
    ],
    [
      "Coletor e açougue",
      [
        "EAN curto com zeros, etiquetas de balança UN/KG e bloqueio de ambiguidades.",
        "Preferência de troca do cliente, sem nova sugestão em Cancelar item.",
        "Fila offline preservada, timeout de 30 segundos e códigos HTTP explícitos; sem alteração automática de quantidade."
      ]
    ],
    [
      "Cestas e manual",
      [
        "Receitas de referência e impressão Argox monocromática; formato oficial preservado, tentativa compacta de 9 pt e opção A4.",
        "Manual operacional, ajuda e manual de cálculos atualizados.",
        "Importação preserva cancelamento posterior com motivo, sem reabertura de pedidos finalizados."
      ]
    ],
    [
      "Produtos — Pendentes e permissões 7.3.8",
      [
        "Produtos identifica SKUs presentes em pedidos recentes que ainda não estão no catálogo, sem alterar os pedidos.",
        "Na guia Pendentes de cadastro, confira descrição, EAN, unidade e departamento antes de confirmar o cadastro; a pendência desaparece depois da inclusão.",
        "As sete ações de Produtos podem ser editadas em Administração > Acessos: consulta, cadastro/importação, edição, exclusão, departamentos, composições e impressão.",
        "Os acessos atuais são preservados: Admin tem todas as ações; Atendimento mantém consulta e impressão."
      ]
    ],
    [
      "Produtos e permissões — 7.3.7",
      [
        "Administrador: consulta, cadastro, edição, importação, exclusão protegida, composição de cestas e impressão.",
        "Atendimento: consulta, conferência de SKU e impressão, sem permissão para alterar cadastros ou composições.",
        "Etiqueta Argox: impressão genérica em duas colunas, sem SKU vazio, com maior área para descrição e maior espaçamento, preservando preto e branco e controle de altura.",
        "Acesso rápido: os atalhos para Consulta de protocolos, Consulta de separação, App do Coletor e App do Açougue estão disponíveis na entrada do portal."
      ]
    ],
    [
      "Agenda e Coletor — 7.3.6",
      [
        "Agenda: eventos podem incluir participantes adicionais autorizados da mesma loja, sem alterar o responsável principal. Consulte Detalhes na Agenda e em Colaboradores.",
        "Coletor: etiqueta de balança com EAN válido identifica produtos por Unidade ou Kg; o valor variável nunca substitui a quantidade ou o peso real informado.",
        "Manual completo em PDF no portal, com Ajuda contextual por área."
      ]
    ],
    [
      "Produtos e Cestas — 7.3.5",
      [
        "Nova área Produtos para consulta por nome, SKU, EAN, departamento e unidade.",
        "Administradores podem cadastrar, importar, editar e excluir produtos sem vínculos, com auditoria e confirmação de SKU.",
        "Componha cestas, registre pesos com vírgula móvel (150 = 0,150 kg) e imprima A4 ou etiquetas Argox monocromáticas.",
        "Etiquetas Argox comportam até 20 itens se couberem com boa legibilidade. Caso contrário, utilize a impressão A4."
      ]
    ],
    [
      "Organização interna — 7.3.4",
      [
        "Os cálculos de entregas e o Excel de conferência do RH foram organizados em módulo próprio, sem mudança no preenchimento ou nos relatórios.",
        "O acesso à Produção, ao coletor, ao açougue e às demais guias permanece igual."
      ]
    ],
    [
      "Produção mais objetiva — 7.3.3",
      [
        "Pedidos operacionais são consultados no banco apenas para hoje e amanhã, sem varrer outros dias desnecessariamente.",
        "O painel abre em Hoje; Amanhã é uma seleção opcional. As guias históricas mantêm suas opções para conferência.",
        "Produtos de designações em andamento continuam disponíveis mesmo quando o pedido está fora da janela. O coletor, o açougue e o histórico comercial não tiveram seus fluxos alterados.",
        "O atalho Ajuda / Manual aparece no cabeçalho do portal autenticado e abre o guia de utilização atualizado em outra guia."
      ]
    ],
    [
      "Correções 7.3.2",
      [
        "O acesso à Consulta de separação acompanha o mesmo padrão visual dos botões de Produção.",
        "Colaboradores autorizados podem criar e editar eventos na própria ficha, sem obter permissão para cadastrar férias, advertências ou outros registros funcionais em seu nome."
      ]
    ],
    [
      "Estabilidade e designações — 7.3.1",
      [
        "Consultas da produção e gestão do açougue foram otimizadas para evitar carregamentos excessivos.",
        "Designações registram uma cópia imutável no envio; mudanças posteriores no pedido comercial não recalculam as quantidades designadas.",
        "Um pedido cancelado deixa a fila ativa, sem apagar os registros históricos ou as baixas físicas.",
        "Sugestões vinculadas sem resposta do atendimento por 2 horas são encerradas automaticamente. Se necessário, faça um novo envio pela sugestão avulsa manual.",
        "As alternativas já autorizadas pelo cliente não são canceladas por essa regra."
      ]
    ],
    [
      "Gestão do açougue",
      [
        "Acesse Produção > Açougue e use o QR Code para abrir o painel no tablet.",
        "O tablet apresenta os preparos do dia vigente, na ordem de envio das designações, por pedido e produto.",
        "Registre faltas com sugestão opcional. A gestão confirma a autorização, quantidade e corte com o cliente antes de liberar a alternativa prioritária.",
        "Acompanhe faltas, alternativas, contadores diários e histórico. A conclusão automática não finaliza o pedido comercial.",
        "Designações por pedido podem reunir rotas diferentes da mesma loja no açougue, desde que sejam elegíveis para o painel de preparo.",
        "Os acessos ao açougue utilizam as permissões de produção existentes; a habilitação individual de separador é feita no cadastro de colaboradores.",
        "O tablet retoma a sessão e atualiza a fila ao restabelecer a conexão. Quando a consulta falha, as ações de preparo são bloqueadas até nova confirmação.",
        "Sugestões enviadas a partir de um item indisponível permanecem vinculadas à designação; sugestões avulsas continuam disponíveis.",
        "O histórico de designações encerradas preserva os dados registrados no encerramento, mesmo após atualizações do pedido. Designações abertas sem execução podem ser canceladas; as parcialmente executadas podem ser encerradas com justificativa e conferência da sincronização, preservando as baixas existentes."
      ]
    ],
    [
      "Base compartilhada de pedidos",
      [
        "Atualize todos os pedidos das lojas autorizadas com os relatórios Completo e Rotas, pela Produção ou pelas Solicitações.",
        "Pedidos já importados podem ser consultados pelos dois módulos. Reenvios reconhecidos não duplicam pedidos; a ausência em um relatório não exclui registros anteriores.",
        "As regras de elegibilidade, os mapas e as separações existentes permanecem preservados. Use os relatórios mais atuais da mesma extração."
      ]
    ],
    [
      "Trocas e devoluções",
      [
        "Pesquise pelo número do pedido nas lojas autorizadas, com identificação automática da loja e conferência pelo servidor.",
        "Preenchimento dos dados disponíveis do cliente, endereço e nota fiscal, seleção dos produtos importados e consulta às solicitações anteriores.",
        "Documentos incompletos com alternativas de CPF/CNPJ podem ser selecionados após conferência no cadastro de origem, sem confirmação adicional. Notas fiscais zeradas ficam pendentes.",
        "A janela de nova solicitação abre no início do formulário. O cadastro manual permanece disponível quando não houver dados importados.",
        "Correção 7.2.9: conclusão de estornos com comprovante PDF no ambiente oficial e mensagens específicas de rejeição do servidor."
      ]
    ],
    [
      "Produção e coletor — melhorias mantidas",
      [
        "Separação por departamento, grupos personalizados, designações, mapas e relatórios de produção.",
        "Correção 7.2.3: separação por pedido gera uma única designação no portal e no coletor, mesmo com rotas, departamentos e grupos diferentes da mesma loja. As designações anteriores permanecem intactas.",
        "Correção 7.2.4: leitura de EAN com zeros à esquerda, consulta de produtos substitutos por SKU/EAN, etiquetas de balança na busca offline e orientação vertical do coletor instalado.",
        "Correção 7.2.18: restauração da sessão do coletor após atualização da página, com espera limitada pela trava da janela anterior e preservação dos registros locais.",
        "Correção 7.2.17: coletor evita consultas repetidas na entrada e identifica falhas de comunicação sem confundi-las com erros de autenticação.",
        "Correção 7.2.16: designações finalizadas preservam a execução e a listagem de conferência; novas importações atualizam somente o pedido e não reabrem a atividade.",
        "Correção 7.2.15: importação reconhece Pagamento pendente, mantendo esses pedidos bloqueados para separação.",
        "Correção 7.2.14: ajustes de quantidade confirmados na origem são conciliados automaticamente; decisões de substituição do atendimento não impedem a finalização da separação.",
        "Correção 7.2.13: produtos incluídos na conferência são considerados separados pela origem; substituições confirmadas regularizam o corte original sem nova designação.",
        "Correção 7.2.12: regularização de cortes confirmados sem saldo físico, mantendo substituições e retiradas reais sujeitas à conferência.",
        "Correção 7.2.11: filtros de rota/retirada e departamento mostram apenas opções compatíveis com os itens da consulta atual, incluindo data, status e situação.",
        "Correção 7.2.10: elegibilidade de separação configurável pelo administrador, inicialmente com Pagamento autorizado, Em separação e Aguardando liberação; entregues e cancelados bloqueados.",
        "Correção 7.2.8: o coletor não reabre designações finalizadas em dias anteriores ao retomar uma sessão; os registros pendentes de sincronização são preservados.",
        "Correção 7.2.7: histórico de designações acompanha a previsão selecionada, inclui pedidos não elegíveis por padrão e impressão por pedido reúne várias rotas sem quebra obrigatória de página.",
        "Correção 7.2.6: mapas respeitam a seleção de grupos, encerramento administrativo de designações com pedidos fora da separação e histórico do coletor restrito às finalizadas de hoje.",
        "Correção 7.2.5: reforço da orientação vertical com tentativa de bloqueio durante o uso e botão Fixar tela vertical para equipamentos compatíveis. Quando o navegador não permitir, o coletor orienta a desativar a rotação no Android.",
        "Correção 7.2.2: administradores podem acessar Gerenciar grupos de separação nas abas Separação e Designações, inclusive após navegar pelos mapas e relatórios.",
        "Coletor com leitura de etiquetas, quantidades fracionadas, retorno automático do foco, aviso sonoro e fila de sincronização."
      ]
    ],
    [
      "Gestão e operações — melhorias mantidas",
      [
        "Gestão integrada de colaboradores, cargos, vínculos por loja, jornadas e registros funcionais.",
        "Relatórios de entregas e fechamento mensal, consulta individual de motoristas, acompanhamento de solicitações e comunicação por WhatsApp."
      ]
    ],
    [
      "Agenda interna",
      [
        "Novo visual com superfícies neutras, datas destacadas e indicadores discretos por categoria.",
        "O dia atual tem borda especial e marcador Hoje, no computador e no celular.",
        "Feriados nacionais e municipais de Governador Valadares, além de pontos facultativos informativos, nos próximos anos."
      ]
    ],
    [
      "Google Agenda",
      [
        "Preparação da integração de convites da agenda pessoal com o portal. A ativação depende da configuração institucional em produção.",
        "Administradores podem autorizar ou desvincular o e-mail na ficha do colaborador, independentemente da permissão de gerenciar eventos internos.",
        "Os eventos recebidos são somente para consulta e devem ser alterados na agenda de origem. Somente convites de remetentes autorizados são importados; calendários particulares não são acessados."
      ]
    ],
    [
      "Férias e colaboradores",
      [
        "Regras configuráveis de início de férias, repousos, feriados, datas especiais, vigência e histórico de alterações.",
        "Validação de novos períodos, sugestão de data permitida e cálculo de retorno previsto e prazos de aviso e pagamento. O controle integral de períodos aquisitivos e fracionamento ainda depende de conferência pelo RH.",
        "Impressão de relatórios de férias e identificação de férias marcadas, conforme permissões existentes.",
        "Correção 7.1.1: a ficha e os filtros de colaboradores agora identificam o acesso efetivamente habilitado, preservando o histórico.",
        "Correção 7.1.2: mensagens da interface oficial revisadas, inclusive em Produção, nos mapas e no coletor."
      ]
    ],
    [
      "Jornada e acesso",
      [
        "Calculadora adequada à jornada semanal de 42 horas, com referência de 8h24 por dia, intervalo de 1h30 e limite de horas extras de 1h36.",
        "Consulta de dados pelo Meu perfil e acesso ao coletor dentro de Produção."
      ]
    ]
  ],
  "encerramento": "Em caso de dúvidas ou dificuldades, procure o responsável pelo portal."
};

function portalChaveNovidades(ambiente, uid, id) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(ambiente) ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uid || '') ||
      !/^[a-z0-9-]{1,100}$/.test(id || '')) return null;
  return 'bigmais:novidades:'+ambiente+':'+uid.toLowerCase()+':'+id;
}

function portalCriarNovidades({ambiente, identidade, obterStorage, escopo=()=> 'home', doc=document, comunicado=PORTAL_COMUNICADO_ATUAL}) {
  const dialog=doc.getElementById('novidadesPortalDialog');
  const botao=doc.getElementById('novidadesPortalAbrir');
  const corpo=doc.getElementById('novidadesPortalConteudo');
  const confirmar=doc.getElementById('novidadesPortalEntendi');
  const depois=doc.getElementById('novidadesPortalDepois');
  let chaveAberta=null;
  const lidosNaPagina=new Set();
  const modulo=()=>String(escopo()||'home');
  const chave=()=>comunicado?portalChaveNovidades(ambiente,identidade(),comunicado.id+'-'+modulo()):null;
  const mapa=Object.freeze({
    solicitacoes:/solicita|troca|devolu|base compartilhada|pedido/i,
    entregas:/entrega|motorista|rh/i,
    producao:/produ|coletor|açougue|designa|separa|mapa/i,
    agenda:/agenda|colaborador|jornada|férias|folga/i,
    colaboradores:/colaborador|agenda|jornada|férias|folga/i,
    acessos:/acesso|permiss|funcionário|cadastro/i,
    horas:/jornada|hora|rh/i,
    dashboard:/dashboard|ruptura|indicadores|comiss/i,
    produtos:/produto|catálogo|cesta/i
  });
  function blocosAtuais(){
    if(modulo()==='home')return comunicado.blocos;
    const regra=mapa[modulo()];
    return regra?comunicado.blocos.filter(([titulo])=>regra.test(titulo)):[];
  }
  function atualizarEscopo(){
    botao.textContent=modulo()==='home'?'Novidades do portal':'Novidades desta página';
    if(dialog.open)fechar();
  }
  function lido(k){
    if(lidosNaPagina.has(k))return true;
    try{return obterStorage().getItem(k)==='1';}catch{return false;}
  }
  function el(tag,txt){const e=doc.createElement(tag);e.textContent=txt;return e;}
  function montar(){
    const blocos=blocosAtuais();
    corpo.replaceChildren(el('p',modulo()==='home'?comunicado.introducao:
      (blocos.length?'Mudanças relacionadas à página aberta.':'Não há novidades específicas registradas para esta página.')));
    for(const [titulo,itens] of blocos){
      const sec=doc.createElement('section'),ul=doc.createElement('ul');
      sec.append(el('h3',titulo));
      for(const item of itens)ul.append(el('li',item));
      sec.append(ul);corpo.append(sec);
    }
    corpo.append(el('p',comunicado.encerramento));
    doc.getElementById('novidadesPortalTitulo').textContent=modulo()==='home'?comunicado.titulo:'Novidades desta página';
  }
  function abrir(manual=false){
    const k=chave();
    botao.hidden=!k;
    if(!k||dialog.open||(!manual&&lido(k)))return false;
    montar();chaveAberta=k;
    try{dialog.showModal();corpo.scrollTop=0;return true;}
    catch{chaveAberta=null;return false;}
  }
  function fechar(){
    chaveAberta=null;
    if(dialog.open)dialog.close();
  }
  function reconhecer(){
    const k=chave();
    if(k&&k===chaveAberta){
      lidosNaPagina.add(k);
      try{obterStorage().setItem(k,'1');}catch{}
    }
    fechar();
  }
  botao.addEventListener('click',()=>abrir(true));
  confirmar.addEventListener('click',reconhecer);
  depois.addEventListener('click',fechar);
  dialog.addEventListener('cancel',e=>{e.preventDefault();fechar();});
  return {abrir,atualizarEscopo,limpar(){fechar();botao.hidden=true;corpo.replaceChildren();}};
}
