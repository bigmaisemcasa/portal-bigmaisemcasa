// Extract text from the ASCII PDF streams produced by gerar_manuais.mjs.
export function textoPdf(pdf) {
  return [...pdf.matchAll(/\(((?:\\.|[^\\()])*)\) Tj ET/g)]
    .map(m => m[1].replace(/\\([0-7]{3}|[\\()])/g, (_, c) =>
      /^[0-7]{3}$/.test(c) ? String.fromCharCode(parseInt(c, 8)) : c))
    .join(' ').replace(/\s+/g, ' ');
}
export function validarPdf(pdf) {
  const pages = Number(pdf.match(/\/Type \/Pages \/Kids \[[^\]]+\] \/Count (\d+)/)?.[1]);
  const actual = (pdf.match(/\/Type \/Page \/Parent/g) || []).length;
  const xref = Number(pdf.match(/startxref\n(\d+)\n%%EOF\n?$/)?.[1]);
  if (!Number.isInteger(pages) || pages !== actual || pdf.slice(xref, xref + 5) !== 'xref\n') {
    throw new Error('PDF inválido: árvore de páginas ou xref');
  }
  return pages;
}
