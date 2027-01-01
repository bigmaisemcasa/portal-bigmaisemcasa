import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const f=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const portal=f('global/js/portal-supabase.js');
const produtos=f('global/js/produtos/gestao-catalogo.js');
const sql=f('supabase/producao/produtos-pendentes-permissoes-v738.sql');
const html=f('index.html');

const acoes=['consultar_produtos','cadastrar_produtos','editar_produtos','excluir_produtos',
'gerenciar_departamentos','gerenciar_cestas','imprimir_cestas'];

test('Produtos segue o catálogo de permissões editável já existente',()=>{
  for(const acao of acoes){
    assert.ok(portal.includes("['"+acao+"',"),acao+' não exposta na administração');
    assert.ok(produtos.includes("'"+acao+"'"),acao+' não aplicada na tela');
    assert.ok(sql.includes("'"+acao+"'"),acao+' não registrada no servidor');
  }
  assert.match(portal,/acGroupsBase/);
  assert.match(portal,/portalGruposColaboradores\(portalGruposProducao\(acGroupsBase, d\), d\)/);
  assert.match(sql,/CREATE OR REPLACE FUNCTION bigmais_exp\.pode_produtos_acao_v1/);
  assert.match(sql,/REVOKE ALL ON FUNCTION bigmais_exp\.pode_produtos_acao_v1/);
  assert.match(sql,/tipo_acesso IN \('operacional','admin'\)/);
});

test('Permissões anteriores são preservadas por padrão e novas ações dependem de leitura',()=>{
  assert.match(sql,/WHEN a\.perfil='admin' AND a\.tipo_acesso='admin'/);
  assert.match(sql,/WHEN a\.perfil='atendimento' AND a\.tipo_acesso='operacional'/);
  assert.match(sql,/ARRAY\['consultar_produtos','imprimir_cestas'\]/);
  assert.match(sql,/ARRAY\['consultar_produtos'\]::text\[\]/);
  assert.match(sql,/NOT bigmais_exp\.pode_produtos_acao_v1\('excluir_produtos'\)/);
  assert.match(sql,/NOT bigmais_exp\.pode_produtos_acao_v1\('editar_produtos'\)/);
  assert.match(sql,/NOT bigmais_exp\.pode_produtos_acao_v1\('gerenciar_cestas'\)/);
  assert.match(sql,/NOT bigmais_exp\.pode_produtos_acao_v1\('gerenciar_departamentos'\)/);
});

test('Produtos pendentes derivados de pedidos sem inserir rascunhos automaticamente',()=>{
  assert.match(sql,/CREATE OR REPLACE FUNCTION public\.bigmais_exp_produtos_pendentes_v1/);
  assert.match(sql,/CREATE OR REPLACE FUNCTION public\.bigmais_exp_produto_pendente_concluir_v1/);
  assert.match(sql,/FROM bigmais_exp\.pedidos_itens i/);
  assert.match(sql,/JOIN bigmais_exp\.pedidos p ON p\.id=i\.pedido_pk/);
  assert.match(sql,/FROM bigmais_exp\.produtos c/);
  assert.match(sql,/NOT EXISTS/);
  assert.match(sql,/PARTITION BY bigmais_exp\.normalizar_codigo_produto_exp\(i\.sku\)/);
  assert.match(sql,/current_date-90 AND current_date\+30/);
  assert.match(sql,/bigmais_exp\.pode_produtos_acao_v1\('cadastrar_produtos'\)/);
  assert.match(sql,/public\.bigmais_exp_produtos_cadastrar_v1/);
  assert.doesNotMatch(sql,/\bUPDATE\s+bigmais_exp\.pedidos(?:_itens)?\b/i);
  assert.doesNotMatch(sql,/\bDELETE\s+FROM\s+bigmais_exp\.pedidos(?:_itens)?\b/i);
  assert.doesNotMatch(sql,/\bTRUNCATE\b/i);
});

