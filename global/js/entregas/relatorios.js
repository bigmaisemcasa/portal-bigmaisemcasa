'use strict';
/**
 * Relatórios de Entregas e Excel para RH — módulo autocontido, sem rede ou estado de sessão.
 *
 * devRelatorios: valida, filtra, agrupa e pagina lançamentos já autorizados pelo servidor.
 * devRH: consolida histórico validado e monta XLSX local (ZIP/OOXML sem macros).
 * Não deve consultar dados do Supabase nem aplicar novas regras de acesso.
 * Carregar esta rotina ANTES de portal-supabase.js no index.html.
 * A versão 7.3.4 apenas moveu a lógica; os cálculos originais permanecem idênticos.
 */
// D3: cálculos locais sobre lançamentos já autorizados. Sem rede, persistência ou recálculo de tarifa.
const devRelatorios = (() => {
  const normalizar = (v) =>
    String(v ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();
  const dataBR = (d) => d.split('-').reverse().join('/');
  function filtrar(registros, f = {}, historico = false) {
    if (f.inicio && f.fim && f.inicio > f.fim) throw Error('Data inicial posterior à final.');
    const busca = normalizar(f.busca);
    return registros
      .filter(
        (r) =>
          (!f.inicio || r.data >= f.inicio) &&
          (!f.fim || r.data <= f.fim) &&
          (!f.loja || r.loja === f.loja) &&
          (!f.funcao || r.funcao === f.funcao) &&
          (!f.chapa || (historico ? r.entregadorId : r.chapa) === f.chapa) &&
          (!busca || normalizar(r.nome).includes(busca) || normalizar(r.chapa).includes(busca))
      )
      .sort(
        (a, b) =>
          (f.ordem === 'ASC' ? 1 : -1) * a.data.localeCompare(b.data) ||
          a.nome.localeCompare(b.nome, 'pt-BR') ||
          a.id.localeCompare(b.id)
      );
  }
  function centavos(v) {
    const n = Math.round(v * 100);
    if (typeof v !== 'number' || !Number.isSafeInteger(n) || n < 0 || Math.abs(v * 100 - n) > 1e-6)
      throw Error('Comissão inválida.');
    return n;
  }
  function soma(a, b) {
    const n = a + b;
    if (!Number.isSafeInteger(n)) throw Error('Total fora do limite.');
    return n;
  }
  // A resposta do servidor precisa ser coerente antes de substituir o estado exibido.
  function conferirHistorico(registros, historico = false) {
    if (!Array.isArray(registros)) throw Error('Histórico indisponível.');
    const ids = new Set();
    for (const r of registros) {
      if (!r || typeof r.id !== 'string' || !r.id.trim() || ids.has(r.id))
        throw Error('Identificador de lançamento inválido ou repetido.');
      ids.add(r.id);
      if (
        typeof r.data !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(r.data) ||
        !Number.isFinite(Date.parse(r.data)) ||
        new Date(r.data).toISOString().slice(0, 10) !== r.data
      )
        throw Error('Data de lançamento inválida.');
      if (
        ![r.loja, r.nome, historico ? r.entregadorId : r.chapa].every(
          (v) => typeof v === 'string' && v.trim()
        ) ||
        typeof r.chapa !== 'string' ||
        !['Motorista', 'Ajudante'].includes(r.funcao) ||
        !quantidadeValida(r.quantidade, historico)
      )
        throw Error('Lançamento incompleto.');
      const esperado = centavos(r.tarifa) * r.quantidade,
        gravado = centavos(r.comissao);
      if (!Number.isSafeInteger(esperado) || gravado !== esperado)
        throw Error('Comissão histórica inconsistente.');
    }
    return true;
  }
  function quantidadeValida(n, historico) {
    return (
      typeof n === 'number' &&
      Number.isFinite(n) &&
      n > 0 &&
      n <= Number.MAX_SAFE_INTEGER &&
      Number.isSafeInteger(n)
    );
  }
  // Soma decimal sem arredondar a quantidade armazenada; comissão continua em centavos inteiros.
  function somaQuantidade(a, b, historico) {
    if (!historico) return soma(a, b);
    const partes = (n) => {
      const [m, e = '0'] = String(n).toLowerCase().split('e'),
        [i, f = ''] = m.split('.');
      return [BigInt(i + f), f.length - Number(e)];
    };
    const [x, s] = partes(a),
      [y, t] = partes(b),
      k = Math.max(0, s, t);
    const z = x * 10n ** BigInt(k - s) + y * 10n ** BigInt(k - t);
    const n = Number(z.toString() + 'e-' + k);
    if (!Number.isFinite(n) || n > Number.MAX_SAFE_INTEGER)
      throw Error('Total de quantidade fora do limite.');
    return n;
  }
  function resumir(registros, agrupar = true, historico = false) {
    const grupos = new Map(),
      total = {
        registros: 0,
        motoristas: 0,
        ajudantes: 0,
        centavos: 0,
        centavosMotoristas: 0,
        centavosAjudantes: 0,
      };
    for (const r of registros) {
      if (
        !['Motorista', 'Ajudante'].includes(r.funcao) ||
        !quantidadeValida(r.quantidade, historico)
      )
        throw Error('Lançamento inválido.');
      const c = centavos(r.comissao),
        motorista = r.funcao === 'Motorista',
        q = motorista ? 'motoristas' : 'ajudantes',
        v = motorista ? 'centavosMotoristas' : 'centavosAjudantes';
      total.registros++;
      total[q] = somaQuantidade(total[q], r.quantidade, historico);
      total[v] = soma(total[v], c);
      total.centavos = soma(total.centavos, c);
      // Nome e função históricos podem variar para a mesma chapa; não misturar funções.
      if (!agrupar) continue;
      const chave = JSON.stringify([historico ? r.entregadorId : r.chapa, r.nome, r.funcao]);
      if (!grupos.has(chave))
        grupos.set(chave, {
          chapa: r.chapa,
          nome: r.nome,
          funcao: r.funcao,
          dias: new Set(),
          quantidade: 0,
          centavos: 0,
        });
      const g = grupos.get(chave);
      g.dias.add(r.data);
      g.quantidade = somaQuantidade(g.quantidade, r.quantidade, historico);
      g.centavos = soma(g.centavos, c);
    }
    return {
      ...total,
      grupos: [...grupos.values()]
        .map((g) => ({ ...g, dias: g.dias.size }))
        .sort(
          (a, b) =>
            a.nome.localeCompare(b.nome, 'pt-BR') ||
            a.chapa.localeCompare(b.chapa) ||
            a.funcao.localeCompare(b.funcao)
        ),
    };
  }
  function paginar(registros, pagina = 1, tamanho = 10) {
    if (!Number.isSafeInteger(tamanho) || tamanho < 1) throw Error('Tamanho inválido.');
    const paginas = Math.max(1, Math.ceil(registros.length / tamanho));
    const atual = Math.max(1, Math.min(paginas, Number.isSafeInteger(pagina) ? pagina : 1));
    return { atual, paginas, itens: registros.slice((atual - 1) * tamanho, atual * tamanho) };
  }
  return Object.freeze({
    filtrar,
    resumir,
    paginar,
    dataBR,
    conferirHistorico,
    somaQuantidade,
    quantidadeValida,
  });
})();


// 10.14C1 — exportação local de comissões, sem rede ou bibliotecas externas.
const devRH = (() => {
  const aviso = 'RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO';
  const resumoCab = [
    'Competencia',
    'Loja',
    'CHAPA',
    'Nome',
    'Funcao',
    'CPF',
    'Qtd_Entregas',
    'Tarifa_Unitaria',
    'Valor_Comissao',
    'Lancado_Por',
    'Conferencia',
  ];
  const diarioCab = [
    'Data',
    'Loja',
    'CHAPA',
    'Nome',
    'Funcao',
    'Qtd_Entregas',
    'Tarifa_Unitaria',
    'Valor_Comissao',
    'Lancado_Por',
    'Observacao',
    'Conferencia',
  ];
  const dinheiro = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const cent = (v) => {
    const n = Math.round(v * 100);
    if (typeof v !== 'number' || !Number.isSafeInteger(n) || n < 0 || Math.abs(v * 100 - n) > 1e-6)
      throw Error('Valor monetário inválido.');
    return n;
  };
  const soma = (a, b) => {
    const n = a + b;
    if (!Number.isSafeInteger(n)) throw Error('Total excedido.');
    return n;
  };
  const ordem = (a, b) => a.localeCompare(b, 'pt-BR');
  function consolidar(registros, mes, loja = '', historico = false) {
    if (historico !== true) throw Error('Exportação exige histórico validado.');
    const R =
      typeof devRelatorios !== 'undefined'
        ? devRelatorios
        : typeof require === 'function'
          ? require('./relatorios-dev.js')
          : null;
    if (historico) {
      if (!R) throw Error('Validação indisponível.');
      R.conferirHistorico(registros, true);
    }
    const somaQ = (a, b) => (historico ? R.somaQuantidade(a, b, true) : soma(a, b));
    const aviso = historico
      ? 'RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO'
      : 'RELATÓRIO DE CONFERÊNCIA — VALIDAR ANTES DO PAGAMENTO';
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || typeof loja !== 'string')
      throw Error('Informe uma competência válida.');
    const itens = registros
      .filter((r) => r.data.startsWith(mes + '-') && (!loja || r.loja === loja))
      .sort(
        (a, b) =>
          ordem(a.loja, b.loja) ||
          ordem(a.nome, b.nome) ||
          ordem(a.data, b.data) ||
          ordem(a.id, b.id)
      );
    const grupos = new Map(),
      lojas = new Map(),
      ids = new Set();
    let total = 0,
      motoristas = 0,
      ajudantes = 0;
    const diario = [diarioCab];
    for (const r of itens) {
      ids.add(r.id);
      const c = cent(r.comissao),
        t = cent(r.tarifa);
      if (!historico && c !== t * r.quantidade) throw Error('Comissão histórica inconsistente.');
      const chave = JSON.stringify([
        r.loja,
        historico ? r.entregadorId : r.chapa,
        r.nome,
        r.funcao,
      ]);
      if (!grupos.has(chave))
        grupos.set(chave, { r, q: 0, c: 0, tarifas: new Set(), autores: new Set() });
      const g = grupos.get(chave);
      g.q = somaQ(g.q, r.quantidade);
      g.c = soma(g.c, c);
      g.tarifas.add(t);
      g.autores.add(r.lancadoPor);
      if (!lojas.has(r.loja)) lojas.set(r.loja, { motoristas: 0, ajudantes: 0, c: 0 });
      const l = lojas.get(r.loja),
        k = r.funcao === 'Motorista' ? 'motoristas' : 'ajudantes';
      l[k] = somaQ(l[k], r.quantidade);
      l.c = soma(l.c, c);
      total = soma(total, c);
      if (k === 'motoristas') motoristas = somaQ(motoristas, r.quantidade);
      else ajudantes = somaQ(ajudantes, r.quantidade);
      diario.push([
        r.data.split('-').reverse().join('/'),
        r.loja,
        r.chapa,
        r.nome,
        r.funcao,
        r.quantidade,
        t / 100,
        c / 100,
        r.lancadoPor,
        r.observacao,
        aviso,
      ]);
    }
    const resumo = [
      resumoCab,
      ...Array.from(grupos.values(), (g) => [
        mes,
        g.r.loja,
        g.r.chapa,
        g.r.nome,
        g.r.funcao,
        '',
        g.q,
        g.tarifas.size === 1 ? [...g.tarifas][0] / 100 : 'Variável',
        g.c / 100,
        [...g.autores].sort(ordem).join(', '),
        aviso,
      ]),
      [
        'TOTAL GERAL',
        loja || 'Todas autorizadas',
        '',
        '',
        '',
        '',
        null,
        null,
        total / 100,
        'Quantidades por função: motoristas ' + motoristas + '; ajudantes ' + ajudantes,
        aviso,
      ],
    ];
    const assunto =
      'Relatório de Comissão de Entregas - ' +
      (loja || 'Todas as lojas autorizadas') +
      ' - Competência ' +
      mes;
    const corpo = [
      'Olá,',
      '',
      'Segue o relatório de comissões de entregas referente à competência ' + mes + '.',
      '',
      'Registros consolidados: ' + grupos.size,
      'Quantidade de motoristas: ' + motoristas,
      'Quantidade de ajudantes: ' + ajudantes,
      'Comissão total: ' + dinheiro(total / 100),
      '',
      ...Array.from(
        lojas,
        ([n, l]) =>
          n +
          ': motoristas ' +
          l.motoristas +
          ' | ajudantes ' +
          l.ajudantes +
          ' | ' +
          dinheiro(l.c / 100)
      ),
      '',
      'Atenciosamente,',
    ].join('\n');
    return {
      resumo,
      diario,
      assunto,
      corpo,
      total,
      motoristas,
      ajudantes,
      registros: itens.length,
      grupos: grupos.size,
    };
  }
  // OOXML mínimo: células de texto inline, sem fórmulas, macros, links ou conexões externas.
  const xml = (s) =>
    String(s)
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  function sheet(rows, moedas) {
    return (
      decl +
      `<worksheet xmlns="${ns}"><cols>${[14, 26, 14, 34, 16, 16, 17, 18, 22, 42, 55].map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>` +
      rows
        .map(
          (r, i) =>
            `<row r="${i + 1}">` +
            r
              .map((v, j) => {
                if (v === null) return '';
                const ref = String.fromCharCode(65 + j) + (i + 1),
                  style =
                    i === 0
                      ? ' s="1"'
                      : moedas.includes(j) && typeof v === 'number'
                        ? ' s="2"'
                        : '';
                return typeof v === 'number'
                  ? `<c r="${ref}"${style}><v>${v}</v></c>`
                  : `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
              })
              .join('') +
            '</row>'
        )
        .join('') +
      '</sheetData></worksheet>'
    );
  }
  const enc = (s) => new TextEncoder().encode(s);
  const crcTabela = Uint32Array.from({ length: 256 }, (_, i) => {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  function crc(b) {
    let c = 0xffffffff;
    for (const v of b) c = crcTabela[(c ^ v) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    const partes = [],
      central = [];
    let off = 0,
      cd = 0;
    for (const [name, txt] of Object.entries(files)) {
      const n = enc(name),
        b = enc(txt),
        c = crc(b),
        h = new Uint8Array(30 + n.length),
        v = new DataView(h.buffer);
      v.setUint32(0, 0x04034b50, true);
      v.setUint16(4, 20, true);
      v.setUint16(12, 33, true);
      v.setUint32(14, c, true);
      v.setUint32(18, b.length, true);
      v.setUint32(22, b.length, true);
      v.setUint16(26, n.length, true);
      h.set(n, 30);
      partes.push(h, b);
      const z = new Uint8Array(46 + n.length),
        w = new DataView(z.buffer);
      w.setUint32(0, 0x02014b50, true);
      w.setUint16(4, 20, true);
      w.setUint16(6, 20, true);
      w.setUint16(14, 33, true);
      w.setUint32(16, c, true);
      w.setUint32(20, b.length, true);
      w.setUint32(24, b.length, true);
      w.setUint16(28, n.length, true);
      w.setUint32(42, off, true);
      z.set(n, 46);
      central.push(z);
      off += h.length + b.length;
      cd += z.length;
    }
    const end = new Uint8Array(22),
      v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, central.length, true);
    v.setUint16(10, central.length, true);
    v.setUint32(12, cd, true);
    v.setUint32(16, off, true);
    const out = new Uint8Array(off + cd + 22);
    let p = 0;
    for (const b of [...partes, ...central, end]) {
      out.set(b, p);
      p += b.length;
    }
    return out;
  }
  function excel(d) {
    if (!d.registros) throw Error('Nenhum lançamento na competência.');
    const pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
    return zip({
      '[Content_Types].xml':
        decl +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
      '_rels/.rels':
        decl +
        `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml':
        decl +
        `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Resumo_RH" sheetId="1" r:id="rId1"/><sheet name="Detalhamento_Diario" sheetId="2" r:id="rId2"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels':
        decl +
        `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml':
        decl +
        `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
      'xl/worksheets/sheet1.xml': sheet(d.resumo, [7, 8]),
      'xl/worksheets/sheet2.xml': sheet(d.diario, [6, 7]),
    });
  }
  return Object.freeze({ consolidar, excel });
})();


// Compatibilidade com testes executados no Node; no browser as constantes
// devRelatorios e devRH são visíveis entre scripts clássicos na mesma página.
if (typeof module !== 'undefined' && module.exports) module.exports = Object.freeze({ devRelatorios, devRH });
