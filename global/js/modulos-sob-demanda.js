'use strict';

// Scripts clássicos carregados em ordem, somente na primeira abertura autorizada.
// A lista é fixa: nenhuma URL vem do usuário ou do servidor.
const portalScriptsSobDemanda = Object.freeze({
  produtos: Object.freeze([
    "global/js/produtos/equivalencias.js?v=v740-rc1-20261229",
    "global/js/produtos/gestao-catalogo.js?v=v740-rc1-20261229"
  ]),
  dashboard: Object.freeze([
    "global/js/dashboard/composicoes-pedido.js?v=v740-rc1-20261229",
    "global/js/dashboard/grupos-acompanhamento.js?v=v740-rc1-20261229",
    "global/js/dashboard/acompanhamento.js?v=v740-rc1-20261229",
    "global/js/dashboard/rupturas.js?v=v740-rupturas-completas-20261230",
    "global/js/dashboard/painel.js?v=v740-rupturas-completas-20261230"
  ]),
});

function portalCriarCarregadorModulos(inserir) {
  const scripts = new Map();
  function carregarScript(url) {
    if (!scripts.has(url)) {
      const promessa = Promise.resolve().then(() => inserir(url)).catch(erro => {
        scripts.delete(url);
        throw erro;
      });
      scripts.set(url, promessa);
    }
    return scripts.get(url);
  }
  return async function carregar(grupo) {
    const lista = portalScriptsSobDemanda[grupo];
    if (!Object.hasOwn(portalScriptsSobDemanda, grupo) || !lista) {
      throw Error('Módulo desconhecido.');
    }
    for (const url of lista) await carregarScript(url);
  };
}

const portalCarregarModulo = portalCriarCarregadorModulos(url => new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = url;
  script.async = false;
  script.onload = () => resolve();
  script.onerror = () => {
    script.remove();
    reject(Error('Não foi possível carregar o módulo.'));
  };
  document.head.append(script);
}));

// A geração invalida a abertura ao sair da guia, trocar de sessão ou perder acesso.
// Uma leitura de dados só pode começar depois da autorização e da montagem atuais.
function portalCriarModuloSobDemanda({ grupo, criar, podeAbrir, raiz, carregar = portalCarregarModulo }) {
  let instancia = null, pendente = null, geracao = 0;
  function aviso(texto, repetir = false) {
    const host = raiz();
    if (!host) return;
    const p = document.createElement('p');
    p.className = 'nota';
    p.setAttribute('role', 'status');
    p.textContent = texto;
    host.replaceChildren(p);
    if (repetir) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sec';
      b.textContent = 'Tentar novamente';
      b.onclick = () => abrir();
      host.append(b);
    }
  }
  function abrir() {
    if (!podeAbrir()) return;
    if (instancia) return instancia.abrir();
    if (pendente) return pendente;
    const g = ++geracao;
    const vigente = () => g === geracao && podeAbrir();
    aviso('Carregando módulo…');
    const tarefa = Promise.resolve().then(() => carregar(grupo)).then(() => {
      if (!vigente()) return;
      instancia = criar();
      if (instancia.abrir() === false) {
        instancia = null;
        aviso('Módulo ocupado. Tente novamente.', true);
      }
    }).catch(() => {
      if (vigente()) {
        instancia = null;
        aviso('Módulo indisponível. Confira a conexão e tente novamente.', true);
      }
    }).finally(() => {
      if (g === geracao) pendente = null;
    });
    pendente = tarefa;
    return tarefa;
  }
  function fechar() {
    geracao++;
    pendente = null;
    if (instancia) instancia.fechar();
    else raiz()?.replaceChildren();
  }
  return { abrir, fechar };
}
