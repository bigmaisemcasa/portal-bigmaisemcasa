-- Classificação visual efetiva; preserva finalidades históricas e regras de cadastro.
CREATE OR REPLACE FUNCTION bigmais_exp.colaboradores_equipe_visual_v1()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d jsonb; equipe jsonb;
begin
 if auth.uid() is null then raise exception using errcode='42501',message='Consulta não autorizada.';end if;
 d:=bigmais_exp.colaboradores_equipe_listar_v1();
 select coalesce(jsonb_agg(p.item || jsonb_build_object('chapa',e.chapa,'finalidades',to_jsonb(array(select f from unnest(bigmais_exp.funcionario_finalidades_v1(e.id)) f
 where f not in ('usuario','consulta','separacao')
 or (f='usuario' and acesso.tipo in ('operacional','admin'))
 or (f='consulta' and acesso.tipo='individual')
 or (f='separacao' and acesso.separacao))), 'tipo_acesso_efetivo',acesso.tipo, 'lojas_edicao',case when bigmais_exp.raiz54(auth.uid()) then to_jsonb(e.lojas_funcionais) else '[]'::jsonb end,
 'conta_vinculada',case when bigmais_exp.raiz54(auth.uid()) then exists(select 1 from bigmais_exp.acessos_entregador_exp a where a.entregador_id=e.id) else null end,
 'entregas_historicas',case when bigmais_exp.raiz54(auth.uid()) then (select coalesce(jsonb_agg(jsonb_build_object('funcao',t.funcao,'total',t.total) order by t.funcao),'[]'::jsonb) from (select l.funcao,count(*) total from bigmais_exp.lancamentos_entregas l where l.entregador_id=e.id group by l.funcao) t) else '[]'::jsonb end) order by p.ord),'[]'::jsonb)
 into equipe from jsonb_array_elements(d->'equipe') with ordinality p(item,ord)
 join bigmais_exp.entregadores e on e.id=p.item->>'id'
 cross join lateral (
 select coalesce((select a.tipo_acesso from bigmais_exp.acessos_entregador_exp v
 join bigmais_exp.acessos_auth_exp a on a.auth_id=v.auth_id
 where v.entregador_id=e.id and v.ativo and a.ativo and e.status='Ativo'
 and a.tipo_acesso in ('admin','operacional','individual')
 order by case a.tipo_acesso when 'admin' then 1 when 'operacional' then 2 else 3 end limit 1),'sem_acesso') tipo,
 exists(select 1 from bigmais_exp.acessos_entregador_exp v
 join bigmais_exp.acessos_auth_exp a on a.auth_id=v.auth_id
 join bigmais_exp.producao_habilitacoes_separador_v1 h on h.auth_id=v.auth_id and h.habilitado
 where v.entregador_id=e.id and v.ativo and a.ativo and e.status='Ativo'
 and a.tipo_acesso in ('admin','operacional','individual')) separacao
 ) acesso
 where bigmais_exp.colaboradores_pode_v1('consultar_colaboradores',p.item->>'loja');
 return jsonb_set(d,'{equipe}',equipe);
end;
$function$;
notify pgrst,'reload schema';
