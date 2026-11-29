const VERSAO_PORTAL = "v3.1.17";

// URL do App da Web gerada no Google Apps Script
const URL_API_PLANILHA =
  "https://script.google.com/macros/s/AKfycbybrz57VLod4huOF5dyo09YfAEQW_JWMYPTAgGhlTO6hyCmTTzbNts2Wd8FUyRiHFNZcA/exec";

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

const USUARIOS_PREDEFINIDOS = [
  {
    id: "admin",
    nome: "Admin",
    cargo: "Admin",
    lojas: ["Admin"],
    rotulo: "Admin — Administrador Geral",
  },
  {
    id: "guilherme-paixao",
    nome: "Guilherme Paixão",
    cargo: "Admin",
    lojas: ["Loja 9 - Bigmais São Pedro"],
    rotulo: "Guilherme Paixão — Admin (Loja 9)",
  },
  {
    id: "phillip-abreu",
    nome: "Phillip Abreu",
    cargo: "Gerente",
    lojas: ["Loja 8 - Bigmais Vila Isa", "Loja 9 - Bigmais São Pedro"],
    rotulo: "Phillip Abreu — Gerente (Lojas 8 e 9)",
  },
  {
    id: "kellen-pires",
    nome: "Kellen Pires",
    cargo: "Encarregado",
    lojas: ["Loja 8 - Bigmais Vila Isa"],
    rotulo: "Kellen Pires — Encarregado (Loja 8)",
  },
  {
    id: "henrique-freitas",
    nome: "Henrique Freitas",
    cargo: "Encarregado",
    lojas: ["Loja 9 - Bigmais São Pedro"],
    rotulo: "Henrique Freitas — Encarregado (Loja 9)",
  },
];