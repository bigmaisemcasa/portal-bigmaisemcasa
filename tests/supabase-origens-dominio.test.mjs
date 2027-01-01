import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const institutional = ["'https://bigmaisemcasa.github.io'"];
const custom="'https://portalbigmaisemcasa.com.br'";
const modules=[
  ['bigmais-consulta-separacao','index.ts'],
  ['bigmais-autenticacao','index.ts'],
  ['bigmais-recuperacao','index.ts'],
  ['bigmais-portal','index.ts'],
  ['bigmais-primeiro-acesso','index.ts'],
  ['bigmais-producao','handler.mjs'],
];
for(const [name,file] of modules){
 test(name+' autoriza somente as origens previstas',()=>{
  const code=readFileSync(new URL('../supabase/functions/'+name+'/'+file,import.meta.url),'utf8');
  const match=code.match(/(?:const origins|const ORIGENS)=new Set\((\[[^\]]+\])\)/);
  assert.ok(match,'Lista explicita ausente em '+name);
  const list=match[1];
  for(const origin of [...institutional,custom]) assert.ok(list.includes(origin),'Origem nao autorizada: '+origin);
  assert.equal((list.match(/https:\/\//g)||[]).length,2,'Nao permitir outras origens');
  assert.ok(!code.includes('https://paixa-o.github.io'),'Referência de origem pessoal proibida');
  assert.ok(code.includes("Access-Control-Allow-Origin"),'Cabecalho CORS ausente');
 });
}
for(const name of ['bigmais-recuperacao','bigmais-primeiro-acesso']){
 test(name+' permite callback de recuperacao no dominio proprio',()=>{
  const code=readFileSync(new URL('../supabase/functions/'+name+'/index.ts',import.meta.url),'utf8');
  const callback="'https://portalbigmaisemcasa.com.br/recuperar-senha.html'";
  assert.ok(code.includes(callback));
  assert.ok(code.includes('https://bigmaisemcasa.github.io/portal-bigmaisemcasa/recuperar-senha.html'));
  assert.ok(!code.includes('https://paixa-o.github.io/portal-bigmaisemcasa/recuperar-senha.html'),'Callback pessoal proibido');
 });
}
