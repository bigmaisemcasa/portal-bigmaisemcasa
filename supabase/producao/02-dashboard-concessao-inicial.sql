-- CANDIDATA: executar só após aprovação, backup, confirmação de atualização dos clientes e RPCs disponíveis.
-- Revisar lista de administradores autorizados, manter concessão explícita.
-- A consulta abaixo é somente leitura; não conceder automaticamente.
SELECT count(*) AS administradores_ativos FROM bigmais_exp.acessos_auth_exp WHERE ativo AND perfil='admin' AND tipo_acesso='admin';
-- Concessão pelo painel de Acessos ou atualização controlada de IDs aprovados.
-- O UPDATE geral do desenvolvimento não faz parte desta candidata.
