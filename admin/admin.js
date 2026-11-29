const CHAVE_USUARIOS_ADMIN = "portal_bigmais_usuarios_admin_v1";
const CHAVE_LOJAS_ADMIN = "portal_bigmais_lojas_admin_v1";

const LOJAS_INICIAIS_PADRAO = [
  { id: "loja-1", numero: "1", nome: "Bigmais Esplanada", endereco: "", cnpj: "" },
  { id: "loja-2", numero: "2", nome: "Bigmais Ilha", endereco: "", cnpj: "" },
  { id: "loja-3", numero: "3", nome: "Bigmais Vila Isa", endereco: "", cnpj: "" },
  { id: "loja-4", numero: "4", nome: "Bigmais Altinópolis", endereco: "", cnpj: "" },
  { id: "loja-5", numero: "5", nome: "Bigmais Grã Duquesa", endereco: "", cnpj: "" },
  { id: "loja-6", numero: "6", nome: "Bigmais Lagoa Santa", endereco: "", cnpj: "" },
  { id: "loja-7", numero: "7", nome: "Bigmais Jardim Pérola", endereco: "", cnpj: "" },
  { id: "loja-8", numero: "8", nome: "Bigmais Vila Isa", endereco: "", cnpj: "" },
  { id: "loja-9", numero: "9", nome: "Bigmais São Pedro", endereco: "", cnpj: "" },
  { id: "loja-10", numero: "10", nome: "Bigmais Ipatinga", endereco: "", cnpj: "" },
  { id: "loja-11", numero: "11", nome: "Bigmais Santa Rita", endereco: "", cnpj: "" },
  { id: "loja-12", numero: "12", nome: "Bigmais Caratinga", endereco: "", cnpj: "" },
  { id: "loja-14", numero: "14", nome: "Bigmais Manhuaçu", endereco: "", cnpj: "" },
];

let usuariosSistema = [];
let perfisSistema = [];
let lojasSistema = [];
let solicitacoesResetSenha = [];

function normalizarStatusUsuario(valor) {
  const v = String(valor || "").trim().toLowerCase();
  return v === "inativo" || v === "inativos" ? "Inativo" : "Ativo";
}

function normalizarLojasArray(lojas) {
  if (Array.isArray(lojas)) {
    return lojas.map((l) => String(l).trim()).filter(Boolean);
  }
  if (typeof lojas === "string" && lojas.trim()) {
    return lojas
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean);
  }
  return [];
}

function escaparHTMLAdmin(texto) {
  const aspas = String.fromCharCode(34);
  const eComercial = String.fromCharCode(38);
  const menorQue = String.fromCharCode(60);
  const maiorQue = String.fromCharCode(62);

  return String(texto ?? "")
    .split(eComercial)
    .join(`${eComercial}amp;`)
    .split(menorQue)
    .join(`${eComercial}lt;`)
    .split(maiorQue)
    .join(`${eComercial}gt;`)
    .split(aspas)
    .join(`${eComercial}quot;`);
}

function atualizarStatusAdmin(estado, texto) {
  const el = document.getElementById("status-banco-admin");
  if (!el) return;
  el.className = "status-sincronizacao";
  if (estado) el.classList.add(estado);
  el.textContent = texto;
}

function formatarRotuloLoja(loja) {
  if (!loja) return "";
  const num = String(loja.numero || "").trim();
  const nome = String(loja.nome || "").trim();
  if (!num) return nome;
  if (nome.toLowerCase().startsWith("loja ")) return nome;
  return `Loja ${num} - ${nome}`;
}

function formatarInputCNPJ(input) {
  let v = String(input.value || "").replace(/\D/g, "").slice(0, 14);
  if (v.length > 12) {
    v = v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2}).*/, "$1.$2.$3/$4-$5");
  } else if (v.length > 8) {
    v = v.replace(/^(\d{2})(\d{3})(\d{3})(\d{1,4}).*/, "$1.$2.$3/$4");
  } else if (v.length > 5) {
    v = v.replace(/^(\d{2})(\d{3})(\d{1,3}).*/, "$1.$2.$3");
  } else if (v.length > 2) {
    v = v.replace(/^(\d{2})(\d{1,3}).*/, "$1.$2");
  }
  input.value = v;
}

function normalizarRegistroLoja(item) {
  const numero = String(item?.numero || "").trim();
  const nome = String(item?.nome || "").trim();
  const id =
    String(item?.id || "").trim() ||
    `loja-${numero.toLowerCase().replace(/[^a-z0-9]+/g, "-") || Date.now()}`;

  return {
    id,
    numero,
    nome,
    endereco: String(item?.endereco || "").trim(),
    cnpj: String(item?.cnpj || "").trim(),
    atualizadoEm: String(item?.atualizadoEm || "").trim(),
  };
}

function ordenarLojasSistema(lista) {
  return lista.slice().sort((a, b) => {
    const na = parseInt(String(a.numero).replace(/\D/g, ""), 10);
    const nb = parseInt(String(b.numero).replace(/\D/g, ""), 10);
    if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
    return String(a.numero).localeCompare(String(b.numero), "pt-BR");
  });
}

function carregarLojasLocais() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAVE_LOJAS_ADMIN) || "null");
    if (Array.isArray(raw) && raw.length > 0) {
      lojasSistema = ordenarLojasSistema(raw.map(normalizarRegistroLoja));
      return;
    }
  } catch (e) {}

  lojasSistema = ordenarLojasSistema(
    LOJAS_INICIAIS_PADRAO.map(normalizarRegistroLoja)
  );
  salvarLojasLocais();
}

function salvarLojasLocais() {
  lojasSistema = ordenarLojasSistema(lojasSistema.map(normalizarRegistroLoja));
  localStorage.setItem(CHAVE_LOJAS_ADMIN, JSON.stringify(lojasSistema));
}

function obterOpcoesLojasDisponiveis(extras = []) {
  const mapa = new Map();
  mapa.set("Admin", "Admin (Geral)");

  lojasSistema.forEach((l) => {
    const rotulo = formatarRotuloLoja(l);
    if (rotulo) mapa.set(rotulo, rotulo);
  });

  extras.forEach((rotuloAntigo) => {
    const limpo = String(rotuloAntigo || "").trim();
    if (limpo && !mapa.has(limpo)) {
      mapa.set(limpo, limpo);
    }
  });

  return Array.from(mapa.entries()).map(([valor, texto]) => ({ valor, texto }));
}

