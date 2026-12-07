(function () {
  const ficha = document.getElementById("fichaCliente");
  let clientes = [];
  let tipos = [];
  let editando = null;
  let passos = [];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function hoje() {
    const n = new Date();
    const m = String(n.getMonth() + 1).padStart(2, "0");
    const d = String(n.getDate()).padStart(2, "0");
    return `${n.getFullYear()}-${m}-${d}`;
  }

  function fmt(iso) {
    const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}` : "";
  }

  function tiposTodos() {
    const base = (window.GestaoDB && window.GestaoDB.tiposPasso) || [];
    const nomes = new Set(base.map((t) => t.nome.toLowerCase()));
    return base.concat(tipos.filter((t) => !nomes.has(String(t.nome || "").toLowerCase())));
  }

  function textoBusca() {
    const campo = document.getElementById("busca");
    return String((campo && campo.value) || "").trim().toLowerCase();
  }

  function projetosDoCliente(clienteId) {
    const lista = window.GestaoListarProjetos ? window.GestaoListarProjetos() : [];
    return lista.filter((p) => Number(p.clienteId) === Number(clienteId));
  }

  function aparece(cliente) {
    const q = textoBusca();
    if (!q) return true;
    const texto = [cliente.nome, cliente.contato, cliente.nota]
      .concat((cliente.passos || []).map((p) => `${p.tipo} ${p.texto}`))
      .join(" ")
      .toLowerCase();
    return texto.indexOf(q) >= 0;
  }

  function render() {
    const atencao = document.getElementById("listaAtencao");
    const lista = document.getElementById("listaClientes");
    const conta = document.getElementById("tabClientesConta");
    if (!atencao || !lista) return;
    const dia = hoje();
    const visiveis = clientes.filter(aparece);
    const itens = [];
    visiveis.forEach((cliente) => {
      (cliente.passos || []).forEach((passo) => {
        if (passo.feito || !passo.data || passo.data > dia) return;
        itens.push({ cliente, passo });
      });
    });
    itens.sort((a, b) => {
      if (a.passo.data < b.passo.data) return -1;
      if (a.passo.data > b.passo.data) return 1;
      return a.cliente.nome.localeCompare(b.cliente.nome, "pt");
    });
    if (conta) {
      conta.hidden = !itens.length;
      conta.textContent = itens.length > 9 ? "9+" : String(itens.length);
    }
    atencao.innerHTML = itens.length
      ? itens.map((item) => {
        const atraso = item.passo.data < dia;
        return `<div class="cli-linha${atraso ? " atraso" : ""}">
          <input type="checkbox" data-passo-feito="${item.passo.id}" aria-label="Marcar passo como feito" />
          <button type="button" data-abrir-cliente="${item.cliente.id}">
            <span class="cli-quando">${esc(fmt(item.passo.data))}</span>
            <span class="cli-tipo">${esc(item.passo.tipo)}</span>
            <span class="cli-nome">${esc(item.cliente.nome)}</span>
            <span>${esc(item.passo.texto)}</span>
          </button>
        </div>`;
      }).join("")
      : `<p class="cli-vazio">Nada para hoje. Os próximos passos futuros ficam na ficha de cada cliente.</p>`;
    lista.innerHTML = visiveis.length
      ? visiveis.map((cliente) => {
        const proximo = (cliente.passos || []).find((p) => !p.feito);
        const n = projetosDoCliente(cliente.id).length;
        const partes = [cliente.contato];
        partes.push(proximo ? `${fmt(proximo.data)} · ${proximo.texto}` : "Sem passo aberto");
        if (n) partes.push(n === 1 ? "1 projeto" : `${n} projetos`);
        return `<div class="cli-linha"><button type="button" data-abrir-cliente="${cliente.id}"><span class="cli-nome">${esc(cliente.nome)}</span><span class="cli-meta">${esc(partes.filter(Boolean).join(" · "))}</span></button></div>`;
      }).join("")
      : `<p class="cli-vazio">${clientes.length ? "Nenhum cliente nesta busca." : "Nenhum cliente ainda. Cadastre quem pediu um orçamento, quem vai pagar ou quem você quer chamar de novo."}</p>`;
  }

  function opcoesTipo(atual) {
    const todos = tiposTodos();
    const nomes = new Set(todos.map((t) => t.nome));
    const extra = atual && !nomes.has(atual)
      ? `<option value="${esc(atual)}" selected>${esc(atual)}</option>`
      : "";
    return extra + todos.map((t) => `<option value="${esc(t.nome)}"${t.nome === atual ? " selected" : ""}>${esc(t.nome)}</option>`).join("");
  }

  function lerPassos() {
    const linhas = document.querySelectorAll("#listaPassos .passo-row");
    const saida = [];
    linhas.forEach((linha, i) => {
      const base = passos[i] || {};
      const tipo = linha.querySelector("[data-passo-tipo]");
      const texto = linha.querySelector("[data-passo-texto]");
      const data = linha.querySelector("[data-passo-data]");
      const feito = linha.querySelector("[data-passo-check]");
      saida.push({
        id: base.id || null,
        tipo: tipo ? tipo.value : "Outro",
        texto: texto ? texto.value : "",
        data: data ? data.value : "",
        feito: !!(feito && feito.checked),
      });
    });
    passos = saida;
  }

  function renderPassos() {
    const box = document.getElementById("listaPassos");
    if (!box) return;
    if (!passos.length) {
      box.innerHTML = `<p class="cli-vazio">Nenhum próximo passo.</p>`;
      return;
    }
    box.innerHTML = passos.map((p, i) => `
      <div class="passo-row${p.feito ? " passo-feito" : ""}">
        <select data-passo-tipo="${i}" aria-label="Tipo do passo ${i + 1}">${opcoesTipo(p.tipo || "Orçamento")}</select>
        <input data-passo-texto="${i}" maxlength="300" value="${esc(p.texto)}" placeholder="O que fazer" aria-label="Texto do passo ${i + 1}" />
        <input type="date" data-passo-data="${i}" value="${esc(p.data)}" aria-label="Data do passo ${i + 1}" />
        <input class="feito" type="checkbox" data-passo-check="${i}" ${p.feito ? "checked" : ""} aria-label="Passo feito" title="Feito" />
        <button type="button" class="ico" data-passo-remover="${i}" aria-label="Remover passo"><i class="fa-solid fa-xmark"></i></button>
      </div>`).join("");
  }

  function renderProjetosCliente() {
    const box = document.getElementById("listaProjetosCliente");
    const sel = document.getElementById("selProjetoCliente");
    const trava = document.getElementById("cliProjetoTrava");
    const salvo = !!(editando && editando.id);
    if (trava) trava.hidden = salvo;
    document.getElementById("btnLigarProjeto").disabled = !salvo;
    document.getElementById("btnProjetoDoCliente").disabled = !salvo;
    sel.disabled = !salvo;
    const ligados = salvo ? projetosDoCliente(editando.id) : [];
    box.innerHTML = ligados.length
      ? ligados.map((p) => `
        <span class="equipe-chip">
          <button type="button" class="cli-projeto-nome" data-abrir-projeto="${p.id}">${esc(p.nome)}</button>
          <button type="button" data-soltar-projeto="${p.id}" aria-label="Desligar projeto">&times;</button>
        </span>`).join("")
      : (salvo ? `<p class="cli-vazio">Nenhum projeto ligado.</p>` : "");
    const todos = window.GestaoListarProjetos ? window.GestaoListarProjetos() : [];
    const livres = todos.filter((p) => !ligados.some((l) => Number(l.id) === Number(p.id)) && (!p.clienteId || Number(p.clienteId) === Number(editando && editando.id)));
    sel.innerHTML = `<option value="">Escolha um projeto</option>${livres.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join("")}`;
  }

  function abrir(cliente) {
    editando = cliente
      ? { id: cliente.id, nome: cliente.nome, contato: cliente.contato, nota: cliente.nota }
      : null;
    passos = cliente ? (cliente.passos || []).map((p) => ({ ...p })) : [];
    document.getElementById("fichaClienteTitulo").textContent = cliente ? cliente.nome : "Novo cliente";
    document.getElementById("cliNome").value = cliente ? cliente.nome : "";
    document.getElementById("cliContato").value = cliente ? (cliente.contato || "") : "";
    document.getElementById("cliNota").value = cliente ? (cliente.nota || "") : "";
    document.getElementById("btnApagarCliente").hidden = !cliente;
    renderPassos();
    renderProjetosCliente();
    ficha.hidden = false;
    document.getElementById("cliNome").focus();
  }

  function fechar() {
    ficha.hidden = true;
    editando = null;
    passos = [];
  }

  async function carregar() {
    clientes = await window.GestaoDB.listarClientes();
    tipos = await window.GestaoDB.carregarTiposPasso();
    clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
  }

  document.addEventListener("DOMContentLoaded", async () => {
    if (!window.GestaoSessao || !ficha) return;
    const ok = await window.GestaoSessao.pronta;
    if (!ok) return;
    try {
      await carregar();
      render();
    } catch (err) {
      const box = document.getElementById("listaClientes");
      if (box) box.innerHTML = `<p class="cli-vazio">${esc(err.message)}</p>`;
    }

    document.getElementById("btnNovoCliente").addEventListener("click", () => abrir(null));
    document.getElementById("btnFecharCliente").addEventListener("click", fechar);
    document.getElementById("btnCancelarCliente").addEventListener("click", fechar);
    ficha.addEventListener("click", (e) => {
      if (e.target === ficha) fechar();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && ficha && !ficha.hidden) fechar();
    });

    document.getElementById("btnAddPasso").addEventListener("click", () => {
      lerPassos();
      if (passos.length >= 30) {
        alert("No máximo 30 passos.");
        return;
      }
      passos.push({ tipo: "Orçamento", texto: "", data: hoje(), feito: false });
      renderPassos();
    });

    document.getElementById("listaPassos").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-passo-remover]");
      if (!btn) return;
      lerPassos();
      passos.splice(Number(btn.dataset.passoRemover), 1);
      renderPassos();
    });

    document.getElementById("btnTipoPasso").addEventListener("click", async () => {
      const nome = document.getElementById("campoTipoPasso").value.trim().slice(0, 40);
      if (!nome) return;
      if (tiposTodos().some((t) => t.nome.toLowerCase() === nome.toLowerCase())) {
        alert("Esse tipo já existe.");
        return;
      }
      if (tipos.length >= 24) {
        alert("No máximo 24 tipos da sua conta.");
        return;
      }
      try {
        tipos = await window.GestaoDB.salvarTiposPasso(tipos.concat([{ id: `t${Date.now().toString(36)}`, nome }]));
        document.getElementById("campoTipoPasso").value = "";
        lerPassos();
        renderPassos();
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById("formCliente").addEventListener("submit", async (e) => {
      e.preventDefault();
      lerPassos();
      if (passos.some((p) => String(p.texto || "").trim() && !p.data)) {
        alert("Cada passo com texto precisa de uma data.");
        return;
      }
      const btn = e.submitter || document.querySelector("#formCliente button[type='submit']");
      if (btn) btn.disabled = true;
      try {
        const salvo = await window.GestaoDB.salvarCliente({
          id: editando && editando.id,
          nome: document.getElementById("cliNome").value,
          contato: document.getElementById("cliContato").value,
          nota: document.getElementById("cliNota").value,
          passos,
        });
        const idx = clientes.findIndex((c) => Number(c.id) === Number(salvo.id));
        if (idx >= 0) clientes[idx] = salvo;
        else clientes.push(salvo);
        clientes.sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
        editando = { id: salvo.id, nome: salvo.nome, contato: salvo.contato, nota: salvo.nota };
        passos = (salvo.passos || []).map((p) => ({ ...p }));
        document.getElementById("fichaClienteTitulo").textContent = salvo.nome;
        document.getElementById("btnApagarCliente").hidden = false;
        renderPassos();
        renderProjetosCliente();
        render();
      } catch (err) {
        alert(err.message);
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    document.getElementById("btnApagarCliente").addEventListener("click", async () => {
      if (!editando || !editando.id) return;
      if (!confirm(`Excluir o cliente "${editando.nome}" e os próximos passos? Os projetos continuam, sem este cliente.`)) return;
      try {
        const id = editando.id;
        await window.GestaoDB.apagarCliente(id);
        clientes = clientes.filter((c) => Number(c.id) !== Number(id));
        (window.GestaoListarProjetos ? window.GestaoListarProjetos() : []).forEach((p) => {
          if (Number(p.clienteId) === Number(id) && window.GestaoDefinirClienteNoProjeto) {
            window.GestaoDefinirClienteNoProjeto(p.id, null, "");
          }
        });
        fechar();
        render();
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById("panelClientes").addEventListener("click", (e) => {
      const botao = e.target.closest("[data-abrir-cliente]");
      if (!botao) return;
      const cliente = clientes.find((c) => Number(c.id) === Number(botao.dataset.abrirCliente));
      if (cliente) abrir(cliente);
    });

    document.getElementById("panelClientes").addEventListener("change", async (e) => {
      const box = e.target.closest("[data-passo-feito]");
      if (!box) return;
      const id = Number(box.dataset.passoFeito);
      const feito = box.checked;
      try {
        await window.GestaoDB.marcarPasso(id, feito);
        clientes.forEach((c) => (c.passos || []).forEach((p) => {
          if (Number(p.id) === id) p.feito = feito;
        }));
        render();
      } catch (err) {
        box.checked = !feito;
        alert(err.message);
      }
    });

    document.getElementById("listaProjetosCliente").addEventListener("click", async (e) => {
      const abrirProjeto = e.target.closest("[data-abrir-projeto]");
      const soltar = e.target.closest("[data-soltar-projeto]");
      if (abrirProjeto && window.GestaoAbrirProjeto) {
        fechar();
        window.GestaoAbrirProjeto(Number(abrirProjeto.dataset.abrirProjeto));
        return;
      }
      if (!soltar || !editando) return;
      try {
        const id = Number(soltar.dataset.soltarProjeto);
        await window.GestaoDB.ligarClienteProjeto(id, null);
        if (window.GestaoDefinirClienteNoProjeto) window.GestaoDefinirClienteNoProjeto(id, null, "");
        renderProjetosCliente();
        render();
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById("btnLigarProjeto").addEventListener("click", async () => {
      const id = Number(document.getElementById("selProjetoCliente").value);
      if (!id || !editando || !editando.id) return;
      try {
        await window.GestaoDB.ligarClienteProjeto(id, editando.id);
        if (window.GestaoDefinirClienteNoProjeto) window.GestaoDefinirClienteNoProjeto(id, editando.id, editando.nome);
        renderProjetosCliente();
        render();
      } catch (err) {
        alert(err.message);
      }
    });

    document.getElementById("btnProjetoDoCliente").addEventListener("click", () => {
      if (!editando || !editando.id || !window.GestaoNovoProjetoDoCliente) return;
      const cliente = {
        id: editando.id,
        nome: document.getElementById("cliNome").value.trim() || editando.nome,
      };
      fechar();
      window.GestaoNovoProjetoDoCliente(cliente);
    });
  });

  window.GestaoClientes = { render, carregar };
})();
