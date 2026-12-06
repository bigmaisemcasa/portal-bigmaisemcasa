(() => {
  const $=id=>document.getElementById(id),grade=$('grade-modulos-home'),sair=$('btn-sair-dev'),host=$('modulos-abertos');
  const rotas=Object.freeze({solicitacoes:'solicitacoes/index.html',entregas:'entregas/lancamentos-dev.html',admin:'admin/usuarios.html',horas:'horas/index.html'});
  const titulos={solicitacoes:'DEV / TRC / EST',entregas:'Entregas',admin:'Usuários (Admin)',horas:'Cálculo de Horas'};
  const descricoes={solicitacoes:'Devoluções, Trocas e Estornos',entregas:'Lançamento e acompanhamento de entregas',admin:'Cadastro e gerenciamento de acessos',horas:'Simulação de saída, jornada 07h20 e hora extra'};
  const quadros=new Map();let sessao=null,token=null,ultima=0,consultando=false,encerrando=false,ativo='';
  const permitido=(id,d=sessao)=>!!d&&(id==='horas'||id==='admin'&&d.permissoes.admin===true||id==='solicitacoes'&&d.permissoes.solicitacoes===true||id==='entregas'&&(d.permissoes.admin===true||d.permissoes.entregas===true));
  const valida=()=>!!token&&devAuthLer()?.token===token;
  window.devPortalRetencao=w=>!encerrando&&valida()&&[...quadros.values()].some(f=>f.contentWindow===w);
  window.devPortalVisivel=w=>!document.hidden&&valida()&&quadros.get(ativo)?.contentWindow===w;
  function limparQuadros(){for(const f of quadros.values())f.remove();quadros.clear();ativo='';host.hidden=true;document.body.classList.remove('modulo-aberto-dev');}
  function irLogin(){limparQuadros();sessao=null;token=null;grade.hidden=true;location.replace('index.html?sessao=encerrada');}
  function render(d){
    $('nome-usuario-logado').textContent=String(d.usuario.nome);$('detalhe-usuario-logado').textContent=[d.usuario.cargo,...d.lojasAutorizadas].join(' • ');grade.replaceChildren();
    for(const id of ['solicitacoes','entregas','horas','admin']){
      if(id==='producao'?!d.permissoes.producao:!permitido(id,d))continue;
      const card=document.createElement(id==='producao'?'div':'a');card.className='card-modulo';if(id==='producao'){card.setAttribute('aria-disabled','true');}else{card.href=rotas[id];card.addEventListener('click',e=>{if(e.button===0&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();abrir(id,true);}});}
      const t=document.createElement('strong'),s=document.createElement('small');t.textContent=titulos[id]||'Atividades operacionais';s.textContent=descricoes[id]||'Controle e acompanhamento de atividades operacionais — em breve';card.append(t,s);grade.append(card);
    }
    $('aviso-home-dev').textContent='Acesso conforme seu perfil e suas lojas autorizadas.';grade.hidden=false;
  }
  function sairDoModulo(){const f=quadros.get(ativo);if(f)f.hidden=true;}
  function abrirDireto(id){if(permitido(id)&&valida())location.assign(rotas[id]);else abrir('',true);}
  function abrir(id,registrar=false){
    if(!valida()){irLogin();return;}if(id&&!permitido(id))id='';if(id===ativo)return;
    sairDoModulo();ativo=id;
    if(id){let f=quadros.get(id);if(!f){f=document.createElement('iframe');f.title=titulos[id];f.className='modulo-retido-dev';f.hidden=true;quadros.set(id,f);
      f.addEventListener('load',()=>{try{const url=new URL(f.contentWindow.location.href),raiz=new URL('.',location.href);if(url.origin!==raiz.origin||!url.pathname.startsWith(raiz.pathname)){f.remove();quadros.delete(id);if(ativo===id)abrirDireto(id);return;}
        if(url.pathname===new URL('index.html',raiz).pathname){irLogin();return;}if(url.pathname!==new URL(rotas[id],raiz).pathname){f.remove();quadros.delete(id);if(ativo===id)abrirDireto(id);return;}
        f.contentDocument.addEventListener('click',e=>{if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const a=e.target.closest('a[href]');if(!a||a.target&&a.target!=='_self')return;const u=new URL(a.href);if(u.origin!==raiz.origin)return;
          if(u.pathname===new URL('home.html',raiz).pathname||(id==='horas'&&u.pathname===new URL('index.html',raiz).pathname)){e.preventDefault();abrir('',true);return;}const alvo=Object.keys(rotas).find(k=>u.pathname===new URL(rotas[k],raiz).pathname);if(alvo&&alvo!==id){e.preventDefault();abrir(alvo,true);}
        });
      }catch(_){f.remove();quadros.delete(id);if(ativo===id)abrirDireto(id);}});
      f.src=rotas[id];host.append(f);}f.hidden=false;host.hidden=false;document.body.classList.add('modulo-aberto-dev');
    }else{host.hidden=true;document.body.classList.remove('modulo-aberto-dev');}
    if(registrar)history.pushState(null,'',id?'#'+id:location.pathname+location.search);
  }
  function assinatura(d){return JSON.stringify([d.usuario,d.permissoes,[...d.lojasAutorizadas].sort()]);}
  async function conferir(){
    if(consultando||encerrando)return;const s=devAuthLer();if(!s){irLogin();return;}consultando=true;
    try{const d=await devAuthConsultar();if(encerrando)return;if(!d||devAuthLer()?.token!==s.token){irLogin();return;}
      const mudou=!!sessao&&(token!==s.token||assinatura(sessao)!==assinatura(d));if(mudou)limparQuadros();sessao=d;token=s.token;ultima=Date.now();render(d);if(mudou||!ativo){const destino=location.hash.slice(1);if(permitido(destino))abrir(destino);}
    }catch(_){if(sessao&&valida()){ultima=Date.now()-270000;$('aviso-home-dev').textContent='Não foi possível reconferir a sessão. Nova tentativa em 30 s; operações continuam sujeitas à autorização do servidor.';}else{limparQuadros();sessao=null;token=null;grade.hidden=true;$('aviso-home-dev').textContent='Não foi possível confirmar a sessão. Recarregue para tentar novamente.';}}
    finally{consultando=false;if(!encerrando)sair.disabled=false;}
  }
  sair.addEventListener('click',async()=>{if(encerrando)return;encerrando=true;sair.disabled=true;limparQuadros();grade.hidden=true;const ok=await devAuthSair();location.replace(ok?'index.html':'index.html?saida=local');});
  window.addEventListener('popstate',()=>{if(sessao)abrir(location.hash.slice(1));});
  window.addEventListener('pagehide',()=>{limparQuadros();sessao=null;token=null;grade.hidden=true;});
  window.addEventListener('pageshow',e=>{if(e.persisted)conferir();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(!devAuthLer()){irLogin();return;}if(!sessao||Date.now()-ultima>=300000)conferir();});
  setInterval(()=>{if(!devAuthLer()||token&&!valida()){irLogin();return;}if(!document.hidden&&sessao&&Date.now()-ultima>=300000)conferir();},1000);
  $('versao-home').textContent=`Portal Bigmais em Casa • ${VERSAO_PORTAL}`;conferir();
})();
