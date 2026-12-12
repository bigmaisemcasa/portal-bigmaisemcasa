'use strict';

// Identificador editorial independente da versão técnica. Alterar somente em mudanças significativas.
// Manter o mesmo id em hotfixes; revisar o conteúdo na preparação de cada lançamento.
const PORTAL_COMUNICADO_ATUAL = {
  "id": "2026-12-atualizacao-integrada",
  "titulo": "O Portal Bigmais em Casa está de cara nova!",
  "introducao": "Esta atualização reúne melhorias para tornar a rotina mais organizada, rápida e segura. Confira as principais novidades. Os recursos disponíveis dependem do seu perfil e das lojas autorizadas.",
  "blocos": [
    [
      "Produção e separação",
      [
        "Importação de pedidos por CSV, acompanhamento da produção e separação por departamento.",
        "Designação de itens a diferentes separadores; grupos personalizados de produtos por loja e departamento, como balcão e fatiados.",
        "Filtros pesquisáveis de pedidos, produtos e grupos, com seleção múltipla; pedidos elegíveis como padrão e atalhos de previsão de ontem, hoje e amanhã.",
        "Três modelos de mapas (Completo, Detalhado e Produção), relatórios de conferência, acompanhamento das alterações de pedidos e diagnóstico operacional."
      ]
    ],
    [
      "Coletor",
      [
        "Acesso individual e orientação de primeiro acesso; leitura de códigos e etiquetas de produtos de peso.",
        "Digitação de quantidades fracionadas, indicação de unidades quando informadas, retorno automático do foco à leitura e aviso sonoro.",
        "Continuidade de trabalho em situações de conexão instável, fila local e sincronização; acompanhamento administrativo da comunicação dos equipamentos."
      ]
    ],
    [
      "Colaboradores e cargos",
      [
        "Gestão integrada de colaboradores, cargos funcionais, vínculos por loja e ficha individual.",
        "Jornadas semanais com vigência, registros funcionais com histórico, filtros de situação e ações rápidas para cadastrar registros ou eventos.",
        "Organização da administração e dos perfis, respeitando as permissões e lojas já autorizadas."
      ]
    ],
    [
      "Agenda interna",
      [
        "Agenda mensal e lista de eventos, prévia na página inicial e consulta sem sair da ficha do colaborador.",
        "Cadastro de eventos recorrentes, edição ou cancelamento de ocorrências e séries, com integração aos registros funcionais."
      ]
    ],
    [
      "Entregas e fechamento",
      [
        "Seleção pesquisável de entregadores e melhorias nos filtros, relatórios e consultas.",
        "Fechamento mensal por loja, diagnóstico de inconsistências, preenchimento de chapa ausente quando permitido, reabertura controlada e situação para o RH."
      ]
    ],
    [
      "Solicitações e comunicação",
      [
        "Melhorias nas devoluções, trocas e estornos, horários dos registros, documentos e canhotos.",
        "Acompanhamento simplificado das solicitações e consulta completa quando disponível; link de acompanhamento separado da mensagem, com opção de copiar.",
        "Melhorias nos filtros e na comunicação por WhatsApp."
      ]
    ],
    [
      "Acesso e segurança",
      [
        "Cadastro e recuperação de acesso, renovação de sessão e retorno à área autorizada após recarregar a página.",
        "Permissões conforme perfil e loja, com proteção dos documentos e registros; novas funcionalidades não concedem acesso automaticamente."
      ]
    ],
    [
      "Interface e desempenho",
      [
        "Melhor organização de telas, menus, janelas, botões, filtros e contraste em computador e celular.",
        "Consultas e listas otimizadas, pesquisa mais fluida, paginação e reaproveitamento dos dados em memória para reduzir processamento desnecessário."
      ]
    ],
    [
      "Novidades do portal",
      [
        "A partir desta atualização, mudanças significativas serão apresentadas neste aviso. Consulte-o novamente pelo botão Novidades do portal."
      ]
    ]
  ],
  "encerramento": "Obrigado por utilizar o Portal Bigmais em Casa. Em caso de dúvidas ou dificuldades, procure o responsável pelo portal."
};

function portalChaveNovidades(ambiente, uid, id) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(ambiente) ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uid || '') ||
      !/^[a-z0-9-]{1,100}$/.test(id || '')) return null;
  return 'bigmais:novidades:'+ambiente+':'+uid.toLowerCase()+':'+id;
}

function portalCriarNovidades({ambiente, identidade, obterStorage, doc=document, comunicado=PORTAL_COMUNICADO_ATUAL}) {
  const dialog=doc.getElementById('novidadesPortalDialog');
  const botao=doc.getElementById('novidadesPortalAbrir');
  const corpo=doc.getElementById('novidadesPortalConteudo');
  const confirmar=doc.getElementById('novidadesPortalEntendi');
  const depois=doc.getElementById('novidadesPortalDepois');
  let chaveAberta=null;
  const lidosNaPagina=new Set();
  const chave=()=>comunicado?portalChaveNovidades(ambiente,identidade(),comunicado.id):null;
  function lido(k){
    if(lidosNaPagina.has(k))return true;
    try{return obterStorage().getItem(k)==='1';}catch{return false;}
  }
  function el(tag,txt){const e=doc.createElement(tag);e.textContent=txt;return e;}
  function montar(){
    corpo.replaceChildren(el('p',comunicado.introducao));
    for(const [titulo,itens] of comunicado.blocos){
      const sec=doc.createElement('section'),ul=doc.createElement('ul');
      sec.append(el('h3',titulo));
      for(const item of itens)ul.append(el('li',item));
      sec.append(ul);corpo.append(sec);
    }
    corpo.append(el('p',comunicado.encerramento));
    doc.getElementById('novidadesPortalTitulo').textContent=comunicado.titulo;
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
  return {abrir,limpar(){fechar();botao.hidden=true;corpo.replaceChildren();}};
}
