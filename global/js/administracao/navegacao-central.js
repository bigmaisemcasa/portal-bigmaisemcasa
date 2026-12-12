(() => {
  'use strict';

  const painel = document.getElementById('painelAcessos');
  const menu = document.getElementById('centralNavegacao');
  if (!painel || !menu) return;

  const atalhos = [...menu.querySelectorAll('[data-central-destino]')];
  const destinos = atalhos.map((botao) => ({
    botao,
    alvo: document.getElementById(botao.dataset.centralDestino),
  }));

  function visivel(alvo) {
    return (
      !!alvo &&
      !painel.hidden &&
      !alvo.closest('[hidden]') &&
      getComputedStyle(alvo).display !== 'none'
    );
  }

  function disponivel(alvo) {
    return visivel(alvo) && !alvo.disabled;
  }

  function atualizar() {
    let total = 0;
    for (const { botao, alvo } of destinos) {
      const mostrar = visivel(alvo);
      botao.hidden = !mostrar;
      botao.disabled = mostrar && !disponivel(alvo);
      if (mostrar) total++;
    }
    menu.hidden = total === 0;
  }

  for (const { botao, alvo } of destinos) {
    botao.addEventListener('click', () => {
      if (!disponivel(alvo)) return;
      if (alvo.tagName === 'BUTTON') {
        alvo.click();
        return;
      }
      const titulo = alvo.querySelector('h2, h3') || alvo;
      titulo.setAttribute('tabindex', '-1');
      titulo.focus({ preventScroll: true });
      alvo.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
  }

  // A navegação apenas acompanha a visibilidade definida pelos controladores.
  // Não concede permissões nem modifica os painéis originais.
  const observador = new MutationObserver(atualizar);
  observador.observe(painel, { attributes: true, attributeFilter: ['hidden'] });
  for (const { alvo } of destinos) {
    for (let elemento = alvo; elemento && elemento !== painel; elemento = elemento.parentElement) {
      observador.observe(elemento, {
        attributes: true,
        attributeFilter: ['hidden', 'disabled', 'class', 'style'],
      });
    }
  }
  atualizar();
})();