test('A tela pendente respeita leitura e só oferece conclusão a autorizado',()=>{
  assert.match(produtos,/data-prod-aba="pendentes"/);
  assert.match(produtos,/function pendentes\(\)/);
  assert.match(produtos,/atualizarIndicadorPendentes/);
  assert.match(produtos,/if\(podeCadastrar\(\)\)/);
  assert.match(produtos,/if\(!podeCadastrar\(\)\|\|aba!=='pendentes'\)return/);
  assert.match(produtos,/name="sku" id="prodPendenteSku" readonly/);
  assert.match(produtos,/validarProduto\(Object\.fromEntries\(new FormData\(f\)\.entries\(\)\)\)/);
  assert.match(produtos,/bigmais_exp_produto_pendente_concluir_v1/);
  assert.match(produtos,/bigmais_exp_catalogo_departamento_criar_v1/);
  assert.match(produtos,/Não possui permissão para criar departamento/);
  assert.match(produtos,/sem.*alterar.*pedidos|pedidos existentes não serão alterados/is);
});

test('Versão e contexto produtivo preservados',()=>{
  assert.equal(JSON.parse(f('versao.json')).versao,'v7.4.0');
  assert.match(f('global/js/config.js'),/v7\.4\.0/);
  assert.match(html,/portal-versao" content="v7\.4\.0"/);
  assert.match(f('global/js/modulos-sob-demanda.js'),/gestao-catalogo\.js\?v=v740-rc1-20261229/);
  assert.doesNotMatch(html,/<script src="global\/js\/produtos\/gestao-catalogo\.js/);
  assert.match(html,/<script src="global\/js\/portal-supabase\.js\?v=v740-[\w.-]+"><\/script>/);
  assert.match(portal,/vhjmucuhtgljqskxuhim\.supabase\.co/);
  assert.doesNotMatch(portal,/lnvasplogizmwksncqhs/);
  const manual=f('docs/MANUAL-DO-USUARIO.md');
  assert.match(manual,/## 13\. Administração, perfis, lojas e acessos/);
  assert.match(manual,/## 17\. Produtos, cestas e etiquetas/);
  assert.match(manual,/### Configurar as permissões de Produtos/);
  assert.match(manual,/### Consultar SKUs pendentes de cadastro/);
  assert.match(manual,/Produtos > Pendentes de cadastro/);
});

test('Pendências são consultadas somente na própria guia, sem RPC adicional para o indicador',()=>{
  assert.equal((produtos.match(/bigmais_exp_produtos_pendentes_v1/g)||[]).length,1);
  const abertura=produtos.slice(produtos.indexOf('return {abrir(){'));
  assert.doesNotMatch(abertura,/atualizarIndicadorPendentes\(\)/);
  assert.match(produtos,/atualizarIndicadorPendentes\(termo\?null:total\)/);
  const indicador=produtos.slice(produtos.indexOf('function atualizarIndicadorPendentes('),produtos.indexOf('function pendentes()'));
  assert.doesNotMatch(indicador,/\brpc\(/);
});

test('Filtros têm uma única RPC, cache limitado e invalidação nas gravações',()=>{
  assert.equal((produtos.match(/await rpc\('bigmais_exp_catalogo_filtros_v1',\{\}\)/g)||[]).length,1);
  assert.equal((produtos.match(/await carregarFiltrosCatalogo\(\)/g)||[]).length,4);
  assert.match(produtos,/Date\.now\(\)-cacheFiltros\.em<60000/);
  assert.match(produtos,/cacheFiltros\.abertura===abertura/);
  assert.match(produtos,/bigmais_exp_produto_pendente_concluir_v1'\]\.includes\(nome\)\)invalidarFiltros\(\)/);
  assert.match(produtos,/abertura\+\+;invalidarFiltros\(\);dialog\.dataset\.prodAtivo='false'/);
});
