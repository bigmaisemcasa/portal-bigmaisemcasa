import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const novo = 'https://portalbigmaisemcasa.com.br/recuperar-senha.html';
const antigo = 'https://bigmaisemcasa.github.io/portal-bigmaisemcasa/recuperar-senha.html';
const preview = 'http://127.0.0.1:8765/recuperar-senha.html';

for (const slug of ['bigmais-recuperacao', 'bigmais-primeiro-acesso']) {
  test(slug + ': escolhe retorno conforme origem validada sem depender da URL antiga', () => {
    const source = readFileSync(new URL('../supabase/functions/' + slug + '/index.ts', import.meta.url), 'utf8');
    assert.ok(source.includes("'https://portalbigmaisemcasa.com.br'"), 'dominio novo precisa estar autorizado');
    assert.ok(source.includes("'" + novo + "'"), 'callback exato precisa estar autorizado');
    const match = source.match(/redirect=(previewEnabled[^;\n]+);/);
    assert.ok(match, 'expressao de retorno nao encontrada');
    const resolver = new Function('origin', 'previewEnabled', 'previewOrigin', 'previewCallback', 'Deno', 'return (' + match[1] + ');');
    const env = { env: { get: () => antigo } };
    assert.equal(resolver('https://portalbigmaisemcasa.com.br', false, 'http://127.0.0.1:8765', preview, env), novo);
    assert.equal(resolver('https://bigmaisemcasa.github.io', false, 'http://127.0.0.1:8765', preview, env), antigo);
    assert.equal(resolver('http://127.0.0.1:8765', true, 'http://127.0.0.1:8765', preview, env), preview);
    assert.ok(source.includes("if(origin&&!origins.has(origin))"), 'origin externo deve seguir bloqueado');
  });
}
