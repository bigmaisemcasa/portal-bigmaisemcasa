'use strict';
// Recuperação nativa: somente a sessão do próprio usuário, sem chave administrativa.
// Não persistir nem registrar tokens, senhas ou parâmetros de recuperação.
(() => {
  const base = 'https://vhjmucuhtgljqskxuhim.supabase.co/auth/v1';
  const publishable = 'sb_publishable_VrgM4wlYYBrB48E6fAnHjw_8Qlgmc6d';
  const $ = (id) => document.getElementById(id);
  const form = $('novaSenha');
  // A marca não autoriza nenhuma operação: apenas escolhe o link local de retorno.
  let retornoColetor = false;
  try {
    const marca = Number(sessionStorage.getItem('bigmais:retorno-coletor'));
    retornoColetor = marca > 0 && Date.now() >= marca && Date.now() - marca < 30 * 60 * 1000;
  } catch {}
  if (retornoColetor) {
    $('voltar609').href = './coletor/';
    $('voltar609').textContent = 'Voltar ao coletor';
  }
  const status = (text, error = false) => {
    $('status').textContent = text;
    $('status').dataset.error = String(error);
  };
  let access = '',
    account = '',
    login = '',
    saving = false;
  const clear = () => {
    access = '';
    account = '';
    login = '';
    tokenPendente609 = '';
    confirmar.hidden = true;
    continuar.disabled = true;
    ocultarSenhas609();
    $('senha').value = '';
    $('confirmar').value = '';
    $('conta').textContent = '';
    form.hidden = true;
    $('salvar').disabled = true;
  };
  const request = (path, method = 'GET', body) => {
    const headers = {
      apikey: publishable,
      Authorization: 'Bearer ' + access,
      Accept: 'application/json',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    });
  };
  const invalid = () => {
    clear();
    status('Link inválido ou expirado. Solicite um novo link ao responsável pelo setor.', true);
  };
  let tokenPendente609 = '';
  const confirmar = $('confirmarLink609'),
    continuar = $('continuarLink609');
  function mostrarConfirmacao609(params) {
    const valor = params.get('bigmais_recovery') || '';
    if (
      params.getAll('bigmais_recovery').length !== 1 ||
      [...params.keys()].some((k) => k !== 'bigmais_recovery') ||
      !/^[A-Za-z0-9_-]{16,512}$/.test(valor)
    ) {
      try {
        history.replaceState(null, '', location.pathname);
      } catch {}
      invalid();
      return;
    }
    tokenPendente609 = valor;
    confirmar.hidden = false;
    continuar.disabled = false;
    status('Link recebido. Clique em continuar somente se esta autorização foi enviada a você.');
  }
  continuar.addEventListener('click', (event) => {
    if (!event.isTrusted || !tokenPendente609 || continuar.disabled) return;
    continuar.disabled = true;
    const url = new URL(base + '/verify');
    url.searchParams.set('token', tokenPendente609);
    url.searchParams.set('type', 'recovery');
    url.searchParams.set('redirect_to', new URL(location.pathname, location.origin).href);
    tokenPendente609 = '';
    status('Validando sua autorização...');
    location.replace(url.href);
  });
  function ocultarSenhas609() {
    for (const id of ['senha', 'confirmar']) $(id).type = 'password';
    $('mostrarSenhas609').setAttribute('aria-pressed', 'false');
    $('mostrarSenhas609').textContent = 'Mostrar senhas';
    $('capsRec609').hidden = true;
  }
  $('mostrarSenhas609').addEventListener('click', () => {
    const mostrar = $('senha').type === 'password';
    for (const id of ['senha', 'confirmar']) $(id).type = mostrar ? 'text' : 'password';
    $('mostrarSenhas609').setAttribute('aria-pressed', String(mostrar));
    $('mostrarSenhas609').textContent = mostrar ? 'Ocultar senhas' : 'Mostrar senhas';
  });
  for (const id of ['senha', 'confirmar']) {
    for (const evento of ['keydown', 'keyup'])
      $(id).addEventListener(evento, (e) => {
        $('capsRec609').hidden = !e.getModifierState?.('CapsLock');
      });
    $(id).addEventListener('blur', () => {
      $('capsRec609').hidden = true;
    });
  }
  async function start() {
    const params = new URLSearchParams(location.hash.slice(1));
    if (params.has('bigmais_recovery')) {
      mostrarConfirmacao609(params);
      return;
    }
    // O fragmento fica somente em memória e é removido antes de qualquer chamada de rede.
    try {
      history.replaceState(null, '', location.pathname);
    } catch {
      invalid();
      return;
    }
    access = params.get('access_token') || '';
    if (
      params.has('error') ||
      params.has('error_code') ||
      params.get('type') !== 'recovery' ||
      access.length > 12000 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(access)
    ) {
      invalid();
      return;
    }
    try {
      const response = await request('/user');
      if (!response.ok) {
        invalid();
        return;
      }
      const user = await response.json();
      if (
        !/^[0-9a-f-]{36}$/i.test(user?.id || '') ||
        !/^[^\s]+@example\.com$/i.test(user?.email || '')
      ) {
        invalid();
        return;
      }
      account = user.id;
      login =
        typeof user.app_metadata?.bigmais_exp_login === 'string'
          ? user.app_metadata.bigmais_exp_login
          : '';
      $('conta').textContent = login || user.email;
      form.hidden = false;
      $('salvar').disabled = false;
      status('Link validado. Escolha uma senha diferente da anterior e confirme.');
      $('senha').focus();
    } catch {
      invalid();
    }
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving || !access || !account) return;
    const senha = $('senha').value;
    if (
      senha !== $('confirmar').value ||
      senha.length < 6 ||
      new TextEncoder().encode(senha).length > 72 ||
      (login && senha.toLowerCase() === login.toLowerCase())
    ) {
      status(
        'Confira a confirmação e escolha uma senha de 6 ou mais caracteres (até 72 bytes), diferente do usuário.',
        true
      );
      return;
    }
    saving = true;
    $('salvar').disabled = true;
    $('senha').value = '';
    $('confirmar').value = '';
    ocultarSenhas609();
    status('Salvando...');
    let changed = false;
    try {
      // A alteração é feita pelo usuário autenticado pelo fluxo nativo, nunca por uma chave admin.
      const response = await request('/user', 'PUT', { password: senha });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          invalid();
          return;
        }
        // Exibe somente mensagens conhecidas; nunca apresenta a resposta bruta do Auth.
        const erro = await response.json().catch(() => null);
        const codigo = erro?.error_code || erro?.code;
        if (codigo === 'same_password') {
          status(
            'A nova senha deve ser diferente da senha anterior. Escolha outra senha e tente novamente.',
            true
          );
        } else if (codigo === 'weak_password') {
          status(
            'A senha não atende aos requisitos de segurança. Escolha uma senha mais forte e tente novamente.',
            true
          );
        } else if (response.status === 429) {
          status('Muitas tentativas. Aguarde um momento antes de tentar novamente.', true);
        } else {
          status(
            'Não foi possível salvar. Confira os requisitos da senha ou solicite outro link.',
            true
          );
        }
        $('senha').focus();
        return;
      }
      const result = await response.json();
      if ((result?.id || result?.user?.id) !== account) {
        clear();
        status(
          'Não foi possível confirmar o resultado. Confira o acesso antes de solicitar outro link.',
          true
        );
        return;
      }
      changed = true;
      const usuarioConfirmado = login || 'sua conta';
      const logout = await request('/logout?scope=global', 'POST');
      clear();
      if (!logout.ok) {
        status(
          'Senha alterada, mas não foi possível confirmar o encerramento das sessões. Entre com a nova senha e avise o responsável.',
          true
        );
        return;
      }
      $('voltar609').textContent = retornoColetor ? 'Entrar no coletor' : 'Entrar no portal';
      try {
        sessionStorage.removeItem('bigmais:retorno-coletor');
      } catch {}
      status(
        'Senha alterada com sucesso. Entre com o usuário ' +
          usuarioConfirmado +
          ' e sua nova senha.'
      );
    } catch {
      clear();
      status(
        changed
          ? 'Senha alterada, mas o encerramento das sessões não foi confirmado. Avise o responsável.'
          : 'Não foi possível confirmar a alteração. Confira seu acesso antes de solicitar outro link.',
        true
      );
    } finally {
      saving = false;
      $('salvar').disabled = !access;
    }
  });
  window.addEventListener('pagehide', clear);
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  start();
})();
