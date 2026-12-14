(function () {
  const cfg = window.GESTAO_CONFIG || {};
  let sb = null;

  function mostrar(id, texto) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = !texto;
    el.textContent = texto || "";
  }

  function faltaChave() {
    const card = document.getElementById("formLogin");
    if (!card) return;
    card.innerHTML = `
      <h1>Gestão de projetos</h1>
      <p id="loginErro">Falta a chave anon do Supabase. Abra config.js e cole a chave pública (Project Settings → API → anon public) do projeto ozbmqyehblqznnbmzgib. A chave service_role não entra aqui. Depois rode supabase/schema.sql no SQL Editor.</p>
    `;
  }

  function limparUsuario(valor) {
    return String(valor || "").trim().replace(/^@+/, "").slice(0, 80);
  }

  async function mostrarConvite(token) {
    const info = await window.GestaoDB.verConvite(token);
    if (!info || !info.email) return;
    const intro = document.querySelector("#formLogin p");
    const email = document.getElementById("loginEmail");
    if (intro) {
      intro.textContent = `Convite para o projeto ${info.projeto}. Entre ou crie a conta com ${info.email}.`;
    }
    if (email && !email.value) email.value = info.email;
  }

  async function esperarLogin() {
    const form = document.getElementById("formLogin");
    const criar = document.getElementById("btnCriarConta");
    return new Promise((resolve) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        mostrar("loginErro", "");
        const email = document.getElementById("loginEmail").value.trim();
        const senha = document.getElementById("loginSenha").value;
        const res = await sb.auth.signInWithPassword({ email, password: senha });
        if (res.error) {
          mostrar("loginErro", res.error.message === "Invalid login credentials"
            ? "E-mail ou senha não conferem."
            : res.error.message);
          return;
        }
        resolve(true);
      });
      criar.addEventListener("click", async () => {
        mostrar("loginErro", "");
        const email = document.getElementById("loginEmail").value.trim();
        const senha = document.getElementById("loginSenha").value;
        const nome = document.getElementById("loginNome").value.trim();
        const informado = limparUsuario(document.getElementById("loginUsuario").value);
        const cofelmaInformado = limparUsuario(document.getElementById("loginCofelma").value);
        if (!email || senha.length < 6) {
          mostrar("loginErro", "Informe o e-mail e uma senha com pelo menos 6 caracteres.");
          return;
        }
        if (!informado) {
          mostrar("loginErro", "Informe o usuário desta conta.");
          return;
        }
        const preparado = await sb.rpc("resolver_login_cadastro", { p_login: informado });
        if (preparado.error || !preparado.data) {
          mostrar("loginErro", "Informe um usuário com letras ou números, como ggoncalves.");
          return;
        }
        const usuario = String(preparado.data);
        const livre = await sb.rpc("usuario_disponivel", { p_login: informado });
        if (livre.error) {
          mostrar("loginErro", livre.error.message);
          return;
        }
        if (!livre.data) {
          mostrar("loginErro", "Este usuário já está em outra conta.");
          return;
        }
        let usuarioCofelma = "";
        if (cofelmaInformado) {
          const preparadoCofelma = await sb.rpc("resolver_login_cadastro", { p_login: cofelmaInformado });
          if (preparadoCofelma.error || !preparadoCofelma.data) {
            mostrar("loginErro", "O usuário da Cofelma precisa ter letras ou números, como rlara.");
            return;
          }
          usuarioCofelma = String(preparadoCofelma.data);
          if (usuarioCofelma === usuario) usuarioCofelma = "";
        }
        if (usuarioCofelma) {
          const livreCofelma = await sb.rpc("usuario_disponivel", { p_login: usuarioCofelma });
          if (livreCofelma.error) {
            mostrar("loginErro", livreCofelma.error.message);
            return;
          }
          if (!livreCofelma.data) {
            mostrar("loginErro", "Esse usuário da Cofelma já está em outra conta.");
            return;
          }
        }
        const dados = { nome: nome || usuario, usuario };
        if (usuarioCofelma) dados.usuario_cofelma = usuarioCofelma;
        const res = await sb.auth.signUp({
          email,
          password: senha,
          options: { data: dados },
        });
        if (res.error) {
          const msg = String(res.error.message || "");
          mostrar("loginErro", /já está em outra conta/i.test(msg)
            ? "Este usuário já está em outra conta."
            : msg);
          return;
        }
        if (!res.data.session) {
          mostrar("loginErro", "Conta criada. Confirme o e-mail para entrar. No Supabase, em Authentication → Email, dá para desligar a confirmação se a equipe entra na hora.");
          return;
        }
        resolve(true);
      });
    });
  }

  function tempo(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  async function desenharAvisos() {
    const painel = document.getElementById("painelAvisos");
    const conta = document.getElementById("sinoConta");
    if (!painel || !sb) return;
    const res = await sb.from("avisos")
      .select("id, projeto_id, mensagem, detalhe, lido, criado_em")
      .order("criado_em", { ascending: false })
      .limit(30);
    const lista = res.data || [];
    const novos = lista.filter((a) => !a.lido).length;
    if (conta) {
      conta.hidden = novos === 0;
      conta.textContent = novos > 9 ? "9+" : String(novos);
    }
    if (!lista.length) {
      painel.innerHTML = `<p class="aviso-vazio">Nenhum aviso.</p>`;
      return;
    }
    painel.innerHTML = lista.map((a) => `
      <button type="button" class="aviso${a.lido ? "" : " novo"}" data-aviso="${a.id}" data-projeto="${a.projeto_id || ""}">
        <strong>${escapar(a.mensagem)}</strong>
        ${a.detalhe ? `<span>${escapar(a.detalhe)}</span>` : ""}
        <time>${escapar(tempo(a.criado_em))}</time>
      </button>
    `).join("");
  }

  function escapar(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function iniciarSino() {
    const botao = document.getElementById("btnSino");
    const painel = document.getElementById("painelAvisos");
    botao.addEventListener("click", () => {
      painel.hidden = !painel.hidden;
      if (!painel.hidden) desenharAvisos();
    });
    painel.addEventListener("click", async (e) => {
      const aviso = e.target.closest("[data-aviso]");
      if (!aviso) return;
      const id = Number(aviso.dataset.aviso);
      await sb.from("avisos").update({ lido: true }).eq("id", id);
      painel.hidden = true;
      desenharAvisos();
      const projetoId = Number(aviso.dataset.projeto);
      if (projetoId && window.GestaoAbrirProjeto) window.GestaoAbrirProjeto(projetoId);
    });
    document.addEventListener("gestao-avisos", () => desenharAvisos());
    document.addEventListener("click", (e) => {
      if (e.target.closest("#btnSino") || e.target.closest("#painelAvisos")) return;
      painel.hidden = true;
    });
    sb.channel("avisos-gestao")
      .on("postgres_changes", { event: "*", schema: "public", table: "avisos" }, () => desenharAvisos())
      .subscribe();
    desenharAvisos();
  }

  function fmtQuando(iso) {
    if (!iso) return "Nunca entrou";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "Nunca entrou";
    return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  }

  function rotuloStatus(status) {
    const mapa = {
      "A FAZER": "A fazer",
      "EM ANDAMENTO": "Em andamento",
      CONCLUIDO: "Concluído",
      PAUSADO: "Pausado",
      CANCELADO: "Cancelado",
    };
    return mapa[status] || status || "";
  }

  function htmlProjetos(lista) {
    const itens = Array.isArray(lista) ? lista : [];
    if (!itens.length) return `<p class="acao-vazia">Nenhum projeto neste site.</p>`;
    return `<ul class="assin-projetos">${itens.map((pr) => `
      <li>
        <strong>${escapeHtml(pr.nome)}</strong>
        <span class="assin-status">${escapeHtml(rotuloStatus(pr.status))}</span>
        <span>${escapeHtml(pr.papel)}</span>
      </li>`).join("")}</ul>`;
  }

  function htmlBasesPessoa(p, diretorios) {
    if (!p.usuario) return `<p class="acao-vazia">Esta conta ainda não tem usuário para receber uma base.</p>`;
    if (!diretorios.length) return `<p class="acao-vazia">Nenhuma base cadastrada.</p>`;
    const marcadas = new Set((Array.isArray(p.bases) ? p.bases : []).map((id) => Number(id)));
    return `<div class="assin-bases-pessoa">${diretorios.map((d) => `
      <label>
        <input type="checkbox" data-base="${Number(d.id)}" data-usuario="${escapeHtml(p.usuario)}" ${marcadas.has(Number(d.id)) ? "checked" : ""} />
        ${escapeHtml(d.nome)}
      </label>`).join("")}</div>`;
  }

  function htmlListaBases(diretorios) {
    const box = document.getElementById("listaBases");
    if (!box) return;
    if (!diretorios.length) {
      box.innerHTML = `<li class="acao-vazia">Nenhuma base ainda.</li>`;
      return;
    }
    box.innerHTML = diretorios.map((d) => `<li><strong>${escapeHtml(d.nome)}</strong> <span>${Number(d.pessoas) || 0} pessoas</span></li>`).join("");
  }

  function htmlAssinaturas(dados) {
    dados = dados || {};
    const diretorios = Array.isArray(dados.diretorios) ? dados.diretorios : [];
    htmlListaBases(diretorios);
    const cards = document.getElementById("assinCards");
    const tabela = document.getElementById("assinTabela");
    const numeros = [
      ["Contas", dados.contas || 0],
      ["Projetos", dados.projetos || 0],
      ["Acessos em 7 dias", dados.acessos7 || 0],
      ["Convites pendentes", dados.convitesPendentes || 0],
    ];
    cards.innerHTML = numeros.map(([rotulo, valor]) => `<article class="assin-card"><span>${rotulo}</span><strong>${valor}</strong></article>`).join("");
    const pessoas = Array.isArray(dados.pessoas) ? dados.pessoas : [];
    if (!pessoas.length) {
      tabela.innerHTML = `<p class="acao-vazia">Nenhuma conta cadastrada.</p>`;
      return;
    }
    tabela.innerHTML = `
      <table class="assin-tabela">
        <thead>
          <tr>
            <th>Nome</th>
            <th>E-mail</th>
            <th>Cadastro</th>
            <th>Último acesso</th>
            <th>Criou</th>
            <th>Participa</th>
          </tr>
        </thead>
        <tbody>
          ${pessoas.map((p) => `
            <tr class="assin-pessoa" aria-expanded="false">
              <td>${escapeHtml(p.nome)}${p.usuario_cofelma ? `<div>Cofelma: ${escapeHtml(p.usuario_cofelma)}</div>` : ""}</td>
              <td>${escapeHtml(p.email)}</td>
              <td>${fmtQuando(p.cadastro)}</td>
              <td>${p.ultimo_acesso ? fmtQuando(p.ultimo_acesso) : "Nunca entrou"}</td>
              <td>${Number(p.criou) || 0}</td>
              <td>${Number(p.participa) || 0}</td>
            </tr>
            <tr class="assin-detalhe" hidden>
              <td colspan="6">
                <p class="assin-rotulo">Bases nesta conta</p>
                ${htmlBasesPessoa(p, diretorios)}
                ${htmlProjetos(p.projetos)}
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>`;
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function iniciarAssinaturas() {
    const botao = document.getElementById("btnAssinaturas");
    const painel = document.getElementById("painelAssinaturas");
    if (!botao || !painel) return;
    let gestor = false;
    try { gestor = await window.GestaoDB.souGestor(); } catch (_) { gestor = false; }
    if (!gestor) return;
    botao.hidden = false;
    document.getElementById("assinTabela").addEventListener("click", (ev) => {
      if (ev.target.closest("input, label")) return;
      const linha = ev.target.closest("tr.assin-pessoa");
      if (!linha || !painel.contains(linha)) return;
      const det = linha.nextElementSibling;
      if (!det || !det.classList.contains("assin-detalhe")) return;
      const aberto = det.hidden;
      det.hidden = !aberto;
      linha.setAttribute("aria-expanded", aberto ? "true" : "false");
    });
    document.getElementById("assinTabela").addEventListener("change", async (ev) => {
      const box = ev.target.closest("input[data-base]");
      if (!box) return;
      const usuario = box.dataset.usuario;
      const ids = [...document.querySelectorAll("#assinTabela input[data-base]")]
        .filter((el) => el.dataset.usuario === usuario && el.checked)
        .map((el) => Number(el.dataset.base));
      box.disabled = true;
      try {
        await window.GestaoDB.definirBases(usuario, ids);
      } catch (err) {
        box.checked = !box.checked;
        alert(err.message);
      } finally {
        box.disabled = false;
      }
    });
    const abrir = async () => {
      painel.hidden = false;
      document.getElementById("assinTabela").innerHTML = `<p class="acao-vazia">Carregando...</p>`;
      try {
        htmlAssinaturas(await window.GestaoDB.painelAssinaturas());
      } catch (err) {
        document.getElementById("assinTabela").innerHTML = `<p class="acao-vazia">${escapeHtml(err.message)}</p>`;
      }
    };
    async function criarBase() {
      const campo = document.getElementById("campoNovaBase");
      const nome = campo ? campo.value.trim() : "";
      if (!nome) return;
      try {
        await window.GestaoDB.criarDiretorio(nome);
        campo.value = "";
        await abrir();
      } catch (err) {
        alert(err.message);
      }
    }
    const btnBase = document.getElementById("btnNovaBase");
    const campoBase = document.getElementById("campoNovaBase");
    if (btnBase) btnBase.addEventListener("click", criarBase);
    if (campoBase) campoBase.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      criarBase();
    });
    botao.addEventListener("click", abrir);
    document.getElementById("btnFecharAssinaturas").addEventListener("click", () => { painel.hidden = true; });
  }

  function rotuloCofelma(login) {
    return login ? `Cofelma: ${login}` : "Cofelma";
  }

  function iniciarCofelma(perfil) {
    const botao = document.getElementById("btnCofelma");
    const painel = document.getElementById("painelCofelma");
    const campo = document.getElementById("campoCofelma");
    if (!botao || !painel || !campo) return;
    let atual = String((perfil && perfil.usuarioCofelma) || "");
    botao.textContent = rotuloCofelma(atual);
    botao.addEventListener("click", () => {
      painel.hidden = !painel.hidden;
      if (!painel.hidden) {
        campo.value = atual;
        campo.focus();
      }
    });
    painel.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pedido = campo.value.trim();
      botao.disabled = true;
      try {
        atual = await window.GestaoDB.definirUsuarioCofelma(pedido);
        botao.textContent = rotuloCofelma(atual);
        painel.hidden = true;
      } catch (err) {
        alert(err.message || "Não foi possível salvar o usuário da Cofelma.");
      } finally {
        botao.disabled = false;
      }
    });
    document.addEventListener("click", (e) => {
      if (e.target.closest("#btnCofelma") || e.target.closest("#painelCofelma")) return;
      painel.hidden = true;
    });
  }

  async function preparar() {
    if (!cfg.url || !cfg.anonKey) {
      faltaChave();
      return false;
    }
    if (!window.supabase || !window.supabase.createClient) {
      mostrar("loginErro", "Não carregou a biblioteca do Supabase. Abra o site por um servidor local, não pelo arquivo direto.");
      return false;
    }
    sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true },
    });
    window.GestaoDB.usar(sb);
    const params = new URLSearchParams(location.search);
    const conviteToken = params.get("convite");
    const usuarioUrl = limparUsuario(params.get("usuario"));
    const campoUsuario = document.getElementById("loginUsuario");
    if (campoUsuario && usuarioUrl) campoUsuario.value = usuarioUrl;
    let sessao = await sb.auth.getSession();
    if (!sessao.data.session) {
      if (conviteToken) await mostrarConvite(conviteToken);
      else if (usuarioUrl) {
        const intro = document.querySelector("#formLogin p");
        if (intro) {
          intro.textContent = `Crie a conta com o usuário ${usuarioUrl} para ver os projetos. Se a conta já existe, entre com o e-mail.`;
        }
      }
      const entrou = await esperarLogin();
      if (!entrou) return false;
    }
    if (conviteToken) {
      try {
        const aceite = await window.GestaoDB.aceitarConvite(conviteToken);
        if (aceite && aceite.projetoId) sessionStorage.setItem("gestaoConviteProjeto", String(aceite.projetoId));
      } catch (err) {
        alert(err.message || "Não foi possível aceitar o convite.");
      }
      history.replaceState({}, "", location.pathname);
    } else {
      await window.GestaoDB.aceitarPendentes();
    }
    let perfil = null;
    for (let i = 0; i < 5; i += 1) {
      perfil = await window.GestaoDB.carregarEu();
      if (perfil) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    if (!perfil) {
      mostrar("loginErro", "A conta entrou, mas o perfil não existe. Rode supabase/schema.sql no SQL Editor do Supabase e entre de novo.");
      return false;
    }
    document.getElementById("telaLogin").hidden = true;
    document.getElementById("app").hidden = false;
    document.getElementById("topoNome").textContent = perfil.nome;
    iniciarCofelma(perfil);
    await iniciarAssinaturas();
    document.getElementById("btnSair").addEventListener("click", async () => {
      await sb.auth.signOut();
      location.reload();
    });
    iniciarSino();
    return true;
  }

  window.GestaoSessao = { pronta: preparar() };
})();
