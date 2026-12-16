import { grupoSeparacao, chaveGrupoSeparacao } from './grupos-separacao.mjs?v=v7.0.0';
// Unidades anunciadas: somente observações explícitas e inequívocas, nunca números avulsos.
export function unidadesNaObservacao(observacao) {
  if (typeof observacao !== 'string') return null;
  const m = observacao.trim().match(/^([1-9]\d{0,5})\s+unidade(?:s|\(s\))?\.?$/i);
  return m ? Number(m[1]) : null;
}
// Três modelos de mapa; quantidades exatas em milésimos.
function gerarMapasProducao(linhas) {
  if (!Array.isArray(linhas) || linhas.length > 50000) throw Error('Lista de itens inválida.');
  const vistas = new Set(),
    grupos = new Map(),
    totais = new Map(),
    analitico = [];
  const txt = (v, max = 300) => {
    if (v == null) return '';
    if (typeof v !== 'string' || v.length > max) throw Error('Campo inválido.');
    return v;
  };
  function mil(v) {
    const s = String(v);
    if (!/^\d{1,11}(\.\d{1,3})?$/.test(s)) throw Error('Quantidade inválida.');
    const [a, b = ''] = s.split('.');
    const n = Number(a) * 1000 + Number(b.padEnd(3, '0'));
    if (!Number.isSafeInteger(n)) throw Error('Quantidade acima do limite.');
    return n;
  }
  function soma(a, b) {
    const n = a + b;
    if (!Number.isSafeInteger(n)) throw Error('Total acima do limite.');
    return n;
  }
  const dec = (n) => String(Math.floor(n / 1000)) + '.' + String(n % 1000).padStart(3, '0');
  const collator = new Intl.Collator('pt-BR', { numeric: true });
  const cmp = (a, b) => collator.compare(a, b);
  for (const i of linhas) {
    const id = txt(i.item_id, 24),
      loja = txt(i.loja_id, 120),
      departamento = txt(i.departamento, 120),
      pedido = txt(i.pedido_id, 24),
      sku = txt(i.sku, 32),
      unidade = txt(i.unidade, 2);
    if (
      !/^[1-9]\d{0,23}$/.test(id) ||
      vistas.has(id) ||
      !loja ||
      !departamento ||
      !pedido ||
      !sku ||
      !['KG', 'UN'].includes(unidade)
    )
      throw Error('Item duplicado ou classificação incompleta.');
    vistas.add(id);
    // Status da origem não equivale a separação realizada. A seleção é explícita.
    if (i.item_cortado === true) continue;
    const q = mil(i.qtd_origem);
    if (q === 0) continue;
    if (unidade === 'UN' && q % 1000 !== 0) throw Error('Quantidade fracionária em UN.');
    const unidades =
      i.unidades_explicitas == null
        ? unidade === 'UN'
          ? q / 1000
          : unidadesNaObservacao(i.observacao)
        : i.unidades_explicitas;
    if (
      unidades !== null &&
      (!Number.isSafeInteger(unidades) ||
        unidades < 0 ||
        (unidade === 'UN' && unidades !== q / 1000))
    )
      throw Error('Unidades inválidas.');
    const row = {
      item_id: id,
      loja_id: loja,
      departamento,
      ...(i.grupo_separacao ? {grupo_separacao:grupoSeparacao(i)} : {}),
      pedido_id: pedido,
      rota: i.modalidade === 'RETIRADA' ? 'RETIRADA' : txt(i.rota, 120),
      sku,
      ean: txt(i.ean, 64),
      descricao: txt(i.descricao),
      unidade,
      quantidade: dec(q),
      unidades,
      observacao: txt(i.observacao, 2000),
      separador: txt(i.separador, 120),
      feito: i.situacao_separacao === 'SEPARADO',
    };
    analitico.push(row);
    const key = JSON.stringify([loja, departamento, chaveGrupoSeparacao(row), sku, unidade]);
    let g = grupos.get(key);
    if (!g) {
      g = {
        loja_id: loja,
        departamento,
        ...(row.grupo_separacao ? {grupo_separacao:row.grupo_separacao} : {}),
        sku,
        ean: row.ean,
        descricao: row.descricao,
        unidade,
        q: 0,
        unidades: 0,
        unidades_completas: true,
        peso_sem_unidades: 0,
        separadores: new Set(),
        pedidos: [],
      };
      grupos.set(key, g);
    }
    // Dados do catálogo inconsistentes não devem ser encobertos por consolidação.
    if (g.ean !== row.ean || g.descricao !== row.descricao)
      throw Error('Descrição ou EAN divergente para o mesmo SKU.');
    g.q = soma(g.q, q);
    if (unidades === null) {
      g.unidades_completas = false;
      g.peso_sem_unidades = soma(g.peso_sem_unidades, q);
    } else g.unidades = soma(g.unidades, unidades);
    if (row.separador) g.separadores.add(row.separador);
    g.pedidos.push({
      pedido_id: pedido,
      rota: row.rota,
      quantidade: row.quantidade,
      unidades,
      observacao: row.observacao,
      separador: row.separador,
    });
    const tk = JSON.stringify([loja, departamento, chaveGrupoSeparacao(row), unidade]);
    const t = totais.get(tk) || { loja_id: loja, departamento, ...(row.grupo_separacao ? {grupo_separacao:row.grupo_separacao} : {}), unidade, q: 0 };
    t.q = soma(t.q, q);
    totais.set(tk, t);
  }
  const sort = (a, b) =>
    cmp(a.loja_id, b.loja_id) ||
    cmp(a.departamento, b.departamento) ||
    cmp(a.descricao, b.descricao) ||
    cmp(a.sku, b.sku) ||
    cmp(a.unidade, b.unidade);
  analitico.sort(
    (a, b) =>
      cmp(a.loja_id, b.loja_id) ||
      cmp(a.departamento, b.departamento) ||
      cmp(a.rota, b.rota) ||
      cmp(a.pedido_id, b.pedido_id) ||
      cmp(a.sku, b.sku)
  );
  const agrupados = [...grupos.values()]
    .map((g) => ({
      loja_id: g.loja_id,
      departamento: g.departamento,
      ...(g.grupo_separacao ? {grupo_separacao:g.grupo_separacao} : {}),
      sku: g.sku,
      ean: g.ean,
      descricao: g.descricao,
      unidade: g.unidade,
      quantidade: dec(g.q),
      unidades: g.unidades_completas ? g.unidades : null,
      unidades_confirmadas: g.unidades,
      peso_sem_unidades: dec(g.peso_sem_unidades),
      separadores: [...g.separadores].sort(cmp),
      pedidos: g.pedidos.sort((a, b) => cmp(a.rota, b.rota) || cmp(a.pedido_id, b.pedido_id)),
    }))
    .sort(sort);
  return {
    analitico,
    consolidado: agrupados.map(({ pedidos, ...g }) => g),
    mapaPorProduto: agrupados,
    totais: [...totais.values()].map(({ q, ...t }) => ({ ...t, quantidade: dec(q) })),
  };
}
// O peso sem indicação de peças nunca é convertido em unidades estimadas.
export function textoUnidadesMapa(i) {
  if (i.unidades !== null && i.unidades !== undefined) return String(i.unidades);
  if (i.unidade === 'KG' && i.unidades_confirmadas > 0 && Number(i.peso_sem_unidades) > 0)
    return i.unidades_confirmadas + ' UN + ' + Number(i.peso_sem_unidades).toLocaleString('pt-BR', {maximumFractionDigits:3}) + ' kg';
  return '—';
}
export { gerarMapasProducao };
