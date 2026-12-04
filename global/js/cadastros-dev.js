// Filtros locais sobre registros já autorizados. Não faz consultas nem persiste dados.
const devCadastros = (() => {
  const normal = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const lojas = u => String(u.lojas ?? '').split(',').map(x=>x.trim()).filter(Boolean);
  const chave = v => typeof portalChaveLoja==='function' ? portalChaveLoja(v)||v : v;
  const unicas = us => [...new Map(us.flatMap(lojas).map(l=>[chave(l),l])).values()].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  function usuarios(us,f={}) {const q=normal(f.busca);return us.filter(u=>(!f.status||u.status===f.status)&&(!f.loja||lojas(u).some(l=>chave(l)===chave(f.loja)))&&(!q||[u.usuarioId,u.nome,u.cargo].some(v=>normal(v).includes(q))));}
  function entregadores(ds,f={}) {const q=normal(f.busca);return ds.filter(d=>(!f.status||d.status===f.status)&&(!f.funcao||d.funcao===f.funcao)&&(!q||[d.chapa,d.nome].some(v=>normal(v).includes(q))));}
  function pagina(ds,atual=1) {const paginas=Math.max(1,Math.ceil(ds.length/10));atual=Math.max(1,Math.min(paginas,Number.isSafeInteger(atual)?atual:1));return {atual,paginas,itens:ds.slice((atual-1)*10,atual*10)};}
  function indicadores(d){return [['Total de usuários',d.usuarios.length],['Usuários ativos',d.usuarios.filter(u=>u.status==='Ativo').length],['Usuários inativos',d.usuarios.filter(u=>u.status==='Inativo').length],['Lojas cadastradas',d.lojas.length],['Perfis cadastrados',d.perfis.length]];}
  return Object.freeze({usuarios,entregadores,pagina,indicadores,unicas});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=devCadastros;
