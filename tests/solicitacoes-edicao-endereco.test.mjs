import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';

const source = readFileSync(resolve('solicitacoes/formularios.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(
  source + '\n;globalThis.__edicao = { portalConfirmarPersistenciaEdicao, portalMensagemErroEdicao };',
  ctx
);
const { portalConfirmarPersistenciaEdicao: confirmar, portalMensagemErroEdicao: mensagem } =
  ctx.__edicao;
const endereco = {
  rua: 'Rua de Teste', cep: '35000-000', numero: '123', bairro: 'Centro',
  cidade: 'Cidade de Teste', estado: 'MG', complemento: '',
};
function caso(naLoja = false) {
  const payload = {
    p_tipo: 'DEV',
    p_dados: { numeroPedido: '123', entregueEmLoja: naLoja, endereco },
  };
  const gravacao = { protocolo: 'DEV-TESTE', revisao: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' };
  const leitura = {
    protocolo: gravacao.protocolo, tipo: 'DEV', revisao: gravacao.revisao,
    dados: { numeroPedido: '123', entregueEmLoja: naLoja,
      endereco: naLoja ? { rua: 'ENTREGUE EM LOJA' } : { ...endereco } },
  };
  return { payload, gravacao, leitura };
}

test('confirma o endereço persistido em uma DEV de coleta', () => {
  const c = caso();
  assert.equal(confirmar(c.payload, c.gravacao, c.leitura), true);
});
test('confirma o recebimento em loja depois da alteração inversa', () => {
  const c = caso(true);
  assert.equal(confirmar(c.payload, c.gravacao, c.leitura), true);
});
test('rejeita modalidade ainda antiga, endereço diferente e revisão divergente', () => {
  const c = caso();
  c.leitura.dados.entregueEmLoja = true;
  assert.equal(confirmar(c.payload, c.gravacao, c.leitura), false);
  c.leitura.dados.entregueEmLoja = false;
  c.leitura.dados.endereco.numero = '999';
  assert.equal(confirmar(c.payload, c.gravacao, c.leitura), false);
  c.leitura.dados.endereco.numero = '123';
  c.leitura.revisao = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  assert.equal(confirmar(c.payload, c.gravacao, c.leitura), false);
});
test('não aceita confirmação incompleta ou protocolo/modalidade divergente', () => {
  const c = caso();
  assert.equal(confirmar(c.payload, c.gravacao, null), false);
  c.leitura.tipo = 'TRC';
  assert.equal(confirmar(c.payload, c.gravacao, c.leitura), false);
});
test('explica erros de endereço sem exibir mensagens arbitrárias de servidor', () => {
  assert.match(mensagem({ code: '22023', serverMessage: 'Endereco incompleto' }), /Endereço incompleto/);
  assert.doesNotMatch(
    mensagem({ code: '22023', serverMessage: '<script>conteúdo externo</script>' }),
    /script|conteúdo externo/
  );
  assert.match(mensagem({ code: '40001' }), /reabra/i);
});
test('consulta de CEP em andamento não bloqueia validação de endereço preenchido', () => {
  const codigo = readFileSync(resolve('global/js/documentos-operacionais.js'), 'utf8');
  const funcao = codigo.match(/function validarCepDev8\(prefix\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(funcao, 'função validarCepDev8 encontrada');
  const state = { pendente: true, invalido: '' };
  const cep = { value: '35000-000' };
  const uf = { value: ' mg ' };
  let cancelado = 0;
  vm.runInNewContext(funcao + "\nvalidarCepDev8('ed_');", {
    cepEstadoDev8: () => state,
    cancelarCepDev8: () => { cancelado++; state.pendente = false; },
    el8: (id) => id.endsWith('end_cep') ? cep : uf,
    portalValidarCEP: (v) => /^\d{5}-?\d{3}$/.test(v),
    ufDev8: (v) => v === 'MG',
  });
  assert.equal(cancelado, 1);
  assert.equal(uf.value, 'MG');
});
