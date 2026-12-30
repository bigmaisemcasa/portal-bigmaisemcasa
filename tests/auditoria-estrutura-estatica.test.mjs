import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { entradas, raiz, analisarHtml, medirCodigo } from '../scripts/auditar-estrutura.mjs';

test('entradas principais não duplicam IDs, scripts ou estilos nem perdem recursos locais', () => {
  for (const arquivo of entradas) {
    const html = readFileSync(resolve(raiz, arquivo), 'utf8');
    const dados = analisarHtml(html, arquivo);
    assert.deepEqual(dados.idsDuplicados, [], arquivo + ': IDs duplicados');
    assert.deepEqual(dados.scriptsDuplicados, [], arquivo + ': scripts duplicados');
    assert.deepEqual(dados.estilosDuplicados, [], arquivo + ': estilos duplicados');
    assert.deepEqual(dados.recursosAusentes, [], arquivo + ': recursos ausentes');
  }
});

test('inventário detecta duplicações, mesmo com query strings diferentes', () => {
  const html = '<div id="a"></div><div id="a"></div>' +
    '<script src="x.js?v=1"></script><script src="x.js?v=2"></script>' +
    '<!-- <div id="a"></div> -->';
  const r = analisarHtml(html, 'index.html');
  assert.deepEqual(r.idsDuplicados, ['a']);
  assert.deepEqual(r.scriptsDuplicados, ['x.js']);
  assert.equal(r.ids, 2);
  assert.deepEqual(r.recursosAusentes, ['x.js?v=1', 'x.js?v=2']);
  assert.equal(medirCodigo('fetch(url);\nsetInterval(fn, 10);', 'x.js').ocorrenciasFetch, 1);
});
