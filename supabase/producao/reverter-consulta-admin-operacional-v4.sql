-- Reversao exclusivamente da consulta v4 candidata.
-- NAO executar quando o portal ou a Edge Function estiver usando a v4.
-- Nao afeta a v1, a v2, a v3 nem os dados de producao.
DROP FUNCTION IF EXISTS public.bigmais_exp_producao_admin_operacional_v4(uuid,uuid,text);