function popularFiltroLojas() {
  const select = document.getElementById("filtro-loja-usuario");
  if (!select) return;
  const valorAtual = select.value || "TODAS";

  const lojasDosUsuarios = usuariosSistema.flatMap((u) =>
    normalizarLojasArray(u.lojas)
  );
  const opcoes = obterOpcoesLojasDisponiveis(lojasDosUsuarios);

  select.innerHTML = `<option value="TODAS">Todas as Lojas</option>`;
  opcoes.forEach((op) => {
    const opt = document.createElement("option");
    opt.value = op.valor;
    opt.textContent = op.texto;
    select.appendChild(opt);
  });

  if (Array.from(select.options).some((o) => o.value === valorAtual)) {
    select.value = valorAtual;
  }
}

function renderizarCheckboxesLojasUsuario(lojasSelecionadas = []) {
  const container = document.getElementById("usr-lojas-container");
  if (!container) return;

  const selecionadasSet = new Set(normalizarLojasArray(lojasSelecionadas));
  const opcoes = obterOpcoesLojasDisponiveis(Array.from(selecionadasSet));

  container.innerHTML = opcoes
    .map((op) => {
      const checked = selecionadasSet.has(op.valor) ? "checked" : "";
      return `
        <label class="check-permissao-item">
          <input type="checkbox" name="usr-loja-check" value="${escaparHTMLAdmin(op.valor)}" ${checked} />
          <span>${escaparHTMLAdmin(op.texto)}</span>
        </label>
      `;
    })
    .join("");
}

function abrirModalLoja(idLoja = null) {
  const modal = document.getElementById("modal-loja");
  const titulo = document.getElementById("titulo-modal-loja");
  const campoId = document.getElementById("loja-id-edicao");
  const campoNumero = document.getElementById("loja-numero");
  const campoNome = document.getElementById("loja-nome");
  const campoEndereco = document.getElementById("loja-endereco");
  const campoCnpj = document.getElementById("loja-cnpj");

  if (idLoja) {
    const loja = lojasSistema.find((l) => l.id === idLoja);
    if (!loja) return;
    titulo.textContent = "Editar Loja";
    campoId.value = loja.id;
    campoNumero.value = loja.numero;
    campoNome.value = loja.nome;
    campoEndereco.value = loja.endereco || "";
    campoCnpj.value = loja.cnpj || "";
  } else {
    titulo.textContent = "Nova Loja";
    campoId.value = "";
    campoNumero.value = "";
    campoNome.value = "";
    campoEndereco.value = "";
    campoCnpj.value = "";
  }

  modal.classList.add("ativo");
  setTimeout(() => campoNumero.focus(), 40);
}

function fecharModalLoja() {
  const modal = document.getElementById("modal-loja");
  if (modal) modal.classList.remove("ativo");
}

async function salvarLoja(evento) {
  if (evento) evento.preventDefault();

  const idEdicao = document.getElementById("loja-id-edicao").value.trim();
  const numero = document.getElementById("loja-numero").value.trim();
  const nome = document.getElementById("loja-nome").value.trim();
  const endereco = document.getElementById("loja-endereco").value.trim();
  const cnpj = document.getElementById("loja-cnpj").value.trim();
  const btnSalvar = document.getElementById("btn-salvar-loja");

  if (!numero || !nome) {
    alert("Informe o número e o nome da loja.");
    return;
  }

  const duplicada = lojasSistema.some(
    (l) =>
      l.numero.toLowerCase() === numero.toLowerCase() &&
      (!idEdicao || l.id !== idEdicao)
  );
  if (duplicada) {
    alert(`Já existe uma loja cadastrada com o número ${numero}.`);
    return;
  }

  const lojaAnterior = idEdicao
    ? lojasSistema.find((l) => l.id === idEdicao)
    : null;
  const rotuloAnterior = lojaAnterior ? formatarRotuloLoja(lojaAnterior) : "";

  const novaLoja = normalizarRegistroLoja({
    id:
      idEdicao ||
      `loja-${numero.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString().slice(-4)}`,
    numero,
    nome,
    endereco,
    cnpj,
  });
  const novoRotulo = formatarRotuloLoja(novaLoja);

  if (btnSalvar) {
    btnSalvar.disabled = true;
    btnSalvar.textContent = "Salvando...";
  }

  if (idEdicao) {
    lojasSistema = lojasSistema.filter((l) => l.id !== idEdicao);
  }
  lojasSistema.push(novaLoja);
  salvarLojasLocais();

  if (rotuloAnterior && rotuloAnterior !== novoRotulo) {
    let usuariosAlterados = false;
    usuariosSistema = usuariosSistema.map((u) => {
      const lista = normalizarLojasArray(u.lojas);
      if (lista.includes(rotuloAnterior)) {
        usuariosAlterados = true;
        const atualizada = lista.map((item) =>
          item === rotuloAnterior ? novoRotulo : item
        );
        return { ...u, lojas: atualizada.join(", ") };
      }
      return u;
    });
    if (usuariosAlterados) salvarUsuariosLocais();
  }

  fecharModalLoja();
  renderizarTudoAdmin();

  try {
    atualizarStatusAdmin("carregando", "Banco: salvando loja...");
    const resp = await enviarRequisicaoAdmin({
      acao: "salvarLoja",
      loja: novaLoja,
    });
    if (resp && resp.sucesso === false) {
      throw new Error(resp.erro || "Erro ao salvar loja.");
    }
    if (resp && Array.isArray(resp.lojas)) {
      lojasSistema = ordenarLojasSistema(resp.lojas.map(normalizarRegistroLoja));
      salvarLojasLocais();
      renderizarTudoAdmin();
    }
    atualizarStatusAdmin("ok", "Banco: loja salva");
  } catch (err) {
    console.warn("Erro ao salvar loja no banco:", err);
    atualizarStatusAdmin("erro", "Banco: erro ao salvar loja (salva localmente)");
  } finally {
    if (btnSalvar) {
      btnSalvar.disabled = false;
      btnSalvar.textContent = "Salvar Loja";
    }
  }
}

