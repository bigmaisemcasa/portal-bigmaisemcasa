'use strict';

// Identificador editorial independente da versão técnica. Alterar somente em mudanças significativas.
// Manter o mesmo id em hotfixes; revisar o conteúdo na preparação de cada lançamento.
const PORTAL_COMUNICADO_ATUAL = {
  "id": "2026-12-v710-agenda",
  "titulo": "Novidades do Portal Bigmais em Casa — 7.1.0",
  "introducao": "Nesta atualização, a agenda e a gestão de férias receberam melhorias para facilitar o planejamento da equipe. A disponibilidade dos recursos respeita o perfil e as lojas autorizadas.",
  "blocos": [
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
