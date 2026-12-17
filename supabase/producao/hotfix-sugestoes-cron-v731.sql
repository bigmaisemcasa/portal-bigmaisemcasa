-- Cron oficial: executa a cada minuto, somente sugestões sem resposta por 2 horas.
BEGIN;
SET LOCAL lock_timeout='3s';
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
SELECT cron.schedule('bigmais-acougue-expirar-sugestoes-v731','* * * * *',
 'SELECT bigmais_exp.acougue_expirar_aguardando_v731()');
COMMIT;