async function excluirLoja(idLoja) {
  const loja = lojasSistema.find((l) => l.id === idLoja);
  if (!loja) return;

  const rotulo = formatarRotuloLoja(loja);
  const vinculados = usuariosSistema.filter((u) =>
    normalizarLojasArray(u.lojas).includes(rotulo)
  );

  let msg = `Deseja excluir a "${rotulo}"?`;
  if (vinculados.length > 0) {
    msg += `\n\nAtenção: ${vinculados.length} usuário(s) estão vinculados a esta loja.`;
  }

  if (!confirm(msg)) return;

  lojasSistema = lojasSistema.filter((l) => l.id !== idLoja);
  salvarLojasLocais();
  renderizarTudoAdmin();

  try {
    atualizarStatusAdmin("carregando", "Banco: excluindo loja...");
    const resp = await enviarRequisicaoAdmin({
      acao: "excluirLoja",
      id: idLoja,
    });
    if (resp && resp.sucesso === false) {
      throw new Error(resp.erro || "Erro ao excluir loja.");
    }
    if (resp && Array.isArray(resp.lojas)) {
      lojasSistema = ordenarLojasSistema(resp.lojas.map(normalizarRegistroLoja));
      salvarLojasLocais();
      renderizarTudoAdmin();
    }
    atualizarStatusAdmin("ok", "Banco: loja excluída");
  } catch (err) {
    console.warn("Erro ao excluir loja no banco:", err);
    atualizarStatusAdmin("erro", "Banco: erro ao excluir (removida localmente)");
  }
}

function renderizarTabelaLojas() {
  const tbody = document.getElementById("corpo-tabela-lojas");
  if (!tbody) return;

  if (lojasSistema.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: #64748b; padding: 16px;">
          Nenhuma loja cadastrada. Clique em "+ Nova Loja" para adicionar.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = lojasSistema
    .map(
      (l) => `
      <tr>
        <td><span class="pill-nivel">Loja ${escaparHTMLAdmin(l.numero)}</span></td>
        <td><strong>${escaparHTMLAdmin(l.nome)}</strong></td>
        <td>${escaparHTMLAdmin(l.endereco || "-")}</td>
        <td>${escaparHTMLAdmin(l.cnpj || "-")}</td>
        <td style="text-align: right; white-space: nowrap">
          <button
            type="button"
            class="btn-azul"
            style="padding: 5px 10px; font-size: 12px"
            onclick="abrirModalLoja('${escaparHTMLAdmin(l.id)}')"
          >
            Editar
          </button>
          <button
            type="button"
            class="btn-cancelar"
            style="padding: 5px 10px; font-size: 12px; margin-left: 4px; color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca"
            onclick="excluirLoja('${escaparHTMLAdmin(l.id)}')"
          >
            Excluir
          </button>
        </td>
      </tr>
    `
    )
    .join("");
}

function normalizarRegistroUsuario(u) {
  const usuarioId = String(u.usuarioId || u.id || u.login || "")
    .trim()
    .toLowerCase();
  const lojasArr = normalizarLojasArray(u.lojas || u.loja);
  return {
    id: usuarioId,
    usuarioId,
    login: usuarioId,
    nome: String(u.nome || "").trim(),
    cargo: String(u.cargo || u.perfil || "Assistente de Atendimento").trim(),
    lojas: lojasArr.join(", "),
    status: normalizarStatusUsuario(u.status),
    cadastrado: Boolean(u.cadastrado),
  };
}

function desduplicarUsuariosPorId(lista) {
  const mapa = new Map();
  (Array.isArray(lista) ? lista : []).forEach((item) => {
    const norm = normalizarRegistroUsuario(item);
    if (!norm.usuarioId) return;
    mapa.set(norm.usuarioId, norm);
  });
  return Array.from(mapa.values());
}

function contarAdminsAtivos(ignorarUsuarioId = "") {
  const ignorar = String(ignorarUsuarioId || "").trim().toLowerCase();
  return usuariosSistema.filter((u) => {
    if (ignorar && u.usuarioId === ignorar) return false;
    const ehAdmin =
      typeof ehPerfilAdmin === "function"
        ? ehPerfilAdmin(u.cargo)
        : normalizarCargo(u.cargo) === "admin";
    return ehAdmin && normalizarStatusUsuario(u.status) === "Ativo";
  }).length;
}

function carregarPerfisLocais() {
  const brutos =
    typeof obterPerfisSistema === "function" ? obterPerfisSistema() : [];
  const mapa = new Map();

  brutos.forEach((p) => {
    const ehAdmin =
      Boolean(p.protegido) ||
      (typeof ehPerfilAdmin === "function"
        ? ehPerfilAdmin(p.id) || ehPerfilAdmin(p.nome)
        : normalizarCargo(p.nome) === "admin");

    if (ehAdmin) {
      if (!mapa.has("admin")) {
        mapa.set("admin", p);
      }
    } else {
      mapa.set(p.id, p);
    }
  });

  perfisSistema = Array.from(mapa.values());
}

function popularSelectPerfis(valorSelecionado = "") {
  const selectPerfil = document.getElementById("usr-perfil");
  if (!selectPerfil) return;

  carregarPerfisLocais();

  selectPerfil.innerHTML = "";
  perfisSistema.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.nome;
    opt.textContent = `${p.nome} (Nível ${p.nivel})`;
    selectPerfil.appendChild(opt);
  });

  if (valorSelecionado) {
    garantirOpcaoSelect(selectPerfil, valorSelecionado);
    const match = Array.from(selectPerfil.options).find(
      (opt) => opt.value.toLowerCase() === String(valorSelecionado).toLowerCase()
    );
    if (match) {
      selectPerfil.value = match.value;
    }
  }
}

