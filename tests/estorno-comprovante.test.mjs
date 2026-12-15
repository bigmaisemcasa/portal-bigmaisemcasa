import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const controlador = readFileSync(new URL('../global/js/portal-supabase.js', import.meta.url), 'utf8');
const servico = readFileSync(new URL('../global/js/servico-supabase.js', import.meta.url), 'utf8');

test('o fluxo oficial envia a confirmação PROD', () => {
  const trecho = controlador.slice(controlador.indexOf("const data = await pdfRpc('finish'"));
  assert.match(trecho.slice(0, 300), /confirmacao: 'PROD'/);
  assert.doesNotMatch(trecho.slice(0, 300), /confirmacao: 'EXP'/);
});

test('retorno HTTP 400 de comprovante informa a rejeição controlada', async () => {
  const ctx = vm.createContext({
    AbortSignal,
    fetch: async () => ({ ok: false, status: 400, json: async () => ({ ok: false, mensagem: 'PDF inválido.' }) }),
  });
  vm.runInContext(servico, ctx);
  await assert.rejects(ctx.portalEnviarEdge({ base: 'https://example.invalid', chave: 'teste', op: 'concluirPortalExperimental', payload: {} }), /PDF inválido/);
});

test('mensagem desconhecida mantém o erro genérico', async () => {
  const ctx = vm.createContext({
    AbortSignal,
    fetch: async () => ({ ok: false, status: 400, json: async () => ({ ok: false, mensagem: 'detalhe interno' }) }),
  });
  vm.runInContext(servico, ctx);
  await assert.rejects(ctx.portalEnviarEdge({ base: 'https://example.invalid', chave: 'teste', op: 'concluirPortalExperimental', payload: {} }), /HTTP 400/);
});
