import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const core = ler('global/js/portal-supabase.js');
const emissao = core.slice(core.indexOf('async function portalGerarLinkConsultaCliente('), core.indexOf('async function portalAcaoConsultaCliente('));
const atalho = ler('a/index.html').split('<script>')[1].split('</script>')[0];
const codigo = '00ff01fe02fd03fc04fb05fa06f907f8';
test('atalho preserva token, caminho e chamada única; link legado intacto', async () => {
  for (const base of ['https://portal.example/', 'https://example.github.io/dev/']) {
    let chamadas = 0;
    const ctx = vm.createContext({ URL, btoa, location: { href: base + 'index.html' }, post: async () => { chamadas++; return { data: codigo }; } });
    vm.runInContext(emissao, ctx);
    const curto = await ctx.portalGerarLinkConsultaCliente('DEV-261230-0001', true);
    assert.match(curto, /\/a\/#[-_A-Za-z0-9]{22}$/);
    assert.equal(chamadas, 1);
    let destino;
    vm.runInNewContext(atalho, { URL, atob, btoa, location: { href: curto, hash: new URL(curto).hash, replace: (v) => { destino = v; } } });
    assert.equal(destino, base + 'acompanhar/#' + codigo);
    assert.equal(await ctx.portalGerarLinkConsultaCliente('DEV-261230-0001'), destino);
  }
});
test('atalho inválido encaminha para consulta manual', () => {
  for (const hash of ['#abc', '#AAAAAAAAAAAAAAAAAAAAAB', '#%00']) {
    let destino;
    vm.runInNewContext(atalho, { URL, atob, btoa, location: { href: 'https://example.com/a/' + hash, hash, replace: (v) => { destino = v; } } });
    assert.equal(destino, 'https://example.com/acompanhar/');
  }
});
test('mensagem inclui link só na abertura, sem alterar rota ou cancelamento', () => {
  const ctx = vm.createContext({ PORTAL_ENSAIO: false });
  vm.runInContext(ler('solicitacoes/comunicacoes.js'), ctx);
  const link = 'https://example.com/a/#AAAAAAAAAAAAAAAAAAAAAA';
  for (const tipo of ['DEV', 'TRC', 'EST']) {
    const o = { tipo, status: 'Em andamento', documentosLiberados: true, numeroPedido: '123', protocolo: 'TESTE', cliente: { nome: 'Teste' }, motorista_em_rota: true };
    assert.ok(ctx.devComMontar(o, 'whatsapp', link).texto.includes(link));
    assert.ok(!ctx.devComMontar(o, 'whatsapp').texto.includes(link));
    for (const status of ['Cancelada', 'Concluída']) assert.ok(!ctx.devComMontar({ ...o, status }, 'whatsapp', link).texto.includes(link));
    if (tipo !== 'EST') assert.ok(!ctx.devComMontar(o, 'rota', link).texto.includes(link));
  }
});
