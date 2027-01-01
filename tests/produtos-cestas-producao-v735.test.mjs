import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const r=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const index=r('index.html'),portal=r('global/js/portal-supabase.js'),catalogo=r('global/js/produtos/gestao-catalogo.js');
test('endpoint de producao preservado',()=>{assert.match(index,/portal-versao" content="v7\.4\.0"/);assert.match(portal,/https:\/\/vhjmucuhtgljqskxuhim\.supabase\.co/);assert.doesNotMatch(portal,/lnvasplogizmwksncqhs/);});
test('ordem dos scripts',()=>{assert.ok(index.indexOf('src="global/js/produtos/gestao-catalogo.js')<index.indexOf('src="global/js/portal-supabase.js'));});
test('navegacao e perfil',()=>{for(const id of ['tabProdutos','painelProdutos','gestaoProdutosDialog'])assert.match(index,new RegExp('id="'+id+'"'));assert.match(portal,/temAcao\('consultar_produtos'\)/);assert.match(portal,/gestaoProdutos\.abrir\(\)/);});
test('impressao de cestas e protecao',()=>{assert.match(catalogo,/104,1/);assert.match(catalogo,/Argox/);assert.match(catalogo,/cestas_gravar_v1/);assert.match(catalogo,/pesoDigitadoKg/);});
test('rotas anteriores permanecem',()=>{assert.match(portal,/function setModule\(deliveries\)/);assert.match(portal,/fecharAcessoColetor\(\)/);assert.match(portal,/producaoAbasPermitidas\(\)/);});

test('busca de cestas aceita plurais e preserva filtro contra produtos comuns',()=>{
  const fonte=r('global/js/produtos/gestao-catalogo.js');
  assert.match(fonte,/\/\\b\(cestas\?\|kits\?\|combos\?\)\\b\/i/);
  const filtro=/\b(cestas?|kits?|combos?)\b/i;
  for(const descricao of [
    'CESTAS BÁSICAS PADRÃO 30KG (20 itens / 41 volumes)',
    'CESTA BÁSICA PADRÃO',
    'KIT FESTA',
    'KITS SORTIDOS',
    'COMBO FAMÍLIA',
    'COMBOS PROMOCIONAIS'
  ]) assert.ok(filtro.test(descricao),descricao);
  assert.equal(filtro.test('ARROZ BRANCO'),false);
  assert.equal(filtro.test('CESTARIA DECORATIVA'),false);
  assert.match(r('global/js/modulos-sob-demanda.js'),/gestao-catalogo\.js\?v=v740-rc1-20261229/);
});
