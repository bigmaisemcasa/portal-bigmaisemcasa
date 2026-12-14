// Não forçar tela cheia nem interferir em leituras, foco, sessão ou fila offline.
export async function bloquearVertical(tela=globalThis.screen) {
  try {
    if (typeof tela?.orientation?.lock === 'function') {
      await tela.orientation.lock('portrait-primary');
      return true;
    }
    const legado=tela?.lockOrientation || tela?.mozLockOrientation || tela?.msLockOrientation;
    if (typeof legado==='function') return legado.call(tela,'portrait-primary')===true;
  } catch {}
  return false;
}
export async function ativarVertical({tela=globalThis.screen,doc=globalThis.document}={}) {
  // O pedido de tela cheia ocorre exclusivamente em resposta ao botão explícito.
  if (await bloquearVertical(tela)) return true;
  try {
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      const raiz=doc.documentElement;
      const entrar=raiz.requestFullscreen || raiz.webkitRequestFullscreen;
      if (typeof entrar!=='function') return false;
      await entrar.call(raiz);
    }
    return await bloquearVertical(tela);
  } catch { return false; }
}
