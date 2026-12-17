import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ler = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const fonte = ler('consulta-separacao/consulta.js');
const inicio = fonte.indexOf('function el(tag,text,cls)');
const fim = fonte.indexOf('async function consultar(');
assert.ok(inicio >= 0 && fim > inicio, 'A renderização deve permanecer isolada da comunicação HTTP');

class No {
  constructor(tipo) { this.tipo = tipo; this.children = []; this.textContent = ''; this.className = ''; this.hidden = false; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
}
function tela() {
  const ids = Object.fromEntries(['itens','titulo','total','results'].map(id => [id, new No(id)]));
  ids.results.hidden = true;
  const contexto = {
    $: id => ids[id],
    document: {
      createElement: tag => new No(tag),
      createTextNode: text => { const n = new No('#text'); n.textContent = String(text); return n; }
    }
  };
  const api = runInNewContext(fonte.slice(inicio, fim) + '\n({ render, statusExibicao })', contexto);
  return { ids, ...api };
}
const produto = (campos = {}) => ({
  descricao: 'Arroz', sku: '101', ean: '7890123456789', quantidade: 5, unidade: 'UN',
  quantidade_encontrada: 2, status: 'TEM', sugestoes: [], ...campos
});
const textos = no => [no.textContent, ...no.children.flatMap(textos)].join(' ');

test('UN: quantidade parcial muda apenas o status visual e informa quanto falta', () => {
  const t = tela();
  t.render({ pedido: '1234', itens: [produto()] });
  const card = t.ids.itens.children[0];
  assert.equal(card.className, 'item parcial');
  assert.equal(card.children[0].children[1].textContent, '◐ PARCIAL');
  assert.match(textos(card), /Encontrado:\s+2 UN/);
  assert.match(textos(card), /Faltam:\s+3 UN/);
  assert.equal(t.ids.titulo.textContent, 'Pedido #1234');
  assert.equal(t.ids.results.hidden, false);
});

test('UN: completo, zerado, pendente e dado ausente preservam o resultado original', () => {
  const t = tela();
  assert.equal(t.statusExibicao(produto({ quantidade_encontrada: 5 })), 'TEM');
  assert.equal(t.statusExibicao(produto({ quantidade_encontrada: 0, status: 'NAO_TEM' })), 'NAO_TEM');
  assert.equal(t.statusExibicao(produto({ quantidade_encontrada: null, status: 'PENDENTE' })), 'PENDENTE');
  assert.equal(t.statusExibicao(produto({ quantidade_encontrada: 6 })), 'TEM');
  assert.equal(t.statusExibicao(produto({ quantidade_encontrada: 'não informado' })), 'TEM');
});

test('KG: não recebe status PARCIAL mesmo com quantidade menor', () => {
  const t = tela();
  t.render({ pedido: '1234', itens: [produto({ unidade: 'KG', quantidade_encontrada: 2 })] });
  const card = t.ids.itens.children[0];
  assert.equal(card.className, 'item tem');
  assert.equal(card.children[0].children[1].textContent, '✓ TEM');
  assert.doesNotMatch(textos(card), /Faltam:/);
});

test('sugestões permanecem visíveis, sem expor vencimento ou decisão comercial', () => {
  const t = tela();
  const sugestao = {
    descricao: 'Produto alternativo', sku: '98765', quantidade: 2, unidade: 'UN',
    situacao: 'INDISPONIVEL', decisao_cliente: 'RECUSADA',
    expirou_automaticamente_em: '2026-12-17T08:00:00Z'
  };
  t.render({ pedido: '1234', itens: [produto({ sugestoes: [sugestao] })] });
  const card = t.ids.itens.children[0];
  const quadro = card.children.find(n => n.className === 'suggestion');
  assert.ok(quadro, 'Quadro amarelo preservado para a sugestão recebida');
  assert.match(textos(quadro), /Produto alternativo/);
  assert.match(textos(quadro), /SKU: 98765/);
  assert.doesNotMatch(textos(card), /vencid|expirad|recusad|indispon[ií]vel/i);
});

test('HTML referencia o script atualizado e não cria filtro de outras datas', () => {
  const html = ler('consulta-separacao/index.html');
  assert.match(html, /consulta\.js\?v=3/);
  assert.match(html, /\.item\.parcial/);
  assert.match(html, /inputmode="numeric"/);
  assert.doesNotMatch(html, /type="date"/);
  assert.match(ler('docs/MANUAL-DO-USUARIO.md'), /Somente pedidos do dia vigente/);
});
