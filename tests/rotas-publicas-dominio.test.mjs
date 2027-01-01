import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ler = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const dominio = 'portalbigmaisemcasa.com.br';
const antigo = 'bigmaisemcasa.github.io/portal-bigmaisemcasa';

test('primeiro acesso do coletor admite retorno exato no dominio novo e mantém URL legada', () => {
  const app = ler('coletor/app.mjs');
  assert.match(app, /new URL\('\.\.\/recuperar-senha\.html', location\.href\)/);
  assert.ok(app.includes('https://' + dominio + '/recuperar-senha.html'));
  assert.ok(app.includes('https://' + antigo + '/recuperar-senha.html'));
  assert.match(app, /link\.searchParams\.get\('redirect_to'\) !== callback\.href/);
});

test('cache novo do coletor e tablet usa mesmo modulo, sem apagar dados offline', () => {
  const sw = ler('coletor/sw.js');
  // A versão é atualizada a cada publicação; o contrato exige coerência entre
  // as duas entradas HTML, o precache e o nome do cache estático.
  const versaoApp = path => {
    const refs = [...ler(path).matchAll(/<script\b[^>]*\bsrc=["']\.\/app\.mjs\?v=([\w.-]+)["'][^>]*>/g)];
    assert.equal(refs.length, 1, 'referência única e versionada do módulo: ' + path);
    return refs[0][1];
  };
  const versao = versaoApp('coletor/index.html');
  assert.equal(versaoApp('coletor/acougue.html'), versao, 'versão do módulo no tablet');
  assert.ok(sw.includes("'./app.mjs?v=" + versao + "'"), 'versão do módulo no precache');
  const app = ler('coletor/app.mjs'), offline = ler('coletor/offline.mjs');
  const coletor = app.match(/coletor-ui\.mjs\?v=[\w.-]+/)?.[0];
  assert.ok(coletor && offline.includes(coletor) && sw.includes(coletor));
  assert.ok(ler('producao/acougue-ui.mjs').includes(coletor));
  const mapas = ler('producao/coletor-ui.mjs').match(/mapas-producao\.mjs\?v=[\w.-]+/)?.[0];
  assert.ok(mapas && sw.includes(mapas));
  for (const nome of ['offline.mjs', 'acougue-ui.mjs']) {
    const ref = app.match(new RegExp(nome.replace('.', '\\.') + '\\?v=[\\w.-]+'))?.[0];
    assert.ok(ref && sw.includes(ref), 'dependência do cache: ' + nome);
  }
  assert.match(offline, /bigmais-coletor-prod-offline/);
  assert.equal(
    sw.match(/const CACHE = 'bigmais-coletor-prod-static-([\w.-]+)'/)?.[1],
    versao,
    'versão do cache estático deve acompanhar o módulo'
  );
  assert.doesNotMatch(sw, /indexedDB\.deleteDatabase|localStorage\.clear\(|caches\.delete\(.*offline/i);
});

test('compartilhamento e QR Codes usam o dominio proprio', () => {
  const entrada = ler('index.html');
  const consulta = ler('consulta-separacao/index.html');
  assert.ok(entrada.includes('https://' + dominio + '/coletor/index.html'));
  assert.ok(consulta.includes('https://' + dominio + '/consulta-separacao/'));
  assert.ok(consulta.includes('consulta.js?v=4'));
  assert.doesNotMatch(entrada, /bigmaisemcasa\.github\.io\/portal-bigmaisemcasa\/coletor\/index\.html/);
  assert.doesNotMatch(consulta, /bigmaisemcasa\.github\.io\/portal-bigmaisemcasa\/consulta-separacao/);
  for (const [file, destination] of [
    ['coletor/acesso-qr.svg','/coletor/index.html'],
    ['consulta-separacao/acesso-qr.svg','/consulta-separacao/'],
  ]) {
    const qr = ler(file);
    assert.ok(qr.includes('QR Code — https://' + dominio + destination));
    assert.match(qr, /viewBox="0 0 41 41"/);
    assert.match(qr, /<path fill="#000" d="M/);
    assert.doesNotMatch(qr, /bigmaisemcasa\.github\.io/);
  }
});

test('apps instaláveis preservam identidades separadas', () => {
  const portal = JSON.parse(ler('manifest.json'));
  const consulta = JSON.parse(ler('consulta-separacao/manifest.json'));
  const coletor = JSON.parse(ler('coletor/manifest.json'));
  assert.notEqual(portal.name, consulta.name);
  assert.notEqual(portal.name, coletor.name);
  assert.equal(portal.scope, './index.html');
  assert.equal(consulta.scope, './');
  assert.equal(coletor.scope, './index.html');
});

test('produção inicia hoje, permite amanhã de forma explícita, sem consulta comercial automática de ontem', () => {
  const producao = ler('producao/departamentos-ui.mjs');
  const painel = ler('producao/painel-ui.mjs');
  assert.match(producao, /let periodoSelecionado = consultaOperacionalV3/);
  assert.match(producao, /\? navegacaoInicial\.periodo : 'hoje'/);
  assert.match(producao, /\['amanha', 'Amanhã'\]/);
  assert.match(producao, /b\.hidden = !historico && \['ontem','todos'\]\.includes\(chave\)/);
  assert.match(painel, /fs\.inicio\.value = hoje/);
  assert.match(painel, /fs\.fim\.value = hoje/);
  assert.match(ler('docs/MANUAL-DO-USUARIO.md'), /Hoje.*período padrão/);
});
