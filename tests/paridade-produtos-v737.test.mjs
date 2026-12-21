import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const get = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const index = get('index.html');
const catalogo = get('global/js/produtos/gestao-catalogo.js');
const portal = get('global/js/portal-supabase.js');
const news = get('global/js/novidades-portal.js');

test('seis acessos rápidos correspondem a páginas do portal oficial', () => {
  for (const path of [
    './horas/index.html',
    './acompanhar/index.html',
    './consulta-separacao/index.html',
    './coletor/index.html',
    './coletor/acougue.html'
  ]) assert.ok(index.includes('href="' + path + '"'), path);
  assert.match(index, /id="minAtalho51"/);
  for (const label of ['Consulta de protocolos','Consulta de separação',
    'App do Coletor','App do Açougue','Cálculo de Horas','Minhas Entregas'])
    assert.ok(index.includes(label), label);
  assert.doesNotMatch(index, /href="https:\/\/paixa-o\.github\.io\/portal-bigmaisemcasa-desenvolvimento/);
});

test('Argox genérica omite somente a coluna SKU vazia; marcas preservam SKU', () => {
  assert.match(catalogo, /\(conferido\?'<span>'\+escapar\(x\.sku\)\+'<\/span>':''\)/);
  assert.match(catalogo, /\(conferido\?'<span>SKU<\/span>':''\)/);
  assert.match(catalogo, /conferido\?'14% 20% minmax\(0,1fr\)':'14% minmax\(0,1fr\)'/);
  assert.match(catalogo, /const sortidos=validos\.map/);
  assert.match(catalogo, /const tamanho=argox\?'104\.1mm 152\.4mm':'A4'/);
  assert.match(catalogo, /const paginas=argox\?Array\.from\(\{length:quantidade\}/);
});

test('Argox mantém medição e fontes legíveis, sem fundos cinza', () => {
  assert.match(catalogo, /\{fonte:sortidos\.length<=16\?11\.2:10\.5,compacto:false\}/);
  for (const f of ['{fonte:10,compacto:true}', '{fonte:9.6,compacto:true}','{fonte:9,compacto:true}'])
    assert.ok(catalogo.includes(f), f);
  for (const f of ['0.42mm','0.65mm','1.20','1.24','function cabeNaEtiqueta(css)',
    'if(cabeNaEtiqueta(candidato))','background-color:#fff!important','color:#000!important',
    'A composição não cabe com legibilidade'])
    assert.ok(catalogo.includes(f), f);
  assert.match(catalogo, /contagem\.embalagens/);
  assert.match(catalogo, /capaFardo/);
});

test('Produtos deixa os limites por perfil claros e gravações protegidas por RPC', () => {
  assert.match(catalogo, /const podeLer=\(\)=>podeAcessar\(\)&&\['admin','atendimento'\]/);
  assert.match(catalogo, /const podeEditar=\(\)=>podeLer\(\)&&contexto\(\)\?\.perfil==='admin'/);
  assert.match(catalogo, /const podeImprimir=\(\)=>podeLer\(\)/);
  assert.match(catalogo, /id="prodPermissoesResumo"/);
  assert.match(catalogo, /bigmais_exp_cestas_gravar_v1/);
  assert.match(catalogo, /bigmais_exp_produto_excluir_v1/);
  assert.match(portal, /tabProdutos/);
  const md = get('docs/MANUAL-DO-USUARIO.md');
  assert.match(md, /Atendimento.*Consultar catálogo\/cestas|perfil .atendimento./is);
});

test('Novidades são contextualizadas sem conteúdo experimental', () => {
  assert.match(news, /escopo=\(\)=> 'home'/);
  assert.match(news, /function blocosAtuais\(\)/);
  assert.match(portal, /moduloNovidadesAtual/);
  assert.match(portal, /novidadesPortal\.atualizarEscopo\(\)/);
  assert.match(news, /7\.3\.7/);
  assert.doesNotMatch(news, /candidata exclusivamente de desenvolvimento/);
});

test('versão oficial e manual PDF sincronizados', () => {
  assert.equal(JSON.parse(get('versao.json')).versao,'v7.3.7');
  assert.match(get('global/js/config.js'), /v7\.3\.7/);
  for (const path of ['index.html','horas/index.html','entregas/motorista/index.html'])
    assert.match(get(path),/portal-versao" content="v7\.3\.7"/);
  const pdf = get('docs/MANUAL-DO-USUARIO.pdf');
  assert.ok(pdf.startsWith('%PDF-1.4\n'));
  assert.match(pdf,/\/Type \/Pages \/Count 17/);
  assert.equal((pdf.match(/\/Type \/Page \/Parent/g)||[]).length,17);
  const m=pdf.match(/startxref\n(\d+)\n%%EOF\n?$/);
  assert.ok(m);
  assert.equal(pdf.slice(Number(m[1]),Number(m[1])+5),'xref\n');
  assert.match(pdf,/ATUALIZACAO OPERACIONAL 7\.3\.7/);
});
