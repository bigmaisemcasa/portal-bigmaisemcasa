-- Cadastro de remetentes autorizados para futura importação de convites.
-- Não lê Google Agenda, não cria eventos e não armazena credenciais.
create table bigmais_exp.agenda_externa_vinculos_v1 (
 pessoa_id text primary key references bigmais_exp.entregadores(id),
 email text not null unique check (email=lower(btrim(email)) and length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
 ativo boolean not null default false,
 atualizado_em timestamptz not null default clock_timestamp(),
 atualizado_por uuid not null
);
alter table bigmais_exp.agenda_externa_vinculos_v1 enable row level security;
revoke all on bigmais_exp.agenda_externa_vinculos_v1 from public,anon,authenticated;
create function bigmais_exp.agenda_externa_pode_v1(p_pessoa text) returns boolean
language sql stable set search_path='' as $$
 select auth.uid() is not null and bigmais_exp.raiz54(auth.uid())
 and exists (
 select 1 from bigmais_exp.colaboradores_vinculos v
 join bigmais_exp.entregadores e on e.id=v.pessoa_id
 join bigmais_exp.acessos_entregador_exp ae on ae.entregador_id=e.id
 join bigmais_exp.acessos_auth_exp aa on aa.auth_id=ae.auth_id
 where v.pessoa_id=p_pessoa and v.fim_vinculo is null and v.inicio_vinculo<=(now() at time zone 'America/Sao_Paulo')::date
 and e.status='Ativo' and aa.ativo and 'gerenciar_eventos'=any(aa.acoes)
 and bigmais_exp.colaboradores_pode_v1('consultar_colaboradores',v.loja_id)
 and bigmais_exp.registro_colaborador_alvo_v1(p_pessoa))
$$;
create function bigmais_exp.agenda_externa_vinculo_ler_v1(p_pessoa text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r bigmais_exp.agenda_externa_vinculos_v1;
begin
 if not coalesce(bigmais_exp.agenda_externa_pode_v1(p_pessoa),false) then
 raise exception using errcode='42501',message='Vínculo indisponível: é necessário colaborador ativo, com acesso ao portal e permissão de gerenciar eventos.';
 end if;
 select * into r from bigmais_exp.agenda_externa_vinculos_v1 where pessoa_id=p_pessoa;
 return jsonb_build_object('pessoa',p_pessoa,'email',r.email,'ativo',coalesce(r.ativo,false),'atualizado_em',r.atualizado_em);
end $$;
create function bigmais_exp.agenda_externa_vinculo_salvar_v1(p_pessoa text,p_email text,p_ativo boolean,p_confirmado boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare em text:=lower(btrim(p_email)); u text;
begin
 if not coalesce(bigmais_exp.agenda_externa_pode_v1(p_pessoa),false) then
 raise exception using errcode='42501',message='Alteração não autorizada.';
 end if;
 if p_ativo is null or em is null or length(em)>254 or em !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
 raise exception using errcode='22023',message='Informe um endereço de e-mail válido.';
 end if;
 if p_ativo and p_confirmado is distinct from true then
 raise exception using errcode='22023',message='Confirme a titularidade do endereço antes de autorizar.';
 end if;
 perform pg_advisory_xact_lock(902038,1);
 if not coalesce(bigmais_exp.agenda_externa_pode_v1(p_pessoa),false) then raise exception using errcode='42501',message='Alteração não autorizada.';end if;
 if exists(select 1 from bigmais_exp.agenda_externa_vinculos_v1 where email=em and pessoa_id<>p_pessoa) then
 raise exception using errcode='23505',message='Este e-mail já está vinculado a outro colaborador.';
 end if;
 insert into bigmais_exp.agenda_externa_vinculos_v1(pessoa_id,email,ativo,atualizado_por)
 values(p_pessoa,em,p_ativo,auth.uid())
 on conflict(pessoa_id) do update set email=excluded.email,ativo=excluded.ativo,atualizado_em=clock_timestamp(),atualizado_por=excluded.atualizado_por;
 select usuario_id into strict u from bigmais_exp.acessos_auth_exp where auth_id=auth.uid();
 insert into bigmais_exp.auditoria(id,data_hora,usuario_id,acao,referencia,resultado)
 values(gen_random_uuid()::text,clock_timestamp(),u,'configurar_agenda_externa',p_pessoa,case when p_ativo then 'AUTORIZADO' else 'DESATIVADO' end);
 return bigmais_exp.agenda_externa_vinculo_ler_v1(p_pessoa);
end $$;
create function public.bigmais_exp_agenda_externa_vinculo_ler_v1(p_pessoa text) returns jsonb language sql set search_path='' as $$select bigmais_exp.agenda_externa_vinculo_ler_v1(p_pessoa)$$;
create function public.bigmais_exp_agenda_externa_vinculo_salvar_v1(p_pessoa text,p_email text,p_ativo boolean,p_confirmado boolean) returns jsonb language sql set search_path='' as $$select bigmais_exp.agenda_externa_vinculo_salvar_v1(p_pessoa,p_email,p_ativo,p_confirmado)$$;
revoke all on function bigmais_exp.agenda_externa_pode_v1(text), bigmais_exp.agenda_externa_vinculo_ler_v1(text), bigmais_exp.agenda_externa_vinculo_salvar_v1(text,text,boolean,boolean), public.bigmais_exp_agenda_externa_vinculo_ler_v1(text), public.bigmais_exp_agenda_externa_vinculo_salvar_v1(text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function bigmais_exp.agenda_externa_vinculo_ler_v1(text), bigmais_exp.agenda_externa_vinculo_salvar_v1(text,text,boolean,boolean), public.bigmais_exp_agenda_externa_vinculo_ler_v1(text), public.bigmais_exp_agenda_externa_vinculo_salvar_v1(text,text,boolean,boolean) to authenticated;
notify pgrst,'reload schema';
