import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
test('download entrega o ZIP 0.5 testado',()=>{const b=readFileSync(new URL('../producao/pendencias/extensao/bigmais-extensao-captura-teste-v0.5.zip',import.meta.url));assert.equal(createHash('sha256').update(b).digest('hex'),'881b7c19f4367f1bdcf6cdd8b2244b0c8677547486bdb2384833cbb4cf4987d3');assert.match(readFileSync(new URL('../producao/pendencias/central.mjs',import.meta.url),'utf8'),/baixar\.download=/);});

test('download aponta para o ZIP 0.5.1 com visual atualizado e mantém o original', () => {
  const nome = 'bigmais-extensao-captura-v0.5.1.zip';
  const b = readFileSync(new URL('../producao/pendencias/extensao/' + nome, import.meta.url));
  assert.equal(createHash('sha256').update(b).digest('hex'), '0dc25c53599d3b4f0cba7e6bf66fdcae3131c6d3499da962022144f2e6e76547');
  const central = readFileSync(new URL('../producao/pendencias/central.mjs', import.meta.url), 'utf8');
  assert.ok(central.includes("baixar.href=new URL('./extensao/" + nome + "'"));
  assert.ok(central.includes("baixar.download='" + nome + "'"));
  assert.ok(central.includes('Baixar extensão 0.5.1'));
});
