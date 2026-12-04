(() => {
  const $ = id => document.getElementById(id);
  const form = $("form-login"), modo = $("modo-acesso"), usuario = $("input-usuario"), senha = $("input-senha"), codigo = $("input-codigo"), confirmar = $("input-confirmar-senha"), btn = $("btn-submit-login");
  let ocupado = false;
  function aviso(erro, texto) {
    for (const [id,on] of [["mensagem-erro",erro],["mensagem-sucesso",!erro]]) { const e=$(id);e.textContent=on?texto:"";e.style.display=on&&texto?"block":"none"; }
  }
  function ajustar() {
    const definir = modo.value !== "login";
    $("grupo-codigo").hidden = $("grupo-confirmacao").hidden = !definir;
    codigo.disabled = confirmar.disabled = !definir || ocupado;
    codigo.required = confirmar.required = definir;
    senha.autocomplete = definir ? "new-password" : "current-password";
    $("label-senha-dev").textContent = definir ? "Nova senha (mín. 6 caracteres) *" : "Senha *";
    btn.textContent = ocupado ? "Aguarde..." : definir ? "Definir senha" : "Entrar";
    btn.disabled = ocupado;
    $("pedir-reset-dev").disabled=ocupado;
    modo.disabled = usuario.disabled = senha.disabled = ocupado;
  }
  $("pedir-reset-dev").addEventListener("click",async()=>{
    if(ocupado)return;
    const id=usuario.value.trim().toLowerCase();
    if(!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(id)){aviso(true,"Informe seu usuário.");usuario.focus();return;}
    senha.value=confirmar.value=codigo.value="";ocupado=true;ajustar();aviso(false,"");
    try{const r=await devAuthPost({acao:"solicitarRedefinicaoDev",usuarioId:id});
      aviso(!r.sucesso,r.sucesso?"Se a conta estiver elegível, o pedido poderá ser registrado. Confirme sua identidade com o administrador por um canal conhecido.":"Fila indisponível. Procure o administrador por um canal conhecido.");
    }catch(_){aviso(true,"Não foi possível confirmar o pedido. Procure o administrador; não repita automaticamente.");}
    finally{ocupado=false;ajustar();}
  });
  modo.addEventListener("change",()=>{senha.value=confirmar.value=codigo.value="";aviso(false,"");ajustar();});
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(ocupado)return;
    const id=usuario.value.trim().toLowerCase(), s=senha.value, m=modo.value;
    if(!/^[a-z0-9][a-z0-9._@-]{0,119}$/.test(id)||!devAuthSenhaValida(s)){aviso(true,"Use um login e uma senha válida de pelo menos 6 caracteres (até 256 bytes).");return;}
    if(m!=="login"&&(!devAuthTokenValido(codigo.value.trim())||s!==confirmar.value)){aviso(true,"Confira o código temporário e a confirmação da senha.");return;}
    const payload=m==="login"?{acao:"login",usuarioId:id,senha:s}:{acao:"definirSenha",usuarioId:id,senha:s,codigo:codigo.value.trim(),finalidade:m};
    ocupado=true;ajustar();aviso(false,"");
    senha.value=confirmar.value=codigo.value="";
    try{
      const d=await devAuthPost(payload);
      if(!d.sucesso){aviso(true,"Acesso negado. Confira os dados ou tente mais tarde.");return;}
      if(m==="login"){
        if(d.autenticado!==true)throw Error("Resposta de autenticação inválida.");
        try{devAuthGuardar(d);}catch(_){try{if(devAuthTokenValido(d.token))await devAuthPost({acao:"logout",token:d.token});}catch(_){}throw Error("Não foi possível guardar a sessão nesta aba.");}
        window.location.replace("home.html");
      }else{modo.value="login";aviso(false,"Senha definida. Entre com sua nova senha.");}
    }catch(erro){aviso(true,erro.message);}finally{ocupado=false;ajustar();}
  });
  $("versao-login").textContent=`Versão ${VERSAO_PORTAL}`;
  // Nunca reutilizar credenciais ou sessões legadas. Se uma sessão desta aba existe, conferir na home.
  if(new URLSearchParams(location.search).get("saida")==="local")aviso(true,"Sessão descartada neste navegador; não foi possível confirmar o encerramento no servidor.");
  else if(new URLSearchParams(location.search).get("sessao")==="encerrada")aviso(true,"Sessão indisponível ou expirada. Entre novamente.");
  else if(devAuthLer()) {window.location.replace("home.html");return;}
  ajustar();
})();