function garantirOpcaoSelect(selectEl, valor) {
  if (!selectEl || !valor) return;
  const existe = Array.from(selectEl.options).some(
    (opt) => opt.value.toLowerCase() === String(valor).toLowerCase()
  );
  if (!existe) {
    const opt = document.createElement("option");
    opt.value = valor;
    opt.textContent = valor;
    selectEl.appendChild(opt);
  }
}

function carregarUsuariosLocais() {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAVE_USUARIOS_ADMIN) || "[]");
    usuariosSistema = desduplicarUsuariosPorId(raw);
  } catch (e) {
    usuariosSistema = [];
  }
}

function salvarUsuariosLocais() {
  usuariosSistema = desduplicarUsuariosPorId(usuariosSistema);
  localStorage.setItem(CHAVE_USUARIOS_ADMIN, JSON.stringify(usuariosSistema));
}

async function enviarRequisicaoAdmin(payload) {
  if (typeof URL_API_PLANILHA === "undefined" || !URL_API_PLANILHA) {
    throw new Error("URL_API_PLANILHA não configurada.");
  }

  const resp = await fetch(URL_API_PLANILHA, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }

  return await resp.json();
}

async function sincronizarSolicitacoesReset() {
  if (typeof URL_API_PLANILHA === "undefined" || !URL_API_PLANILHA) {
    renderizarSolicitacoesReset();
    return;
  }

  try {
    const sep = URL_API_PLANILHA.includes("?") ? "&" : "?";
    const url = `${URL_API_PLANILHA}${sep}acao=listarSolicitacoesReset&t=${Date.now()}`;
    const resp = await fetch(url);
    if (!resp.ok) return;
    const dados = await resp.json();
    if (dados && dados.sucesso && Array.isArray(dados.solicitacoesReset)) {
      solicitacoesResetSenha = dados.solicitacoesReset;
    }
  } catch (e) {
    console.warn("Erro ao carregar solicitações de reset:", e);
  }

  renderizarSolicitacoesReset();
}

