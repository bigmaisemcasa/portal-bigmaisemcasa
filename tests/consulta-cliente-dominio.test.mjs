import assert from 'node:assert/strict';
import test from 'node:test';
import { criarConsultaCliente } from '../supabase/functions/bigmais-consulta-cliente/handler.mjs';

const handler = criarConsultaCliente({
  env: () => undefined,
  fetcher: () => { throw Error('Numa opcao preflight nao deve haver chamada ao banco'); },
  cryptoImpl: globalThis.crypto,
});
const url='https://vhjmucuhtgljqskxuhim.supabase.co/functions/v1/bigmais-consulta-cliente';

for (const origem of [
  'https://portalbigmaisemcasa.com.br',
  'https://bigmaisemcasa.github.io',
]) {
  test('preflight de consulta admite a origem ' + origem, async () => {
    const r = await handler(new Request(url, { method:'OPTIONS', headers:{origin:origem} }));
    assert.equal(r.status,204);
    assert.equal(r.headers.get('access-control-allow-origin'),origem);
    assert.equal(r.headers.get('vary'),'Origin');
  });
}
for (const origem of ['https://paixa-o.github.io','https://dominio-nao-autorizado.example']) {
  test('origem não institucional bloqueada: ' + origem, async () => {
    const r=await handler(new Request(url,{method:'OPTIONS',headers:{origin:origem}}));
    assert.equal(r.status,403);
    assert.equal(r.headers.has('access-control-allow-origin'),false);
  });
}
