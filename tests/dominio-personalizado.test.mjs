import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const ler = (caminho) => readFileSync(new URL('../' + caminho, import.meta.url), 'utf8');

test('sincronizacao injeta CNAME no espelho antes do push oficial', () => {
  const workflow = ler('.github/workflows/sync-bigmais.yml');
  assert.match(workflow, /printf 'portalbigmaisemcasa\.com\.br\\n' > CNAME/);
  assert.match(workflow, /git add -f CNAME/);
  assert.match(workflow, /git commit -m "chore: preservar dominio do GitHub Pages oficial"/);
  assert.ok(workflow.indexOf("printf 'portalbigmaisemcasa.com.br\\n' > CNAME") < workflow.indexOf('git push --force bigmais HEAD:refs/heads/main'));
});

test('CNAME pertence somente ao espelho oficial e e preservado nas publicacoes', () => {
  const path = new URL('../CNAME', import.meta.url);
  if (process.env.GITHUB_REPOSITORY === 'bigmaisemcasa/portal-bigmaisemcasa') {
    assert.equal(existsSync(path), true);
    assert.equal(readFileSync(path, 'utf8').trim(), 'portalbigmaisemcasa.com.br');
  } else {
    // O main pessoal nao deve disputar o mesmo dominio em outro site Pages.
    assert.equal(existsSync(path), false);
  }
});

test('primeiro acesso permite callback do dominio personalizado', () => {
  const codigo = ler('global/js/portal-supabase.js');
  assert.match(codigo, /https:\/\/portalbigmaisemcasa\.com\.br\/recuperar-senha\.html/);
  assert.match(codigo, /const callback = new URL\('\.\/recuperar-senha\.html', location\.href\)\.href/);
});

test('acompanhamento usa link relativo ao portal ativo', () => {
  const codigo = ler('global/js/portal-supabase.js');
  assert.match(codigo, /new URL\('acompanhar\/', location\.href\)/);
});
