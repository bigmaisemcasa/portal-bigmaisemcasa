-- Conferencia agregada: nao retorna informacoes de colaboradores.
-- A funcao de escopo e a mesma usada pela Producao; nao amplia autorizacoes.
SELECT l.numero AS loja, COUNT(DISTINCT a.auth_id) AS perfis_operacionais_autorizados
FROM bigmais_exp.lojas l CROSS JOIN bigmais_exp.acessos_auth_exp a
WHERE a.ativo AND a.tipo_acesso='operacional' AND l.numero IN ('8','9')
 AND bigmais_exp.loja_no_escopo_exp(a.perfil,a.loja_id,a.lojas_adicionais,'Loja '||l.numero||' - '||l.nome)
GROUP BY l.numero ORDER BY l.numero;

SELECT COUNT(*) FILTER(WHERE coalesce(array_length(lojas_adicionais,1),0)>0) AS com_lojas_adicionais,
 COUNT(*) FILTER(WHERE coalesce(array_length(lojas_adicionais,1),0)=0) AS sem_lojas_adicionais
FROM bigmais_exp.acessos_auth_exp WHERE ativo AND tipo_acesso='operacional';