async function sincronizarUsuarios(exibirAlerta = false) {
  if (typeof URL_API_PLANILHA === "undefined" || !URL_API_PLANILHA) {
    atualizarStatusAdmin("erro", "Banco: URL não configurada (modo local)");
    renderizarTudoAdmin();
    return;
  }

  atualizarStatusAdmin("carregando", "Banco: sincronizando dados...");

  try {
    const sep = URL_API_PLANILHA.includes("?") ? "&" : "?";
    const url = `${URL_API_PLANILHA}${sep}acao=listarUsuarios&t=${Date.now()}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    const dados = await resp.json();
    if (!dados || dados.sucesso === false) {
      throw new Error((dados && dados.erro) || "Falha ao listar usuários.");
    }

    if (Array.isArray(dados.usuarios)) {
      usuariosSistema = desduplicarUsuariosPorId(dados.usuarios);
      salvarUsuariosLocais();
    }

    if (Array.isArray(dados.lojas) && dados.lojas.length > 0) {
      lojasSistema = ordenarLojasSistema(dados.lojas.map(normalizarRegistroLoja));
      salvarLojasLocais();
    }

    if (typeof aplicarDadosPerfisPlanilha === "function") {
      aplicarDadosPerfisPlanilha(dados);
    } else if (typeof sincronizarPerfisPlanilha === "function") {
      await sincronizarPerfisPlanilha();
    }

    renderizarTudoAdmin();
    await sincronizarSolicitacoesReset();
    atualizarStatusAdmin("ok", "Banco: sincronizado");
  } catch (err) {
    console.warn("Erro ao sincronizar usuários:", err);
    if (typeof sincronizarPerfisPlanilha === "function") {
      await sincronizarPerfisPlanilha();
    }
    atualizarStatusAdmin("erro", "Banco: offline (cache local)");
    renderizarTudoAdmin();
    if (exibirAlerta) {
      alert(
        "Não foi possível sincronizar os dados com a planilha agora. Verifique o Apps Script."
      );
    }
  }
}

async function resetarSenhaUsuario(usuarioId, nomeUsuario = "") {
  const idNorm = String(usuarioId || "").trim().toLowerCase();
  if (!idNorm) return;

  const confirmado = confirm(
    `Deseja liberar um novo cadastro de senha para "${nomeUsuario || idNorm}"?\n\nA senha atual será removida e o próprio usuário definirá uma nova senha pessoal no próximo acesso.`
  );
  if (!confirmado) return;

  const sessao =
    typeof obterSessaoAtual === "function" ? obterSessaoAtual() : null;
  const resolvidoPor = sessao?.nome || "Admin";

  try {
    atualizarStatusAdmin("carregando", "Banco: liberando novo cadastro de senha...");
    const resp = await enviarRequisicaoAdmin({
      acao: "resetarSenhaUsuario",
      usuarioId: idNorm,
      resolvidoPor,
    });

    if (!resp || resp.sucesso === false) {
      throw new Error((resp && resp.erro) || "Falha ao resetar senha.");
    }

    const idx = usuariosSistema.findIndex((u) => u.usuarioId === idNorm);
    if (idx !== -1) {
      usuariosSistema[idx].cadastrado = false;
      salvarUsuariosLocais();
    }

    await sincronizarUsuarios(false);
    atualizarStatusAdmin("ok", "Banco: senha limpa (aguardando 1º acesso)");
    alert(
      `Senha de ${nomeUsuario || idNorm} removida! No próximo acesso, o próprio colaborador criará sua nova senha.`
    );
  } catch (err) {
    atualizarStatusAdmin("erro", "Banco: erro ao resetar senha");
    alert(err.message || "Erro ao resetar senha na planilha.");
  }
}

function renderizarSolicitacoesReset() {
  const tbody = document.getElementById("corpo-tabela-reset-senha");
  if (!tbody) return;

  const pendentes = solicitacoesResetSenha.filter(
    (s) => String(s.status || "").toLowerCase() === "pendente"
  );

  if (pendentes.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: #64748b; padding: 14px;">
          Nenhuma solicitação de reset de senha pendente.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = pendentes
    .map(
      (s) => `
      <tr>
        <td><strong>${escaparHTMLAdmin(s.usuarioId)}</strong></td>
        <td>${escaparHTMLAdmin(s.nome || "-")}</td>
        <td>${escaparHTMLAdmin(s.loja || "-")}</td>
        <td>${escaparHTMLAdmin(s.solicitadoEm || "-")}</td>
        <td style="text-align: right; white-space: nowrap">
          <button
            type="button"
            class="btn-salvar-principal"
            style="padding: 5px 10px; font-size: 12px"
            onclick="resetarSenhaUsuario('${escaparHTMLAdmin(s.usuarioId)}', '${escaparHTMLAdmin(s.nome)}')"
          >
            Liberar Nova Senha
          </button>
        </td>
      </tr>
    `
    )
    .join("");
}

function renderizarCheckboxesPermissoesModal(perfil = null) {
  const container =
    document.getElementById("grade-checks-permissoes-perfil") ||
    document.querySelector(".grade-checks-permissoes");
  if (!container) return;

  const modulos =
    typeof obterModulosControlados === "function"
      ? obterModulosControlados()
      : [];

  container.innerHTML = modulos
    .map((m) => {
      const marcado = perfil && perfil[m.permissao] ? "checked" : "";
      return `
        <label class="check-permissao-item">
          <input type="checkbox" data-permissao="${escaparHTMLAdmin(m.permissao)}" ${marcado} />
          <span>${escaparHTMLAdmin(m.descricaoAdmin || m.titulo)}</span>
        </label>
      `;
    })
    .join("");
}

function abrirModalPerfil(idPerfil = null) {
  const modal = document.getElementById("modal-perfil");
  const titulo = document.getElementById("titulo-modal-perfil");
  const campoId = document.getElementById("perfil-id-edicao");
  const campoNome = document.getElementById("prf-nome");
  const campoNivel = document.getElementById("prf-nivel");
  const btnSalvar = document.getElementById("btn-salvar-perfil");

  if (idPerfil) {
    const perfil = perfisSistema.find((p) => p.id === idPerfil);
    if (!perfil) return;

    if (perfil.protegido || ehPerfilAdmin(perfil.id)) {
      alert(
        "O perfil Admin é protegido e não pode ser alterado para evitar conflitos nas informações."
      );
      return;
    }

    titulo.textContent = "Editar Perfil";
    campoId.value = perfil.id;
    campoNome.value = perfil.nome;
    campoNome.readOnly = false;
    campoNivel.value = String(limitarNivelPerfil(perfil.nivel, 1));
    campoNivel.disabled = false;
    renderizarCheckboxesPermissoesModal(perfil);
    btnSalvar.disabled = false;
  } else {
    titulo.textContent = "Novo Perfil";
    campoId.value = "";
    campoNome.value = "";
    campoNome.readOnly = false;
    campoNivel.value = "1";
    campoNivel.disabled = false;
    renderizarCheckboxesPermissoesModal(null);
    btnSalvar.disabled = false;
  }

  modal.classList.add("ativo");
  setTimeout(() => campoNome.focus(), 40);
}

function fecharModalPerfil() {
  const modal = document.getElementById("modal-perfil");
  if (modal) modal.classList.remove("ativo");
}

async function salvarPerfil(evento) {
  if (evento) evento.preventDefault();

  const idEdicao = document.getElementById("perfil-id-edicao").value.trim();
  const nome = document.getElementById("prf-nome").value.trim();
  const nivel = limitarNivelPerfil(
    document.getElementById("prf-nivel").value,
    1
  );
  const btnSalvar = document.getElementById("btn-salvar-perfil");

  if (!nome) {
    alert("Informe o nome do perfil.");
    return;
  }

  if (ehPerfilAdmin(idEdicao) || ehPerfilAdmin(nome)) {
    alert("Não é permitido criar ou editar perfis com o nome Admin.");
    return;
  }

  const novoId = slugificarPerfil(nome);
  if (!novoId) {
    alert("Nome de perfil inválido.");
    return;
  }

  const duplicado = perfisSistema.some(
    (p) => p.id === novoId && (!idEdicao || p.id !== idEdicao)
  );
  if (duplicado) {
    alert("Já existe um perfil cadastrado com esse nome.");
    return;
  }

  if (typeof removerDosPerfisExcluidos === "function") {
    removerDosPerfisExcluidos(novoId);
  }

  const perfilAnterior = idEdicao
    ? perfisSistema.find((p) => p.id === idEdicao)
    : null;

  const dadosBrutos = {
    id: novoId,
    nome,
    nivel,
    protegido: false,
  };

  document
    .querySelectorAll("#grade-checks-permissoes-perfil input[data-permissao]")
    .forEach((chk) => {
      const chave = chk.getAttribute("data-permissao");
      if (chave) dadosBrutos[chave] = chk.checked;
    });

  const registroPerfil = normalizarRegistroPerfil(dadosBrutos);

  if (btnSalvar) {
    btnSalvar.disabled = true;
    btnSalvar.textContent = "Salvando...";
  }

  let atualizados = perfisSistema.slice();
  if (idEdicao) {
    atualizados = atualizados.filter((p) => p.id !== idEdicao);
  }
  atualizados.push(registroPerfil);

  salvarPerfisSistema(atualizados);
  carregarPerfisLocais();

  if (perfilAnterior && perfilAnterior.nome !== registroPerfil.nome) {
    usuariosSistema = usuariosSistema.map((u) => {
      if (normalizarCargo(u.cargo) === normalizarCargo(perfilAnterior.nome)) {
        return { ...u, cargo: registroPerfil.nome };
      }
      return u;
    });
    salvarUsuariosLocais();
  }

  fecharModalPerfil();
  renderizarTudoAdmin();

  try {
    atualizarStatusAdmin("carregando", "Banco: salvando perfil...");
    if (typeof salvarPerfilPlanilha === "function") {
      await salvarPerfilPlanilha(registroPerfil);
    } else {
      await enviarRequisicaoAdmin({
        acao: "salvarPerfil",
        perfil: registroPerfil,
      });
    }
    carregarPerfisLocais();
    renderizarTudoAdmin();
    atualizarStatusAdmin("ok", "Banco: perfil salvo");
  } catch (err) {
    console.warn("Erro ao salvar perfil no banco:", err);
    atualizarStatusAdmin("erro", "Banco: erro ao salvar perfil (salvo localmente)");
  } finally {
    if (btnSalvar) {
      btnSalvar.disabled = false;
      btnSalvar.textContent = "Salvar Perfil";
    }
  }
}

async function excluirPerfil(idPerfil) {
  const perfil = perfisSistema.find((p) => p.id === idPerfil);
  if (!perfil) return;

  if (
    perfil.protegido ||
    ehPerfilAdmin(perfil.id) ||
    ehPerfilAdmin(perfil.nome)
  ) {
    alert("O perfil Admin é protegido e não pode ser excluído.");
    return;
  }

  const usuariosVinculados = usuariosSistema.filter(
    (u) => normalizarCargo(u.cargo) === normalizarCargo(perfil.nome)
  );

  let mensagemConfirmacao = `Deseja excluir o perfil "${perfil.nome}" (Nível ${perfil.nivel})?`;
  if (usuariosVinculados.length > 0) {
    mensagemConfirmacao += `\n\nAtenção: ${usuariosVinculados.length} usuário(s) possuem este perfil atualmente.`;
  }

  if (!confirm(mensagemConfirmacao)) {
    return;
  }

  try {
    atualizarStatusAdmin("carregando", "Banco: excluindo perfil...");
    if (typeof excluirPerfilPlanilha === "function") {
      const res = await excluirPerfilPlanilha(perfil.id);
      if (!res.ok) {
        alert(res.motivo || "Não foi possível excluir o perfil.");
        return;
      }
    } else {
      const res = excluirPerfilSistema(perfil.id);
      if (!res.ok) {
        alert(res.motivo || "Não foi possível excluir o perfil.");
        return;
      }
      await enviarRequisicaoAdmin({
        acao: "excluirPerfil",
        id: perfil.id,
      });
    }

    carregarPerfisLocais();
    renderizarTudoAdmin();
    atualizarStatusAdmin("ok", "Banco: perfil excluído");
  } catch (err) {
    console.warn("Erro ao excluir perfil no banco:", err);
    carregarPerfisLocais();
    renderizarTudoAdmin();
    atualizarStatusAdmin("erro", "Banco: erro ao excluir (removido localmente)");
  }
}

function renderizarTabelaPerfis() {
  const tbody = document.getElementById("corpo-tabela-perfis");
  if (!tbody) return;

  carregarPerfisLocais();

  const modulosControlados =
    typeof obterModulosControlados === "function"
      ? obterModulosControlados()
      : [];

  tbody.innerHTML = perfisSistema
    .map((p) => {
      const ehAdmin = Boolean(p.protegido) || ehPerfilAdmin(p.id);
      const etiquetas = modulosControlados
        .filter((m) => Boolean(p[m.permissao]))
        .map((m) => m.etiquetaAdmin || m.titulo);

      const badgesModulos =
        etiquetas.length > 0
          ? etiquetas
              .map(
                (label) =>
                  `<span class="pill-perm ${ehAdmin ? "admin" : ""}">${escaparHTMLAdmin(label)}</span>`
              )
              .join("")
          : `<span style="color: #64748b; font-size: 12px;">Apenas acessos livres</span>`;

      const acoesHtml = ehAdmin
        ? `<span class="pill-perm admin">Protegido (Não editável)</span>`
        : `<button
            type="button"
            class="btn-azul"
            style="padding: 5px 10px; font-size: 12px"
            onclick="abrirModalPerfil('${escaparHTMLAdmin(p.id)}')"
          >
            Editar Perfil
          </button>
          <button
            type="button"
            class="btn-cancelar"
            style="padding: 5px 10px; font-size: 12px; margin-left: 4px; color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca"
            onclick="excluirPerfil('${escaparHTMLAdmin(p.id)}')"
          >
            Excluir
          </button>`;

      return `
        <tr>
          <td><strong>${escaparHTMLAdmin(p.nome)}</strong></td>
          <td><span class="pill-nivel">Nível ${escaparHTMLAdmin(p.nivel)}</span></td>
          <td>${badgesModulos}</td>
          <td style="text-align: right; white-space: nowrap">${acoesHtml}</td>
        </tr>
      `;
    })
    .join("");
}

function abrirModalUsuario(idUsuario = null) {
  const modal = document.getElementById("modal-usuario");
  const titulo = document.getElementById("titulo-modal-usuario");
  const campoId = document.getElementById("usuario-id-edicao");
  const campoNome = document.getElementById("usr-nome");
  const campoLogin = document.getElementById("usr-login");
  const campoPerfil = document.getElementById("usr-perfil");
  const campoStatus = document.getElementById("usr-status");

  if (idUsuario) {
    const idNorm = String(idUsuario).trim().toLowerCase();
    const usr = usuariosSistema.find((u) => u.usuarioId === idNorm);
    if (!usr) return;

    const lojasAtuais = normalizarLojasArray(usr.lojas);
    const cargoAtual = usr.cargo || "Assistente de Atendimento";

    popularSelectPerfis(cargoAtual);
    renderizarCheckboxesLojasUsuario(lojasAtuais);

    titulo.textContent = "Editar Usuário";
    campoId.value = usr.usuarioId;
    campoNome.value = usr.nome;
    campoLogin.value = usr.usuarioId;
    campoLogin.readOnly = true;
    campoPerfil.value = cargoAtual;
    campoStatus.value = normalizarStatusUsuario(usr.status);
  } else {
    popularSelectPerfis("Assistente de Atendimento");
    renderizarCheckboxesLojasUsuario([]);
    titulo.textContent = "Novo Usuário";
    campoId.value = "";
    campoNome.value = "";
    campoLogin.value = "";
    campoLogin.readOnly = false;
    campoPerfil.value = "Assistente de Atendimento";
    campoStatus.value = "Ativo";
  }

  modal.classList.add("ativo");
  setTimeout(() => campoNome.focus(), 40);
}

function fecharModalUsuario() {
  const modal = document.getElementById("modal-usuario");
  if (modal) modal.classList.remove("ativo");
}

async function salvarUsuario(evento) {
  if (evento) evento.preventDefault();

  const idEdicao = document
    .getElementById("usuario-id-edicao")
    .value.trim()
    .toLowerCase();
  const nome = document.getElementById("usr-nome").value.trim();
  const usuarioId = document
    .getElementById("usr-login")
    .value.trim()
    .toLowerCase();
  const lojasSelecionadas = Array.from(
    document.querySelectorAll('input[name="usr-loja-check"]:checked')
  ).map((el) => el.value);
  const cargo = document.getElementById("usr-perfil").value;
  const status = normalizarStatusUsuario(
    document.getElementById("usr-status").value
  );
  const btnSalvar = document.getElementById("btn-salvar-usuario");

  if (!nome || !usuarioId || lojasSelecionadas.length === 0) {
    alert("Preencha nome completo, usuário/login e selecione pelo menos uma loja.");
    return;
  }

  const duplicado = usuariosSistema.some(
    (u) => u.usuarioId === usuarioId && (!idEdicao || u.usuarioId !== idEdicao)
  );
  if (duplicado) {
    alert(
      "Já existe um usuário cadastrado com esse ID/login. O usuário deve ser exclusivo."
    );
    return;
  }

  const anterior = usuariosSistema.find(
    (u) => u.usuarioId === (idEdicao || usuarioId)
  );
  const eraAdminAtivo =
    anterior &&
    (typeof ehPerfilAdmin === "function"
      ? ehPerfilAdmin(anterior.cargo)
      : normalizarCargo(anterior.cargo) === "admin") &&
    normalizarStatusUsuario(anterior.status) === "Ativo";

  const seraAdminAtivo =
    (typeof ehPerfilAdmin === "function"
      ? ehPerfilAdmin(cargo)
      : normalizarCargo(cargo) === "admin") && status === "Ativo";

  if (eraAdminAtivo && !seraAdminAtivo) {
    const outrosAdminsAtivos = contarAdminsAtivos(anterior.usuarioId);
    if (outrosAdminsAtivos === 0) {
      alert(
        "Não é possível inativar ou remover o perfil Admin deste usuário porque ele é o único Admin ativo no sistema."
      );
      return;
    }
  }

  const registroLocal = normalizarRegistroUsuario({
    usuarioId,
    nome,
    cargo,
    lojas: lojasSelecionadas.join(", "),
    status,
    cadastrado: Boolean(anterior && anterior.cadastrado),
  });

  const payloadApi = {
    acao: "salvarUsuarioAdmin",
    usuario: {
      usuarioId: registroLocal.usuarioId,
      nome: registroLocal.nome,
      cargo: registroLocal.cargo,
      lojas: registroLocal.lojas,
      status: registroLocal.status,
    },
  };

  if (btnSalvar) {
    btnSalvar.disabled = true;
    btnSalvar.textContent = "Salvando...";
  }

  if (idEdicao) {
    const idx = usuariosSistema.findIndex((u) => u.usuarioId === idEdicao);
    if (idx !== -1) {
      usuariosSistema[idx] = registroLocal;
    } else {
      usuariosSistema.push(registroLocal);
    }
  } else {
    usuariosSistema.push(registroLocal);
  }

  salvarUsuariosLocais();
  fecharModalUsuario();
  renderizarTudoAdmin();

  try {
    atualizarStatusAdmin("carregando", "Banco: salvando usuário...");
    const resp = await enviarRequisicaoAdmin(payloadApi);
    if (resp && resp.sucesso === false) {
      throw new Error(resp.erro || "Erro ao salvar usuário.");
    }
    if (resp && resp.usuario) {
      const idx = usuariosSistema.findIndex((u) => u.usuarioId === usuarioId);
      if (idx !== -1) {
        usuariosSistema[idx] = normalizarRegistroUsuario(resp.usuario);
        salvarUsuariosLocais();
        renderizarTudoAdmin();
      }
    }
    atualizarStatusAdmin("ok", "Banco: usuário salvo");
  } catch (err) {
    console.warn("Erro ao salvar usuário no banco:", err);
    atualizarStatusAdmin("erro", "Banco: erro ao salvar (salvo localmente)");
  } finally {
    if (btnSalvar) {
      btnSalvar.disabled = false;
      btnSalvar.textContent = "Salvar Usuário";
    }
  }
}

async function alternarStatusUsuario(idUsuario) {
  const idNorm = String(idUsuario || "").trim().toLowerCase();
  const idx = usuariosSistema.findIndex((u) => u.usuarioId === idNorm);
  if (idx === -1) return;

  const atual = usuariosSistema[idx];
  const statusAtual = normalizarStatusUsuario(atual.status);
  const novoStatus = statusAtual === "Ativo" ? "Inativo" : "Ativo";

  const ehAdmin =
    typeof ehPerfilAdmin === "function"
      ? ehPerfilAdmin(atual.cargo)
      : normalizarCargo(atual.cargo) === "admin";

  if (statusAtual === "Ativo" && novoStatus === "Inativo" && ehAdmin) {
    const outrosAdminsAtivos = contarAdminsAtivos(atual.usuarioId);
    if (outrosAdminsAtivos === 0) {
      alert(
        "Não é possível inativar este usuário porque ele é o único usuário Admin ativo no sistema. Isso garante que a administração continue acessível."
      );
      return;
    }
  }

  const atualizado = {
    ...atual,
    status: novoStatus,
  };

  usuariosSistema[idx] = atualizado;
  salvarUsuariosLocais();
  renderizarTudoAdmin();

  try {
    atualizarStatusAdmin("carregando", "Banco: atualizando situação...");
    const resp = await enviarRequisicaoAdmin({
      acao: "salvarUsuarioAdmin",
      usuario: {
        usuarioId: atualizado.usuarioId,
        nome: atualizado.nome,
        cargo: atualizado.cargo,
        lojas: atualizado.lojas,
        status: atualizado.status,
      },
    });
    if (resp && resp.sucesso === false) {
      throw new Error(resp.erro || "Erro ao atualizar situação.");
    }
    atualizarStatusAdmin("ok", `Banco: usuário ${novoStatus.toLowerCase()}`);
  } catch (err) {
    console.warn("Erro ao atualizar status do usuário:", err);
    atualizarStatusAdmin("erro", "Banco: erro ao atualizar (mantido local)");
  }
}

function atualizarKPIsAdmin() {
  const total = usuariosSistema.length;
  const ativos = usuariosSistema.filter(
    (u) => normalizarStatusUsuario(u.status) === "Ativo"
  ).length;
  const inativos = total - ativos;
  const totalLojas = lojasSistema.length;
  const totalPerfis = perfisSistema.length;

  document.getElementById("kpi-total-usuarios").textContent = String(total);
  document.getElementById("kpi-usuarios-ativos").textContent = String(ativos);
  document.getElementById("kpi-usuarios-inativos").textContent =
    String(inativos);
  const elLojas = document.getElementById("kpi-total-lojas");
  if (elLojas) elLojas.textContent = String(totalLojas);
  document.getElementById("kpi-total-perfis").textContent = String(totalPerfis);
}

function renderizarTabelaUsuarios() {
  const tbody = document.getElementById("corpo-tabela-usuarios");
  if (!tbody) return;

  const statusFiltroRaw = document.getElementById("filtro-status-usuario").value;
  const statusFiltro =
    statusFiltroRaw === "TODOS"
      ? "TODOS"
      : normalizarStatusUsuario(statusFiltroRaw);
  const lojaFiltro = document.getElementById("filtro-loja-usuario").value;
  const busca = String(
    document.getElementById("filtro-busca-usuario").value || ""
  )
    .toLowerCase()
    .trim();

  const filtrados = usuariosSistema
    .filter((u) => {
      const st = normalizarStatusUsuario(u.status);
      if (statusFiltro !== "TODOS" && st !== statusFiltro) return false;
      if (
        lojaFiltro !== "TODAS" &&
        !normalizarLojasArray(u.lojas).includes(lojaFiltro)
      ) {
        return false;
      }
      if (busca) {
        const matchNome = String(u.nome || "").toLowerCase().includes(busca);
        const matchId = String(u.usuarioId || "").toLowerCase().includes(busca);
        const matchCargo = String(u.cargo || "").toLowerCase().includes(busca);
        const matchLojas = String(u.lojas || "").toLowerCase().includes(busca);
        if (!matchNome && !matchId && !matchCargo && !matchLojas) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

  if (filtrados.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: #64748b; padding: 18px;">
          Nenhum usuário encontrado para o filtro selecionado.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtrados
    .map((u) => {
      const st = normalizarStatusUsuario(u.status);
      const classeStatus =
        st === "Ativo" ? "badge-concluida" : "badge-cancelada";
      const textoBotao = st === "Ativo" ? "Inativar" : "Ativar";
      const badgeSenha = u.cadastrado
        ? `<span class="pill-perm">Definida pelo usuário</span>`
        : `<span class="pill-perm admin">1º acesso</span>`;

      const lojasArr = normalizarLojasArray(u.lojas);
      const lojasHtml =
        lojasArr.length > 0
          ? lojasArr
              .map(
                (l) =>
                  `<span class="pill-perm">${escaparHTMLAdmin(l)}</span>`
              )
              .join("")
          : "-";

      const ehAdmin =
        typeof ehPerfilAdmin === "function"
          ? ehPerfilAdmin(u.cargo)
          : normalizarCargo(u.cargo) === "admin";
      const bloqueadoInativar =
        st === "Ativo" && ehAdmin && contarAdminsAtivos(u.usuarioId) === 0;

      const botaoStatusHtml = bloqueadoInativar
        ? `<button
            type="button"
            class="btn-cancelar"
            style="padding: 5px 10px; font-size: 12px; margin-left: 4px; opacity: 0.55; cursor: not-allowed"
            disabled
            title="Último Admin ativo do sistema; não pode ser inativado"
          >
            Inativar
          </button>`
        : `<button
            type="button"
            class="btn-cancelar"
            style="padding: 5px 10px; font-size: 12px; margin-left: 4px"
            onclick="alternarStatusUsuario('${escaparHTMLAdmin(u.usuarioId)}')"
          >
            ${textoBotao}
          </button>`;

      return `
        <tr>
          <td><strong>${escaparHTMLAdmin(u.usuarioId)}</strong></td>
          <td>${escaparHTMLAdmin(u.nome)}</td>
          <td>${lojasHtml}</td>
          <td>${escaparHTMLAdmin(u.cargo || "Assistente de Atendimento")}</td>
          <td>${badgeSenha}</td>
          <td><span class="badge ${classeStatus}">${st}</span></td>
          <td style="text-align: right; white-space: nowrap">
            <button
              type="button"
              class="btn-azul"
              style="padding: 5px 10px; font-size: 12px"
              onclick="abrirModalUsuario('${escaparHTMLAdmin(u.usuarioId)}')"
            >
              Editar
            </button>
            <button
              type="button"
              class="btn-cancelar"
              style="padding: 5px 10px; font-size: 12px; margin-left: 4px"
              onclick="resetarSenhaUsuario('${escaparHTMLAdmin(u.usuarioId)}', '${escaparHTMLAdmin(u.nome)}')"
            >
              Liberar Nova Senha
            </button>
            ${botaoStatusHtml}
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderizarTudoAdmin() {
  carregarPerfisLocais();
  popularSelectPerfis();
  popularFiltroLojas();
  atualizarKPIsAdmin();
  renderizarTabelaUsuarios();
  renderizarTabelaLojas();
  renderizarTabelaPerfis();
  renderizarSolicitacoesReset();
}

function iniciarAdmin() {
  if (typeof VERSAO_PORTAL !== "undefined") {
    const badge = document.getElementById("badge-versao-portal");
    const rodape = document.getElementById("versao-sistema");
    if (badge) badge.textContent = VERSAO_PORTAL;
    if (rodape) rodape.textContent = `Versão ${VERSAO_PORTAL}`;
  }

  carregarLojasLocais();
  carregarPerfisLocais();
  carregarUsuariosLocais();
  renderizarTudoAdmin();
  sincronizarUsuarios(false);
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    fecharModalUsuario();
    fecharModalLoja();
    fecharModalPerfil();
  }
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciarAdmin);
} else {
  iniciarAdmin();
}