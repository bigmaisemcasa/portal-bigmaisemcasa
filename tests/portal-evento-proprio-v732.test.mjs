import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('atalho de consulta utiliza o mesmo padrão visual dos botões da Produção',()=>{
 const html=read('index.html');
 const css=read('producao/producao.css');
 assert.match(html,/class="sec producao-nav-link" href="\.\/consulta-separacao\/" target="_blank"/);
 assert.match(css,/#painelProducao \.producao-nav-v615 a\.producao-nav-link \{/);
 for(const rule of ['min-height: 42px','border: 1px solid #b6c9d6','border-radius: 9px','font-weight: 650','text-decoration: none'])
  assert.ok(css.includes(rule),rule);
 assert.match(html,/producao\/producao\.css\?v=v740-rc1-20261229/);
});

test('autoregistro continua restrito a eventos compartilhados autorizados',()=>{
 const sql=read('supabase/colaboradores/hotfix-eventos-proprios-v732.sql');
 assert.match(sql,/registro_evento_proprio_autorizado_v1/);
 assert.match(sql,/ae\.auth_id=auth\.uid\(\)/);
 assert.match(sql,/colaboradores_pode_v1\('gerenciar_eventos',p_loja\)/);
 assert.match(sql,/compartilhar AND t IN \('reuniao','alinhamento','treinamento','reconhecimento','compromisso','demanda'\)/);
 assert.match(sql,/AND obs='' AND bigmais_exp\.registro_evento_proprio_autorizado_v1/);
 assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION bigmais_exp\.registro_colaborador_alvo_v1/);
});

test('eventos entre colegas da loja respeitam permissão e preservam hierarquia funcional',()=>{
 const sql=read('supabase/colaboradores/hotfix-eventos-colegas-loja-v733.sql');
 assert.match(sql,/colaboradores_pode_v1\('gerenciar_eventos',p_loja\)/);
 assert.match(sql,/colaboradores_pode_v1\('consultar_colaboradores',p_loja\)/);
 assert.match(sql,/v\.loja_id=p_loja/);
 assert.match(sql,/v\.fim_vinculo IS NULL/);
 assert.match(sql,/e\.status='Ativo'/);
 assert.match(sql,/registro_evento_destinatario_autorizado_v733/);
 assert.match(sql,/registro_evento_proprio_autorizado_v1/);
 assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION bigmais_exp\.registro_colaborador_alvo_v1/);
 assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION bigmais_exp\.colaboradores_pode_v1/);
});
