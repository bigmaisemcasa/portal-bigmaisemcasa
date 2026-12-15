const $ = (id) => document.getElementById(id);
const form = $('consulta'),
  input = $('codigo'),
  aviso = $('aviso'),
  resultado = $('resultado'),
  buscar = $('buscar');
const make = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const normalizar = (v) => v.trim().toUpperCase().replace(/\s+/g, '');
const protocoloValido = (v) => /^(DEV|TRC|EST)-[0-9]{6}-[0-9]{4,9}$/.test(v);
const codigoLink = (v) => /^[0-9a-fA-F]{32}$/.test(v);
const tipos = { DEV: 'Devolução', TRC: 'Troca', EST: 'Estorno' };
function render(d) {
  const fragment = document.createDocumentFragment();
  const status = d.status === 'Aguardando Financeiro' ? 'Aguardando o financeiro' : d.status;
  fragment.append(
    make('h2', tipos[d.tipo] || 'Solicitação'),
    make(
      'span',
      status,
      'estado ' +
        (d.status === 'Cancelada' ? 'cancelada' : d.status === 'Concluída' ? '' : 'pendente')
    )
  );
  const dl = make('dl');
  for (const [k, v] of [
    ['Data de abertura', d.registro || d.data],
    ['Unidade', d.loja],
    ['Pedido', d.pedido],
    ['Cliente', d.cliente],
    ['CPF / CNPJ', d.documento],
    ['Telefone', d.telefone],
    ['Valor do estorno', d.valor],
    ['Devolução vinculada', d.tipo === 'EST' && d.consultaBasica === false && /^DEV-[0-9]{6}-[0-9]{4,9}$/.test(d.devVinculada || '') ? d.devVinculada : null],
  ]) {
    if (!v) continue;
    const item = make('div');
    item.append(make('dt', k), make('dd', v));
    dl.append(item);
  }
  if (d.protocolo) fragment.append(make('p', 'Protocolo: ' + d.protocolo));
  if (dl.children.length) fragment.append(dl);
  if (d.consultaBasica)
    fragment.append(
      make(
        'p',
        'Para consultar os detalhes da solicitação, abra o link individual recebido no atendimento.'
      )
    );
  fragment.append(make('h2', 'Andamento'));
  const etapas = make('ol', null, 'etapas');
  const rotulos = {
    'Aguardando Financeiro': 'Encaminhada ao financeiro',
    Concluída: 'Solicitação concluída',
    Cancelada: 'Solicitação cancelada',
    'Em andamento': 'Solicitação em andamento',
    'Motorista a caminho': 'Motorista a caminho',
  };
  function etapa(titulo, quando, classe, mensagem = '') {
    const li = make('li', titulo, classe);
    li.append(
      make(
        'div',
        quando
          ? quando.includes(' às ')
            ? quando
            : quando + ' · horário indisponível'
          : 'Horário indisponível no histórico',
        'momento'
      )
    );
    if (mensagem) li.append(make('div', mensagem, 'momento'));
    etapas.append(li);
  }
  const eventos = Array.isArray(d.eventos) ? d.eventos.filter((e) =>
    Object.hasOwn(rotulos,e.estado) && (e.estado !== 'Motorista a caminho' || ['DEV','TRC'].includes(d.tipo))) : [];
  const emRota = d.status === 'Em andamento' && eventos.at(-1)?.estado === 'Motorista a caminho';
  const aguardandoInicio = d.status === 'Em andamento' && eventos.length === 0;
  etapa('Solicitação registrada', d.registro, aguardandoInicio ? 'atual' : 'feita');
  for (const [i, e] of eventos.entries())
    etapa(
      rotulos[e.estado],
      e.quando,
      i === eventos.length - 1 && (e.estado === d.status || emRota) && d.status !== 'Concluída'
        ? 'atual'
        : 'feita',
      e.estado === 'Motorista a caminho' && emRota && i === eventos.length - 1
        ? 'O motorista está a caminho para realizar seu atendimento.'
        : ''
    );
  if (!aguardandoInicio && !emRota && eventos.at(-1)?.estado !== d.status)
    etapa(rotulos[d.status] || d.status, null, d.status === 'Concluída' ? 'feita' : 'atual');
  if (!['Concluída', 'Cancelada'].includes(d.status))
    etapas.append(make('li', 'Solicitação concluída'));
  fragment.append(etapas);
  if (d.compraInteira)
    fragment.append(make('h2', 'Itens da solicitação'), make('p', 'Compra inteira.'));
  else if (Array.isArray(d.produtos) && d.produtos.length) {
    const lista = make('ul', null, 'produtos');
    for (const p of d.produtos)
      lista.append(make('li', [p.quantidade, p.unidade, p.descricao].filter(Boolean).join(' ')));
    fragment.append(make('h2', 'Itens da solicitação'), lista);
  }
  const outro = make('button', 'Consultar outro protocolo', 'secundario');
  outro.type = 'button';
  outro.onclick = () => {
    resultado.replaceChildren();
    resultado.hidden = true;
    aviso.textContent = '';
    input.value = '';
    input.focus();
  };
  fragment.append(outro);
  resultado.replaceChildren(fragment);
  resultado.hidden = false;
}
async function consultar(codigo, individual = false) {
  if (buscar.disabled) return;
  resultado.replaceChildren();
  resultado.hidden = true;
  if (individual ? !codigoLink(codigo) : !protocoloValido(codigo)) {
    aviso.textContent = 'Confira o protocolo recebido no atendimento.';
    input.focus();
    return;
  }
  buscar.disabled = true;
  aviso.textContent = 'Consultando…';
  try {
    const r = await fetch(
      'https://vhjmucuhtgljqskxuhim.supabase.co/functions/v1/bigmais-consulta-cliente',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo }),
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
      }
    );
    if (r.status === 404) {
      aviso.textContent =
        'Protocolo não encontrado ou expirado. Confira o código ou solicite um novo ao atendimento.';
      return;
    }
    if (r.status === 429) {
      aviso.textContent = 'Muitas consultas. Tente novamente em um minuto.';
      return;
    }
    if (!r.ok) throw Error();
    const data = await r.json();
    if (!tipos[data.tipo]) throw Error();
    render(data);
    if (data.protocolo) input.value = data.protocolo;
    aviso.textContent = '';
  } catch {
    aviso.textContent = 'Não foi possível consultar agora. Confira sua conexão e tente novamente.';
  } finally {
    buscar.disabled = false;
  }
}
form.addEventListener('submit', (e) => {
  e.preventDefault();
  consultar(normalizar(input.value));
});
const hash = location.hash.slice(1);
if (hash) {
  history.replaceState(null, '', location.pathname);
  if (codigoLink(hash)) consultar(hash, true);
}
