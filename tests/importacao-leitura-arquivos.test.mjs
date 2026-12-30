import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { criarLeitorArquivosImportacao } from '../producao/previa-ui.mjs';

const arquivo = nome => ({ name: nome, size: 100, lastModified: 1 });

test('conferência local e validação do mesmo par leem cada arquivo uma única vez', async () => {
  let chamadas = 0;
  const leitor = criarLeitorArquivosImportacao(async f => ({ hash: ++chamadas, bytes: new Uint8Array([1,2]), texto: f.name }));
  const a = arquivo('completo.csv'), b = arquivo('rotas.csv');
  const primeira = await leitor.obter(a,b);
  const segunda = await leitor.obter(a,b);
  assert.equal(chamadas,2);
  assert.strictEqual(segunda,primeira);
  assert.strictEqual(segunda[0].bytes,primeira[0].bytes);
});
test('uma nova seleção, mesmo com nome, tamanho e data iguais, não reaproveita bytes antigos', async () => {
  let chamadas = 0;
  const leitor = criarLeitorArquivosImportacao(async () => ++chamadas);
  const a = arquivo('completo.csv'), b = arquivo('rotas.csv');
  await leitor.obter(a,b);
  assert.deepEqual(await leitor.obter(arquivo('completo.csv'),b),[3,4]);
  leitor.limpar();
  assert.deepEqual(await leitor.obter(a,b),[5,6]);
});
test('leitura rejeitada não fica em cache; nova validação pode tentar novamente', async () => {
  let chamadas = 0, falhar = true;
  const leitor = criarLeitorArquivosImportacao(async f => {
    chamadas++;
    if (falhar && f.name==='completo.csv') throw Error('CSV inválido');
    return f.name;
  });
  const a = arquivo('completo.csv'), b = arquivo('rotas.csv');
  await assert.rejects(leitor.obter(a,b),/CSV inválido/);
  falhar = false;
  assert.deepEqual(await leitor.obter(a,b),[a.name,b.name]);
  assert.equal(chamadas,4);
});
test('solicitações simultâneas do mesmo par compartilham a leitura; limpar invalida', async () => {
  let chamadas = 0;
  const leitor = criarLeitorArquivosImportacao(async f => { chamadas++; return f.name; });
  const a = arquivo('completo.csv'), b = arquivo('rotas.csv');
  await Promise.all([leitor.obter(a,b),leitor.obter(a,b)]);
  assert.equal(chamadas,2);
  leitor.limpar();
  await leitor.obter(a,b);
  assert.equal(chamadas,4);
});
test('seleção ausente é encaminhada à validação de arquivo, não reutilizada', async () => {
  const leitor = criarLeitorArquivosImportacao(async f => { if (!f) throw Error('Selecione CSV'); return f; });
  await assert.rejects(leitor.obter(undefined,undefined),/Selecione CSV/);
});
test('integração conserva autorização, normalização, comparação de hashes e confirmação remota', () => {
  const s = readFileSync(new URL('../producao/previa-ui.mjs',import.meta.url),'utf8');
  assert.match(s,/const ctx = await autorizar\(\)/);
  assert.match(s,/const final = await autorizar\(\)/);
  assert.match(s,/const \[a, b\] = await leitorArquivos\.obter\(completo\.files\[0\], rotas\.files\[0\]\)/);
  assert.match(s,/prepararImportacao\(/);
  assert.match(s,/remoto\.hash_completo !== a\.hash/);
  assert.match(s,/remoto\.hash_rotas !== b\.hash/);
  assert.match(s,/JSON\.stringify\(remoto\.resumo\) !== JSON\.stringify\(dados\.resumo\)/);
  assert.match(s,/op: 'confirmar',\s*completo: p\.completo,\s*rotas: p\.rotas/);
  assert.match(s,/const trocarArquivos = \(\) => \{\s*leitorArquivos\.limpar\(\)/);
  assert.match(s,/const encerrar = \(\) => \{[\s\S]*?leitorArquivos\.limpar\(\)/);
});
