/**
 * Static inventory of browser code. Read-only, no network or database access.
 * Usage: node scripts/auditar-estrutura.mjs [--syntax]
 * The optional flag runs Node's parser for .js/.mjs; browser runtime and SQL
 * still require dedicated tests. Metrics are heuristics, not dead-code proof.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve, relative, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const raiz = fileURLToPath(new URL('../', import.meta.url));
export const entradas = [
  'index.html',
  'coletor/index.html',
  'coletor/acougue.html',
  'consulta-separacao/index.html',
  'entregas/motorista/index.html',
  'horas/index.html',
  'acompanhar/index.html',
  'recuperar-senha.html',
  'admin/usuarios.html',
];

const diretorios = [
  'global', 'producao', 'coletor', 'consulta-separacao',
  'solicitacoes', 'entregas', 'acompanhar', 'horas', 'home', 'login', 'admin',
];
const extensoes = new Set(['.html', '.js', '.mjs', '.css']);
const duplicados = lista => [...new Set(lista.filter((v, i) => lista.indexOf(v) !== i))];
const semCache = valor => valor.split(/[?#]/, 1)[0];
const externo = valor => /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(valor);

function arquivosEm(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(entrada => {
    const caminho = resolve(dir, entrada.name);
    if (entrada.name === '__tests__' || entrada.name === 'node_modules') return [];
    if (entrada.isDirectory()) return arquivosEm(caminho);
    return entrada.isFile() && extensoes.has(extname(caminho)) &&
      !/\.test\.[cm]?js$/.test(caminho) ? [caminho] : [];
  });
}

export function analisarHtml(html, arquivo, base = raiz) {
  const markup = html.replace(/<!--[\s\S]*?-->/g, '');
  const ids = [...markup.matchAll(/\s+id\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  const scripts = [...markup.matchAll(/<script\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/gi)]
    .map(m => m[1]);
  const estilos = [...markup.matchAll(/<link\b[^>]*\shref\s*=\s*["']([^"']+\.css(?:[?#][^"']*)?)["']/gi)]
    .map(m => m[1]);
  const ausentes = [];
  for (const ref of [...scripts, ...estilos]) {
    if (externo(ref)) continue;
    const destino = resolve(dirname(resolve(base, arquivo)), semCache(ref));
    if (!destino.startsWith(resolve(base) + sep) || !existsSync(destino)) {
      ausentes.push(ref);
    }
  }
  return {
    arquivo,
    ids: ids.length,
    idsDuplicados: duplicados(ids),
    scripts: scripts.length,
    estilos: estilos.length,
    scriptsDuplicados: duplicados(scripts.map(semCache)),
    estilosDuplicados: duplicados(estilos.map(semCache)),
    recursosAusentes: ausentes,
  };
}

export function medirCodigo(conteudo, arquivo) {
  const linhas = conteudo.split(/\r?\n/);
  return {
    arquivo,
    caracteres: conteudo.length,
    linhas: linhas.length,
    linhasAcima180: linhas.filter(l => l.length > 180).length,
    linhasAcima300: linhas.filter(l => l.length > 300).length,
    declaracoesFuncao: [...conteudo.matchAll(/^\s*(?:async\s+)?function\s+[\w$]+\s*\(/gm)].length,
    // Contagens textuais: não representam número de chamadas executadas.
    ocorrenciasFetch: (conteudo.match(/\bfetch\s*\(/g) || []).length,
    ocorrenciasIntervalo: (conteudo.match(/\bsetInterval\s*\(/g) || []).length,
    ocorrenciasInnerHTML: (conteudo.match(/\.innerHTML\s*=/g) || []).length,
  };
}

export function auditar({ base = raiz, syntax = false } = {}) {
  const caminhos = new Set([
    ...entradas.map(p => resolve(base, p)),
    ...diretorios.flatMap(d => arquivosEm(resolve(base, d))),
  ]);
  const arquivos = [];
  const paginas = [];
  const errosSintaxe = [];
  for (const caminho of [...caminhos].sort()) {
    const arquivo = relative(base, caminho).split(sep).join('/');
    if (!existsSync(caminho)) {
      paginas.push({ arquivo, entradaAusente: true });
      continue;
    }
    const conteudo = readFileSync(caminho, 'utf8');
    arquivos.push(medirCodigo(conteudo, arquivo));
    if (extname(caminho) === '.html') paginas.push(analisarHtml(conteudo, arquivo, base));
    if (syntax && ['.js', '.mjs'].includes(extname(caminho))) {
      const check = spawnSync(process.execPath, ['--check', caminho], { encoding: 'utf8' });
      if (check.status !== 0) errosSintaxe.push({ arquivo, resultado: check.status });
    }
  }
  return {
    arquivos: arquivos.length,
    totalCaracteres: arquivos.reduce((n, a) => n + a.caracteres, 0),
    maiores: [...arquivos].sort((a, b) => b.caracteres - a.caracteres).slice(0, 20),
    paginas,
    codigo: arquivos,
    errosSintaxe,
    verificouSintaxe: syntax,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const resultado = auditar({ syntax: process.argv.includes('--syntax') });
  console.log(JSON.stringify(resultado, null, 2));
  if (resultado.errosSintaxe.length) process.exitCode = 1;
}
