const VERSAO_PORTAL = "v5.0.7";

// A URL deve ser preenchida apenas com o endpoint v5 autorizado.
const AMBIENTE_PORTAL = "producao";
const API_DEV_LIBERADA = false;
const URL_API_PLANILHA = "https://script.google.com/macros/s/AKfycbxe7TJI58XLcxZweDXV2glQsju7yTU5dIos-3LMHdpqiTq79uGa-h5lOOu3nGgsHoRZ/exec";

// Transporte legado permanece desativado. A API nova utiliza auth-dev.js.
async function portalFetchApi() {
  throw new Error("Recurso legado indisponível. Utilize a versão atual do portal.");
}

const CARGOS_HIERARQUIA = [
  { cargo: "Admin", nivel: 6 },
  { cargo: "Gerente", nivel: 5 },
  { cargo: "Encarregado", nivel: 4 },
  { cargo: "Orientador Técnico", nivel: 4 },
  { cargo: "Assistente de Atendimento", nivel: 3 },
  { cargo: "Assistente de E-commerce", nivel: 3 },
  { cargo: "Motorista", nivel: 2 },
  { cargo: "Ajudante", nivel: 1 },
  { cargo: "Auxiliar de E-commerce", nivel: 1 },
  { cargo: "Auxiliar de Separação de Perecíveis", nivel: 1 },
];

const LOJAS_DISPONIVEIS = [
  "Loja 8 - Bigmais Vila Isa",
  "Loja 9 - Bigmais São Pedro",
];

const PERMISSOES_POR_CARGO = {
  admin: {
    nome: "Admin",
    nivel: 6,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: true,
  },
  gerente: {
    nome: "Gerente",
    nivel: 5,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: false,
  },
  encarregado: {
    nome: "Encarregado",
    nivel: 4,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: false,
  },
  "orientador-tecnico": {
    nome: "Orientador Técnico",
    nivel: 4,
    solicitacoes: true,
    entregas: false,
    producao: true,
    criarUsuarios: false,
  },
  "assistente-de-atendimento": {
    nome: "Assistente de Atendimento",
    nivel: 3,
    solicitacoes: true,
    entregas: false,
    producao: false,
    criarUsuarios: false,
  },
  "assistente-de-e-commerce": {
    nome: "Assistente de E-commerce",
    nivel: 3,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: false,
  },
  motorista: {
    nome: "Motorista",
    nivel: 2,
    solicitacoes: false,
    entregas: true,
    producao: false,
    criarUsuarios: false,
  },
  ajudante: {
    nome: "Ajudante",
    nivel: 1,
    solicitacoes: false,
    entregas: false,
    producao: true,
    criarUsuarios: false,
  },
  "auxiliar-de-e-commerce": {
    nome: "Auxiliar de E-commerce",
    nivel: 1,
    solicitacoes: true,
    entregas: true,
    producao: true,
    criarUsuarios: false,
  },
  "auxiliar-de-separacao-de-pereciveis": {
    nome: "Auxiliar de Separação de Perecíveis",
    nivel: 1,
    solicitacoes: false,
    entregas: false,
    producao: true,
    criarUsuarios: false,
  },
};

// Não publicar nem reutilizar a lista de usuários de produção.
const USUARIOS_PREDEFINIDOS = [];

// A configuração de ensaio usa este marcador; a interface nunca pressupõe que os dados de ensaio sejam operacionais.
const PORTAL_ENSAIO = false;
if(PORTAL_ENSAIO)document.addEventListener("DOMContentLoaded",()=>{const aviso=document.createElement("div");aviso.className="aviso-ensaio-rc2";aviso.textContent="VALIDAÇÃO — CÓPIA DE ENSAIO — NÃO UTILIZAR PARA PAGAMENTOS OU COMUNICAÇÕES";aviso.style.cssText="position:relative;background:#fff0ba;color:#602e00;font-weight:700;padding:10px;text-align:center;z-index:1000";document.body.prepend(aviso);});

// Mesma equivalência de rótulos que a API: número E nome, com/sem marca Bigmais.
function portalChaveLoja(v){const m=String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ').match(/^loja\s+(\d{1,6})\s*-\s*(.+)$/);return m?String(Number(m[1]))+'|'+m[2].replace(/^bigmais\s+/,'').trim():'';}
function portalRotulosLojas(catalogo,extras=[]){const m=new Map();for(const l of [...catalogo,...extras])if(l&&!m.has(portalChaveLoja(l)||l))m.set(portalChaveLoja(l)||l,l);return [...m.values()];}
function portalLojaCanonica(v,lojas){const k=portalChaveLoja(v);return k?lojas.find(l=>portalChaveLoja(l)===k)||v:v;}

if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',()=>document.querySelectorAll('.badge-versao-cabecalho').forEach(el=>el.textContent=VERSAO_PORTAL));
