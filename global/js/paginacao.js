/* Paginação visual de listas auxiliares. Não modifica dados, formulários ou relatórios. */
(() => {
  const TAMANHO = 10;
  function intervalo(total, pagina) {
    const paginas = Math.max(1, Math.ceil(total / TAMANHO));
    const atual = Math.min(paginas, Math.max(1, Number.isInteger(pagina) ? pagina : 1));
    return { atual, paginas, inicio: (atual - 1) * TAMANHO, fim: Math.min(total, atual * TAMANHO) };
  }
  function instalar(lista) {
    const seletor = lista.dataset.paginar;
    const interno = lista.hasAttribute('data-paginar-interno');
    const nav = document.createElement('div');
    nav.className = 'actions paginacao-dev paginacao-auxiliar-dev';
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Paginação: ' + (lista.dataset.paginacaoRotulo || lista.id));
    nav.hidden = true;
    const anterior = document.createElement('button'),
      proxima = document.createElement('button'),
      status = document.createElement('span');
    anterior.type = proxima.type = 'button';
    anterior.textContent = 'Anterior';
    proxima.textContent = 'Próxima';
    status.setAttribute('role', 'status');
    nav.append(anterior, status, proxima);
    let pagina = 1;
    const itens = () => Array.from(lista.children).filter((el) => el.matches(seletor));
    function atualizar() {
      const linhas = itens(),
        p = intervalo(linhas.length, pagina);
      pagina = p.atual;
      linhas.forEach((el, i) => el.classList.toggle('fora-pagina-dev', i < p.inicio || i >= p.fim));
      if (interno && p.paginas > 1 && nav.parentNode !== lista) lista.append(nav);
      nav.hidden = p.paginas <= 1;
      // aria-disabled evita conflitos com os módulos que habilitam/desabilitam todos os botões.
      anterior.setAttribute('aria-disabled', String(pagina <= 1));
      proxima.setAttribute('aria-disabled', String(pagina >= p.paginas));
      status.textContent = `Página ${pagina} de ${p.paginas} · ${linhas.length ? p.inicio + 1 : 0}–${p.fim} de ${linhas.length}`;
    }
    if (!interno) {
      const ancora =
        lista.closest('.table-scroll,.tabela-wrapper') || lista.closest('table') || lista;
      ancora.after(nav);
    }
    anterior.addEventListener('click', () => {
      if (pagina > 1) {
        pagina--;
        atualizar();
      }
    });
    proxima.addEventListener('click', () => {
      if (pagina < intervalo(itens().length, pagina).paginas) {
        pagina++;
        atualizar();
      }
    });
    // Um campo inválido em uma página não visível deve voltar a aparecer antes do foco nativo.
    let revelandoInvalido = false;
    lista.addEventListener(
      'invalid',
      (ev) => {
        if (revelandoInvalido) return;
        const index = itens().findIndex((el) => el.contains(ev.target));
        if (index >= 0) {
          revelandoInvalido = true;
          pagina = Math.floor(index / TAMANHO) + 1;
          atualizar();
          queueMicrotask(() => {
            revelandoInvalido = false;
          });
        }
      },
      true
    );
    const observer = new MutationObserver((registros) => {
      if (!registros.some((r) => [...r.addedNodes, ...r.removedNodes].some((n) => n !== nav)))
        return;
      if (lista.hasAttribute('data-paginar-reiniciar')) pagina = 1;
      atualizar();
    });
    observer.observe(lista, { childList: true });
    atualizar();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { intervalo };
  if (typeof document !== 'undefined') {
    const iniciar = () => document.querySelectorAll('[data-paginar]').forEach(instalar);
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', iniciar, { once: true });
    else iniciar();
  }
})();
