-- Pré-verificação SOMENTE LEITURA da produção; não é migração. Espera-se OK em todas as linhas.
-- Se houver divergência, não prosseguir sem revisar o diff da função.
WITH referencia(assinatura,hash_esperado) AS (VALUES
 ('public.bigmais_exp_contexto_acesso()','0cb6e646566693bedae824e3333feb8c'),
 ('bigmais_exp.importar_pedidos_lote_v1(text,text,bigint,text,jsonb)','93d63eacf9f4c6107144809cf574612e'),
 ('public.bigmais_exp_atualizar_base_pedidos_v1(uuid,uuid,text,text,bigint,jsonb,text)','1ce51024706a7437004e58e22274ecd6'),
 ('public.bigmais_exp_producao_coletor_v1(uuid,uuid,text,jsonb)','d12b241033c4bdd15f4971551f2db687'),
 ('bigmais_exp.acoes_perfil_base_exp(text)','c2a56ae46868138371f565c9f54dd84e'),
 ('bigmais_exp.producao_coletor_operar_v740(uuid,uuid,text,jsonb)','1d2b65b4f505b811bdffdba4b665cc18')
)
SELECT assinatura,hash_esperado, CASE WHEN to_regprocedure(assinatura) IS NOT NULL THEN md5(pg_get_functiondef(to_regprocedure(assinatura))) END hash_atual,
CASE WHEN to_regprocedure(assinatura) IS NULL THEN 'AUSENTE' WHEN md5(pg_get_functiondef(to_regprocedure(assinatura)))=hash_esperado THEN 'OK' ELSE 'DIVERGENTE' END status
FROM referencia ORDER BY assinatura;
