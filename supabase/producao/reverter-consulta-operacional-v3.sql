-- Reversão da consulta v3 SOMENTE quando não existir Edge Function nem
-- interface consumindo-a. A v2 nunca é alterada.
-- Este arquivo é um procedimento manual, não é executado automaticamente.
DROP FUNCTION IF EXISTS public.bigmais_exp_producao_consulta_operacional_v3(uuid,uuid,text,text);
