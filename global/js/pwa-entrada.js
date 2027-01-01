// Canonicaliza a entrada de diretório sem nova navegação ou perda de parâmetros.
(() => {
  const atual = new URL(location.href);
  if (!atual.pathname.endsWith('/')) return;
  atual.pathname += 'index.html';
  try { history.replaceState(history.state, '', atual.href); } catch (_) {}
})();
