document.addEventListener("DOMContentLoaded", async () => {
  const ok = await window.GestaoSessao.pronta;
  if (!ok) return;

  const SITUACOES = [
    { id: "nao_iniciada", titulo: "Não iniciada" },
    { id: "iniciada", titulo: "Iniciada" },
    { id: "finalizada", titulo: "Finalizada" },
  ];

  function situacaoDe(acao) {
    const s = String((acao && acao.situacao) || "");
    if (s === "nao_iniciada" || s === "iniciada" || s === "finalizada") return s;
    return acao && acao.feito ? "finalizada" : "nao_iniciada";
  }

  function opcoesSituacao(atual) {
    const id = situacaoDe({ situacao: atual });
    return SITUACOES.map((s) => `<option value="${s.id}"${s.id === id ? " selected" : ""}>${s.titulo}</option>`).join("");
  }

  const COLUNAS = [
    { id: "A FAZER", titulo: "A fazer", tom: "fazer" },
    { id: "EM ANDAMENTO", titulo: "Em andamento", tom: "andamento" },
    { id: "CONCLUIDO", titulo: "Concluído", tom: "feito" },
    { id: "PAUSADO", titulo: "Pausado", tom: "pausado", recolhida: true },
    { id: "CANCELADO", titulo: "Cancelado", tom: "cancelado", recolhida: true },
  ];
  const colunasAbertas = new Set();
  const mesesAbertos = new Set();

  const board = document.getElementById("board");
  const tbody = document.getElementById("tbody");
  const busca = document.getElementById("busca");
  const filtroStatus = document.getElementById("filtroStatus");
  const filtroTag = document.getElementById("filtroTag");
  const modal = document.getElementById("modal");
  const form = document.getElementById("formProjeto");
  const btnExcluir = document.getElementById("btnExcluir");

  let projetos = [];
  let minhasEtapas = [];
  let minhasTags = [];
  let modelos = [];
  let usuariosSgc = [];
  let editandoId = null;
  let clienteNovoId = null;
  let clienteNovoNome = "";
  let equipeEdit = [];
  let responsavelUsuario = "";
  let responsavelConta = false;
  let responsavelBase = "";
  let acoesEdit = [];
  let registrosEdit = [];
  let dragId = null;
  let dragKind = "projeto";
  let salvandoArraste = false;
  let arrasteAtivo = false;
  let ignorarCliqueCartao = false;
  const thumbs = new Map();
  let geracaoEnt = 0;

  function usuario() {
    const eu = window.GestaoDB && window.GestaoDB.eu;
    return (eu && (eu.usuario || eu.nome)) || "";
  }

  function nomeEu() {
    const eu = window.GestaoDB && window.GestaoDB.eu;
    return String((eu && eu.nome) || "").trim().toLowerCase();
  }

  function loginsEu() {
    const eu = window.GestaoDB && window.GestaoDB.eu;
    const lista = [];
    const site = String((eu && eu.usuario) || "").trim().toLowerCase();
    const cofelma = String((eu && eu.usuarioCofelma) || "").trim().toLowerCase();
    if (site) lista.push(site);
    if (cofelma && cofelma !== site) lista.push(cofelma);
    return lista;
  }

  function mesmaPessoa(usuarioCampo, nomeCampo) {
    const logins = loginsEu();
    const u = String(usuarioCampo || "").trim().toLowerCase();
    if (logins.length && u) return logins.includes(u);
    const n = String(nomeCampo || "").trim().toLowerCase();
    if (!n) return false;
    const meuNome = nomeEu();
    return logins.includes(n) || (!!meuNome && n === meuNome);
  }

  function veProjetoInteiro(p) {
    if (mesmaPessoa(p.responsavelUsuario, p.responsavel)) return true;
    if (mesmaPessoa("", p.criadoPor)) return true;
    return (p.equipe || []).some((e) => mesmaPessoa(e.usuario, e.nome));
  }

  function acoesMinhas(p) {
    return (p.acoes || []).filter((a) => mesmaPessoa(a.responsavelUsuario, a.responsavel));
  }

  function situacaoDaColuna(col) {
    if (col === "A FAZER") return "nao_iniciada";
    if (col === "EM ANDAMENTO") return "iniciada";
    if (col === "CONCLUIDO") return "finalizada";
    return "";
  }

  function colunaDoItem(item) {
    if (item.kind === "projeto") return item.projeto.status;
    if (item.projeto.status === "PAUSADO" || item.projeto.status === "CANCELADO") return item.projeto.status;
    const s = situacaoDe(item.acao);
    if (s === "finalizada") return "CONCLUIDO";
    if (s === "iniciada") return "EM ANDAMENTO";
    return "A FAZER";
  }

  function compararItem(a, b) {
    if (a.kind !== b.kind) return a.kind === "projeto" ? -1 : 1;
    return (Number(a.ordem) || 0) - (Number(b.ordem) || 0) || Number(a.id) - Number(b.id);
  }

  function acharAcao(id) {
    for (const p of projetos) {
      const acao = (p.acoes || []).find((a) => Number(a.id) === Number(id));
      if (acao) return { projeto: p, acao };
    }
    return null;
  }

  function cardArraste() {
    if (!dragId) return null;
    return board.querySelector(`.kb-card[data-kind="${dragKind}"][data-id="${dragId}"]`);
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function api(method, acao, opts) {
    return window.GestaoDB.chamar(method, acao, opts || {});
  }

  function hojeIso() {
    const d = new Date();
    const z = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  }

  function fmtData(iso) {
    if (!iso) return "";
    const [y, m, d] = String(iso).split("-");
    if (!y || !m || !d) return "";
    return `${d}/${m}/${y}`;
  }

  function fimDe(p) {
    return p.fim || p.prazo || "";
  }

  function atrasoFim(p) {
    if (p.status === "CONCLUIDO" || p.status === "CANCELADO") return false;
    const fim = fimDe(p);
    return !!(fim && fim < hojeIso());
  }

  function atrasoInicio(p) {
    if (p.status !== "A FAZER") return false;
    return !!(p.inicio && p.inicio < hojeIso());
  }

  function estaAtrasado(p) {
    return atrasoFim(p) || atrasoInicio(p);
  }

  function htmlDatas(p) {
    const fim = fimDe(p);
    if (fim) {
      return `<span class="${atrasoFim(p) ? "atrasado" : ""}" title="Fim"><i class="fa-solid fa-flag-checkered"></i> ${fmtData(fim)}</span>`;
    }
    if (p.inicio) {
      return `<span class="${atrasoInicio(p) ? "atrasado" : ""}" title="Início"><i class="fa-solid fa-play"></i> ${fmtData(p.inicio)}</span>`;
    }
    return "";
  }

  function htmlEquipe(p, curto) {
    const lista = Array.isArray(p.equipe) ? p.equipe.filter((e) => e && e.nome) : [];
    if (!lista.length) return "";
    const titulo = lista.map((e) => (e.usuario ? `${e.nome} (${e.usuario})` : e.nome)).join(", ");
    if (curto) {
      return `<span class="equipe" title="${escapeHtml(titulo)}"><i class="fa-solid fa-users"></i> ${lista.length}</span>`;
    }
    const visivel = lista.map((e) => {
      if (e.usuario && String(e.usuario).toLowerCase() !== String(e.nome || "").toLowerCase()) {
        return `${e.nome} (@${e.usuario})`;
      }
      return e.nome;
    }).join(", ");
    return `<span class="equipe" title="${escapeHtml(titulo)}"><i class="fa-solid fa-users"></i> ${escapeHtml(visivel)}</span>`;
  }

  function rotuloPessoa(nome, usuario) {
    if (!nome) return "";
    if (usuario && String(usuario).toLowerCase() !== String(nome).toLowerCase()) return `${nome} (@${usuario})`;
    return nome;
  }

  function rotuloUsuario(u) {
    const base = u.base ? ` · ${u.base}` : "";
    if (u.nome && u.nome.toLowerCase() !== String(u.usuario || "").toLowerCase()) {
      return `${u.nome} (${u.usuario})${base}`;
    }
    return `${u.usuario}${base}`;
  }

  function pessoaDe(u, nome) {
    return {
      nome: String(nome || u.nome || u.usuario || "").slice(0, 120),
      usuario: u.usuario || "",
      conta: !!u.conta,
      base: u.base || "",
    };
  }

  function preencherUsuarios() {
    const lista = document.getElementById("listaUsuariosSgc");
    if (!lista) return;
    lista.innerHTML = usuariosSgc.map((u) => `<option value="${escapeHtml(rotuloUsuario(u))}"></option>`).join("");
  }

  function resolverPessoa(bruto) {
    const texto = String(bruto || "").trim().replace(/\s·\s.+$/, "").trim();
    if (!texto) return null;
    const composto = texto.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    if (composto) {
      const login = composto[2].trim().toLowerCase();
      const achou = usuariosSgc.find((u) => String(u.usuario).toLowerCase() === login);
      if (achou) return pessoaDe(achou, composto[1].trim() || achou.nome);
    }
    const porLogin = usuariosSgc.find((u) => String(u.usuario).toLowerCase() === texto.toLowerCase());
    if (porLogin) return pessoaDe(porLogin);
    const porNome = usuariosSgc.filter((u) => String(u.nome || "").toLowerCase() === texto.toLowerCase());
    if (porNome.length === 1) return pessoaDe(porNome[0]);
    return { nome: texto.slice(0, 120), usuario: "", conta: false, base: "" };
  }

  function enriquecerPessoa(nome, usuario) {
    const login = String(usuario || "").trim();
    const achou = login
      ? usuariosSgc.find((u) => String(u.usuario).toLowerCase() === login.toLowerCase())
      : null;
    if (achou) return pessoaDe(achou, nome || achou.nome);
    return { nome: String(nome || login).slice(0, 120), usuario: login, conta: false, base: "" };
  }

  function textoPessoa(pessoa) {
    if (!pessoa) return "";
    if (pessoa.conta) {
      return pessoa.usuario && pessoa.usuario.toLowerCase() !== String(pessoa.nome || "").toLowerCase()
        ? `Usuário @${pessoa.usuario}. Recebe as atualizações no sino.`
        : "Usuário cadastrado. Recebe as atualizações no sino.";
    }
    if (pessoa.usuario && pessoa.base) return `Pessoa da ${pessoa.base}. Sem conta nesta página, não recebe aviso.`;
    if (pessoa.usuario) return `Usuário @${pessoa.usuario}. Sem conta nesta página, não recebe aviso.`;
    if (pessoa.nome) return "Nome sem cadastro. Não recebe aviso.";
    return "Escolha um usuário para receber as atualizações, ou escreva um nome.";
  }

  function sincronizarResponsavel(aoSair) {
    const campo = document.getElementById("campoResp");
    const marca = document.getElementById("marcaResp");
    let pessoa = resolverPessoa(campo.value);
    if (aoSair && pessoa && pessoa.usuario) {
      campo.value = pessoa.nome.slice(0, 100);
      const deNovo = resolverPessoa(campo.value);
      if (deNovo && deNovo.usuario) pessoa = deNovo;
    }
    if ((!pessoa || !pessoa.usuario) && responsavelUsuario) {
      const guardada = usuariosSgc.find((u) => String(u.usuario).toLowerCase() === responsavelUsuario.toLowerCase());
      const nomeAtual = pessoa ? pessoa.nome : campo.value.trim();
      if (guardada && String(guardada.nome || "").trim().toLowerCase() === String(nomeAtual || "").trim().toLowerCase()) {
        pessoa = pessoaDe(guardada, nomeAtual);
      }
    }
    responsavelUsuario = pessoa && pessoa.usuario ? pessoa.usuario : "";
    responsavelConta = !!(pessoa && pessoa.conta);
    responsavelBase = pessoa && pessoa.base ? pessoa.base : "";
    campo.classList.toggle("sgc", responsavelConta);
    campo.classList.toggle("base", !!responsavelUsuario && !responsavelConta);
    if (!marca) return;
    marca.classList.toggle("sgc", responsavelConta);
    marca.classList.toggle("base", !!responsavelUsuario && !responsavelConta);
    if (pessoa && (pessoa.usuario || pessoa.nome)) marca.textContent = textoPessoa(pessoa);
    else marca.textContent = "Escolha um usuário para receber as atualizações, ou escreva um nome.";
  }

  function linkConvite(token) {
    const url = new URL(location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("convite", token);
    return url.toString();
  }

  async function copiarTexto(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch (_) {
      window.prompt("Copie o link do convite:", texto);
      return false;
    }
  }

  function renderConvites(lista) {
    const box = document.getElementById("listaConvites");
    if (!box) return;
    if (!lista.length) {
      box.innerHTML = `<p class="acao-vazia">Nenhum convite ainda.</p>`;
      return;
    }
    box.innerHTML = lista.map((c) => `
      <div class="convite-item">
        <strong>${escapeHtml(c.email)}</strong>
        <span class="estado">${c.cadastrado ? "Já tem conta. O projeto aparece no quadro dela." : "Aguardando cadastro."}</span>
        <button type="button" class="btn" data-convite-copiar="${escapeHtml(c.token)}">Copiar link</button>
        <button type="button" class="ico" data-convite-revogar="${c.id}" aria-label="Retirar convite">&times;</button>
      </div>
    `).join("");
  }

  async function carregarConvites() {
    const trava = document.getElementById("conviteTrava");
    const form = document.getElementById("conviteForm");
    const box = document.getElementById("listaConvites");
    if (!editandoId) {
      if (trava) trava.hidden = false;
      if (form) form.hidden = true;
      if (box) box.innerHTML = "";
      return;
    }
    if (trava) trava.hidden = true;
    if (form) form.hidden = false;
    try {
      renderConvites(await window.GestaoDB.listarConvites(editandoId));
    } catch (err) {
      if (box) box.innerHTML = `<p class="acao-vazia">${escapeHtml(err.message)}</p>`;
    }
  }

  function tagsDoAberto() {
    const projeto = projetos.find((p) => Number(p.id) === Number(editandoId));
    return projeto && projeto.tags ? projeto.tags : [];
  }

  function renderTagsProjeto() {
    const box = document.getElementById("listaTagsProjeto");
    const trava = document.getElementById("tagTrava");
    const form = document.getElementById("tagForm");
    if (!box) return;
    if (!editandoId) {
      if (trava) trava.hidden = false;
      if (form) form.hidden = true;
      box.innerHTML = "";
      return;
    }
    if (trava) trava.hidden = true;
    if (form) form.hidden = false;
    const marcadas = new Set(tagsDoAberto().map((t) => Number(t.id)));
    if (!minhasTags.length) {
      box.innerHTML = `<p class="acao-vazia">Nenhuma tag ainda.</p>`;
      return;
    }
    box.innerHTML = minhasTags.map((t) => {
      const on = marcadas.has(Number(t.id));
      const cor = t.cor || "#5c6bc0";
      return `<button type="button" class="tag-opcao${on ? " on" : ""}" data-tag="${t.id}" style="background:${escapeHtml(cor)}">${escapeHtml(t.nome)}<span class="x" data-tag-apagar="${t.id}" title="Apagar tag" aria-label="Apagar tag ${escapeHtml(t.nome)}">&times;</span></button>`;
    }).join("");
  }

  async function alternarTag(tag) {
    const projeto = projetos.find((p) => Number(p.id) === Number(editandoId));
    if (!projeto) return;
    const tem = (projeto.tags || []).some((t) => Number(t.id) === Number(tag.id));
    if (tem) await window.GestaoDB.removerTag(projeto.id, tag.id);
    else {
      if ((projeto.tags || []).length >= 8) {
        alert("No máximo 8 tags neste projeto.");
        return;
      }
      await window.GestaoDB.marcarTag(projeto.id, tag.id);
    }
    projeto.tags = tem
      ? (projeto.tags || []).filter((t) => Number(t.id) !== Number(tag.id))
      : (projeto.tags || []).concat([tag]);
    renderTagsProjeto();
    render();
  }

  function renderEquipe() {
    const box = document.getElementById("listaEquipe");
    if (!box) return;
    if (!equipeEdit.length) {
      box.innerHTML = `<p class="acao-vazia">Nenhuma pessoa na equipe de apoio.</p>`;
      return;
    }
    box.innerHTML = `<div class="equipe-chips">${equipeEdit.map((e, i) => `
      <span class="equipe-chip${e.conta ? " sgc" : ""}${e.usuario && !e.conta ? " base" : ""}" title="${escapeHtml(textoPessoa(e))}">
        <span>${escapeHtml(e.nome)}</span>
        ${e.usuario && e.usuario.toLowerCase() !== e.nome.toLowerCase() ? `<span class="login">@${escapeHtml(e.usuario)}</span>` : ""}
        <button type="button" data-equipe-remover="${i}" aria-label="Remover ${escapeHtml(e.nome)}">&times;</button>
      </span>`).join("")}</div>`;
  }

  function adicionarPessoa(silencioso) {
    const campo = document.getElementById("campoEquipe");
    const pessoa = resolverPessoa(campo.value);
    if (!pessoa) return;
    if (equipeEdit.length >= 20) {
      alert("No máximo 20 pessoas na equipe de apoio.");
      return;
    }
    const dup = equipeEdit.some((e) => (
      pessoa.usuario
        ? e.usuario && e.usuario.toLowerCase() === pessoa.usuario.toLowerCase()
        : !e.usuario && e.nome.toLowerCase() === pessoa.nome.toLowerCase()
    ));
    if (dup) {
      if (!silencioso) alert("Essa pessoa já está na equipe.");
      else campo.value = "";
      if (!silencioso) campo.focus();
      return;
    }
    equipeEdit.push(pessoa);
    campo.value = "";
    renderEquipe();
    campo.focus();
  }

  function htmlBadges(item, curto) {
    const partes = [];
    if (item.prioridadeAlta) {
      partes.push(`<span class="kb-badge alta">${curto ? "Alta" : "Prioridade alta"}</span>`);
    }
    if (item.atrasado) partes.push(`<span class="kb-badge atraso">Atrasado</span>`);
    if (!partes.length) return "";
    return `<span class="kb-badges">${partes.join("")}</span>`;
  }

  function filtroLigado() {
    return !!(busca.value.trim() || filtroStatus.value || (filtroTag && filtroTag.value));
  }

  function visiveis() {
    const q = busca.value.trim().toLowerCase();
    const tagId = filtroTag ? filtroTag.value : "";
    return projetos.filter((p) => {
      if (tagId && !(p.tags || []).some((t) => String(t.id) === tagId)) return false;
      if (!q) return true;
      const acoesTxt = (p.acoes || []).map((a) => `${a.texto} ${a.responsavel || ""} ${a.responsavelUsuario || ""}`).join(" ");
      const entTxt = (p.entregaveis || []).map((e) => `${e.nome || ""} ${e.url || ""}`).join(" ");
      const equipeTxt = (p.equipe || []).map((e) => `${e.nome || ""} ${e.usuario || ""}`).join(" ");
      const comTxt = (p.comentarios || []).map((c) => `${c.texto || ""} ${c.autor || ""}`).join(" ");
      const tagsTxt = (p.tags || []).map((t) => t.nome).join(" ");
      return [p.nome, p.descricao, p.responsavel, p.responsavelUsuario, equipeTxt, acoesTxt, entTxt, comTxt, tagsTxt].join(" ").toLowerCase().includes(q);
    });
  }

  function itensPainel() {
    const filtro = filtroStatus.value;
    const saida = [];
    for (const p of visiveis()) {
      if (veProjetoInteiro(p)) {
        saida.push({ kind: "projeto", id: p.id, projeto: p, ordem: p.ordem });
        continue;
      }
      const minhas = acoesMinhas(p);
      if (!minhas.length) {
        saida.push({ kind: "projeto", id: p.id, projeto: p, ordem: p.ordem });
        continue;
      }
      for (const acao of minhas) {
        saida.push({ kind: "acao", id: acao.id, projeto: p, acao, ordem: acao.ordem });
      }
    }
    return saida.filter((item) => !filtro || colunaDoItem(item) === filtro);
  }

  function htmlTags(p) {
    if (!p.tags || !p.tags.length) return "";
    return `<div class="kb-tags">${p.tags.map((t) => `<span class="tag" style="background:${escapeHtml(t.cor)}">${escapeHtml(t.nome)}</span>`).join("")}</div>`;
  }

  function renderFiltroTags() {
    if (!filtroTag) return;
    const atual = filtroTag.value;
    filtroTag.innerHTML = `<option value="">Todas as tags</option>${minhasTags.map((t) => `<option value="${t.id}">${escapeHtml(t.nome)}</option>`).join("")}`;
    if (minhasTags.some((t) => String(t.id) === atual)) filtroTag.value = atual;
  }

  function opcoesStatus(atual) {
    return COLUNAS
      .map((c) => `<option value="${c.id}" ${c.id === atual ? "selected" : ""}>${c.titulo}</option>`)
      .join("");
  }

  function htmlAcoes(p) {
    const acoes = Array.isArray(p.acoes) ? p.acoes : [];
    if (!acoes.length) return "";
    const feitas = acoes.filter((a) => situacaoDe(a) === "finalizada").length;
    const iniciadas = acoes.filter((a) => situacaoDe(a) === "iniciada").length;
    const itens = acoes.map((a) => {
      const nivel = Math.min(3, Math.max(1, Number(a.nivel) || 1));
      const situacao = situacaoDe(a);
      const resp = a.responsavel
        ? `<span class="nv-resp" title="${escapeHtml(a.responsavelUsuario ? `${a.responsavel} (${a.responsavelUsuario})` : a.responsavel)}"><i class="fa-solid fa-user"></i> ${escapeHtml(rotuloPessoa(a.responsavel, a.responsavelUsuario))}</span>`
        : "";
      return `
        <li class="nv-${nivel}${situacao === "finalizada" ? " feita" : ""}${situacao === "iniciada" ? " iniciada" : ""}">
          <select class="acao-situacao ${situacao}" data-acao="${a.id}" aria-label="Status de ${escapeHtml(a.texto)}">${opcoesSituacao(situacao)}</select>
          <span class="nv-num">${nivel}</span>
          <span class="nv-txt" data-cheio="${escapeHtml(a.texto)}">${escapeHtml(a.texto)}</span>
          ${resp}
          ${htmlBadges(a, true)}
        </li>`;
    }).join("");
    const resumo = iniciadas
      ? `${iniciadas} iniciada${iniciadas > 1 ? "s" : ""} · ${feitas} de ${acoes.length}`
      : `${feitas} de ${acoes.length}`;
    const pct = Math.round((feitas / acoes.length) * 100);
    return `
      <div class="acoes-box">
        <div class="acoes-resumo"><span>${resumo}</span><span class="acoes-barra" aria-hidden="true"><i style="width:${pct}%"></i></span></div>
        <ul class="acoes">${itens}</ul>
      </div>`;
  }

  function htmlLinhaProjeto(p) {
    return `
      <tr data-kind="projeto" data-id="${p.id}">
        <td>
          <button type="button" class="nome-btn" data-edit="${p.id}">${escapeHtml(p.nome)}</button>
          ${htmlBadges({ prioridadeAlta: p.prioridadeAlta, atrasado: estaAtrasado(p) })}
          ${htmlTags(p)}
          ${p.descricao ? `<div class="muted">${escapeHtml(p.descricao)}</div>` : ""}
          ${(p.entregaveis || []).length ? `<div class="muted"><i class="fa-solid fa-paperclip"></i> ${textoEntregaveis((p.entregaveis || []).length)}</div>` : ""}
          ${(p.comentarios || []).length ? `<div class="muted"><i class="fa-solid fa-comment"></i> ${textoComentarios((p.comentarios || []).length)}</div>` : ""}
          ${htmlAcoes(p)}
        </td>
        <td>${escapeHtml(rotuloPessoa(p.responsavel, p.responsavelUsuario))}${(p.equipe || []).length ? `<div class="muted">${htmlEquipe(p)}</div>` : ""}</td>
        <td>${fmtData(p.cadastro) || "—"}</td>
        <td class="${atrasoInicio(p) ? "atrasado" : ""}">${fmtData(p.inicio) || "—"}</td>
        <td class="${atrasoFim(p) ? "atrasado" : ""}">${fmtData(fimDe(p)) || "—"}</td>
        <td><select class="status-sel" data-id="${p.id}" aria-label="Status de ${escapeHtml(p.nome)}">${opcoesStatus(p.status)}</select></td>
      </tr>`;
  }

  function htmlLinhaAcao(item) {
    const p = item.projeto;
    const a = item.acao;
    const situacao = situacaoDe(a);
    const travada = p.status === "PAUSADO" || p.status === "CANCELADO";
    const rotulo = (COLUNAS.find((c) => c.id === p.status) || {}).titulo || p.status;
    return `
      <tr data-kind="acao" data-id="${a.id}">
        <td>
          <button type="button" class="nome-btn" data-edit="${p.id}" data-acao-foco="${a.id}">${escapeHtml(a.texto)}</button>
          <div class="muted">Ação no projeto ${escapeHtml(p.nome)} · projeto ${escapeHtml(rotulo)}</div>
          ${htmlBadges(a, true)}
        </td>
        <td>${escapeHtml(rotuloPessoa(p.responsavel, p.responsavelUsuario))}</td>
        <td>${fmtData(p.cadastro) || "—"}</td>
        <td class="${atrasoInicio(p) ? "atrasado" : ""}">${fmtData(p.inicio) || "—"}</td>
        <td class="${atrasoFim(p) ? "atrasado" : ""}">${fmtData(fimDe(p)) || "—"}</td>
        <td>${travada
          ? escapeHtml(rotulo)
          : `<select class="acao-situacao ${situacao}" data-acao="${a.id}" aria-label="Status de ${escapeHtml(a.texto)}">${opcoesSituacao(situacao)}</select>`}</td>
      </tr>`;
  }

  function renderLista() {
    const linhas = itensPainel();
    if (!linhas.length) {
      tbody.innerHTML = `<tr><td class="empty" colspan="6">Nada para mostrar.</td></tr>`;
      return;
    }
    tbody.innerHTML = linhas.map((item) => (
      item.kind === "acao" ? htmlLinhaAcao(item) : htmlLinhaProjeto(item.projeto)
    )).join("");
  }

  function colunaVisivel(col, qtd) {
    if (!col.recolhida) return true;
    if (colunasAbertas.has(col.id)) return true;
    if (filtroStatus.value === col.id) return true;
    return !!((busca.value.trim() || (filtroTag && filtroTag.value)) && qtd);
  }

  function chaveMes(p) {
    const iso = fimDe(p) || (p && p.cadastro) || "";
    const m = /^(\d{4})-(\d{2})/.exec(String(iso));
    return m ? `${m[1]}-${m[2]}` : "sem-data";
  }

  function rotuloMes(chave) {
    if (chave === "sem-data") return "Sem data";
    const [ano, mes] = chave.split("-");
    const nome = new Date(Number(ano), Number(mes) - 1, 1).toLocaleDateString("pt-BR", { month: "long" });
    return `${nome} de ${ano}`;
  }

  function mesAntes(a, b) {
    if (a === b) return false;
    if (a === "sem-data") return false;
    if (b === "sem-data") return true;
    return a > b;
  }

  function mesAberto(chave) {
    if (filtroStatus.value === "CONCLUIDO" || busca.value.trim() || (filtroTag && filtroTag.value)) return true;
    return mesesAbertos.has(chave);
  }

  function htmlCard(p) {
    return `
      <article class="kb-card" draggable="true" data-kind="projeto" data-id="${p.id}" data-projeto="${p.id}">
        <button type="button" class="kb-handle" draggable="true" title="Arrastar" aria-label="Arrastar ${escapeHtml(p.nome)}">
          <i class="fa-solid fa-grip-vertical"></i>
        </button>
        <div class="kb-main">
          <h3><button type="button" class="nome-btn" data-edit="${p.id}">${escapeHtml(p.nome)}</button></h3>
          ${htmlBadges({ prioridadeAlta: p.prioridadeAlta, atrasado: estaAtrasado(p) })}
          ${htmlTags(p)}
          ${p.descricao ? `<p>${escapeHtml(p.descricao)}</p>` : ""}
          ${htmlAcoes(p)}
          <div class="kb-meta">
            ${p.responsavel ? `<span title="${escapeHtml(p.responsavelUsuario ? `${p.responsavel} (${p.responsavelUsuario})` : p.responsavel)}"><i class="fa-solid fa-user"></i> ${escapeHtml(rotuloPessoa(p.responsavel, p.responsavelUsuario))}</span>` : ""}
            ${htmlEquipe(p, true)}
            ${(p.registros || []).length ? `<span><i class="fa-solid fa-clock-rotate-left"></i> ${(p.registros || []).length} ${(p.registros || []).length === 1 ? "registro" : "registros"}</span>` : ""}
            ${(p.entregaveis || []).length ? `<span><i class="fa-solid fa-paperclip"></i> ${textoEntregaveis((p.entregaveis || []).length)}</span>` : ""}
            ${(p.comentarios || []).length ? `<span><i class="fa-solid fa-comment"></i> ${textoComentarios((p.comentarios || []).length)}</span>` : ""}
            ${htmlDatas(p)}
          </div>
        </div>
      </article>`;
  }

  function htmlCardAcao(item) {
    const p = item.projeto;
    const a = item.acao;
    const situacao = situacaoDe(a);
    const travada = p.status === "PAUSADO" || p.status === "CANCELADO";
    const rotulo = (COLUNAS.find((c) => c.id === p.status) || {}).titulo || p.status;
    return `
      <article class="kb-card kb-card-acao" ${travada ? 'data-trava="1"' : 'draggable="true"'} data-kind="acao" data-id="${a.id}" data-projeto="${p.id}">
        <button type="button" class="kb-handle" ${travada ? "" : 'draggable="true"'} title="${travada ? "O projeto está " + rotulo.toLowerCase() : "Arrastar"}" aria-label="Arrastar ${escapeHtml(a.texto)}">
          <i class="fa-solid fa-grip-vertical"></i>
        </button>
        <div class="kb-main">
          <p class="kb-acao-projeto"><button type="button" class="nome-btn" data-edit="${p.id}" data-acao-foco="${a.id}">${escapeHtml(p.nome)}</button></p>
          <h3><button type="button" class="nome-btn" data-edit="${p.id}" data-acao-foco="${a.id}">${escapeHtml(a.texto)}</button></h3>
          <span class="kb-badges"><span class="kb-badge acao">Ação</span></span>
          ${htmlBadges(a, true)}
          <div class="kb-meta"><span>Projeto ${escapeHtml(rotulo)}</span></div>
          ${travada ? "" : `<select class="acao-situacao ${situacao}" data-acao="${a.id}" aria-label="Status de ${escapeHtml(a.texto)}">${opcoesSituacao(situacao)}</select>`}
        </div>
      </article>`;
  }

  function htmlCartao(item) {
    return item.kind === "acao" ? htmlCardAcao(item) : htmlCard(item.projeto);
  }

  function htmlMeses(cards) {
    const grupos = new Map();
    for (const item of cards) {
      const chave = chaveMes(item.projeto);
      if (!grupos.has(chave)) grupos.set(chave, []);
      grupos.get(chave).push(item);
    }
    const chaves = [...grupos.keys()].sort((a, b) => (mesAntes(a, b) ? -1 : mesAntes(b, a) ? 1 : 0));
    return chaves.map((chave) => {
      const lista = grupos.get(chave);
      const aberta = mesAberto(chave);
      return `
        <section class="kb-mes${aberta ? " aberta" : ""}" data-mes="${chave}">
          <button type="button" class="kb-mes-head" data-mes-toggle="${chave}" aria-expanded="${aberta ? "true" : "false"}" title="${aberta ? "Recolher" : "Mostrar"}">
            <span class="kb-mes-titulo">${escapeHtml(rotuloMes(chave))}</span>
            <span class="kb-head-side"><span class="kb-count">${lista.length}</span><i class="fa-solid fa-chevron-down kb-chevron" aria-hidden="true"></i></span>
          </button>
          <div class="kb-mes-cards">${lista.map(htmlCartao).join("")}</div>
        </section>`;
    }).join("");
  }

  function renderKanban() {
    const itens = itensPainel();
    board.innerHTML = COLUNAS.map((col) => {
      const cards = itens
        .filter((item) => colunaDoItem(item) === col.id)
        .sort(compararItem);
      const aberta = colunaVisivel(col, cards.length);
      const html = col.id === "CONCLUIDO" ? htmlMeses(cards) : cards.map(htmlCartao).join("");
      const head = col.recolhida
        ? `<button type="button" class="kb-col-head" data-toggle="${col.id}" aria-expanded="${aberta ? "true" : "false"}" title="${aberta ? "Recolher" : "Mostrar"}">
            <h2>${col.titulo}</h2>
            <span class="kb-head-side"><span class="kb-count">${cards.length}</span><i class="fa-solid fa-chevron-down kb-chevron" aria-hidden="true"></i></span>
          </button>`
        : `<div class="kb-col-head"><h2>${col.titulo}</h2><span class="kb-count">${cards.length}</span></div>`;
      return `
        <section class="kb-col ${col.tom}${col.recolhida ? " recolhida" : ""}${col.recolhida && aberta ? " aberta" : ""}" data-col="${col.id}">
          ${head}
          <div class="kb-cards">${html || `<div class="empty">Nada nesta coluna</div>`}</div>
        </section>
      `;
    }).join("");
  }

  function render() {
    renderLista();
    renderKanban();
    renderCrono();
  }

  function renderCrono() {
    const box = document.getElementById("crono");
    const mes = document.getElementById("cronoMes");
    if (!box || !mes || !window.SGCCronologia) return;
    if (!mes.value) mes.value = hojeIso().slice(0, 7);
    box.innerHTML = window.SGCCronologia.htmlRelatorio(projetos, mes.value);
  }

  function abrirModal(projeto) {
    if (projeto) {
      clienteNovoId = null;
      clienteNovoNome = "";
    }
    editandoId = projeto ? projeto.id : null;
    marcarDentro(projeto);
    const blocoComecar = document.getElementById("blocoComecar");
    if (projeto) {
      blocoComecar.hidden = true;
    } else {
      blocoComecar.hidden = false;
      renderSelComecar();
      document.getElementById("selComecar").value = "";
    }
    document.getElementById("campoModelo").checked = !!(projeto && projeto.modelo);
    document.getElementById("campoNome").value = projeto ? projeto.nome : (clienteNovoNome || "");
    document.getElementById("campoDesc").value = projeto ? projeto.descricao || "" : "";
    const respAberto = enriquecerPessoa(projeto ? projeto.responsavel : "", projeto ? projeto.responsavelUsuario : "");
    document.getElementById("campoResp").value = projeto ? respAberto.nome || "" : "";
    responsavelUsuario = projeto ? respAberto.usuario || "" : "";
    responsavelConta = projeto ? !!respAberto.conta : false;
    responsavelBase = projeto ? respAberto.base || "" : "";
    sincronizarResponsavel(false);
    document.getElementById("campoEquipe").value = "";
    equipeEdit = (projeto && Array.isArray(projeto.equipe) ? projeto.equipe : []).map((e) => enriquecerPessoa(e.nome, e.usuario));
    renderEquipe();
    renderTagsProjeto();
    carregarConvites();
    document.getElementById("campoCadastro").value = projeto ? (projeto.cadastro || "") : hojeIso();
    document.getElementById("campoInicio").value = projeto ? (projeto.inicio || "") : "";
    document.getElementById("campoFim").value = projeto ? (fimDe(projeto) || "") : "";
    document.getElementById("campoStatus").value = projeto
      ? projeto.status
      : (filtroStatus.value || "A FAZER");
    document.getElementById("campoPrioridade").checked = !!(projeto && projeto.prioridadeAlta);
    btnExcluir.hidden = !projeto;
    registrosEdit = (projeto && Array.isArray(projeto.registros) ? projeto.registros : []).map((r) => ({
      id: r.id,
      data: r.data || "",
      etapa: r.etapa || "pesquisa",
      rotulo: r.rotulo || "",
      titulo: r.titulo || "",
      texto: r.texto || "",
      cor: r.cor || "",
    }));
    renderRegistrosEditor();
    acoesEdit = (projeto && Array.isArray(projeto.acoes) ? projeto.acoes : []).map((a) => {
      const pessoaAcao = enriquecerPessoa(a.responsavel, a.responsavelUsuario);
      return {
        id: a.id,
        texto: a.texto || "",
        nivel: Math.min(3, Math.max(1, Number(a.nivel) || 1)),
        situacao: situacaoDe(a),
        feito: situacaoDe(a) === "finalizada",
        prioridadeAlta: !!a.prioridadeAlta,
        atrasado: !!a.atrasado,
        responsavel: pessoaAcao.nome || a.responsavel || "",
        responsavelUsuario: pessoaAcao.usuario || "",
        conta: !!pessoaAcao.conta,
        base: pessoaAcao.base || "",
      };
    });
    renderAcoesEditor();
    abaModal("projeto");
    renderEntregaveis();
    renderComentarios();
    const campoComentario = document.getElementById("campoComentario");
    if (campoComentario) campoComentario.value = "";
    modal.hidden = false;
    if (projeto) fecharEdicaoNome(true);
    else abrirEdicaoNome();
  }

  function sincronizarTituloNome() {
    const campo = document.getElementById("campoNome");
    const titulo = document.getElementById("modalTitulo");
    const nome = campo.value.trim();
    if (modal.classList.contains("dentro")) {
      titulo.textContent = nome || "Projeto";
      document.title = (nome || "Projeto") + " · Gestão de projetos";
      return;
    }
    titulo.textContent = nome || "Novo projeto";
  }

  function abrirEdicaoNome() {
    const campo = document.getElementById("campoNome");
    const titulo = document.getElementById("modalTitulo");
    const lapis = document.getElementById("btnEditarNome");
    titulo.hidden = true;
    campo.hidden = false;
    if (lapis) lapis.hidden = true;
    campo.focus();
    campo.select();
  }

  function fecharEdicaoNome(forcarTitulo) {
    const campo = document.getElementById("campoNome");
    const titulo = document.getElementById("modalTitulo");
    const lapis = document.getElementById("btnEditarNome");
    sincronizarTituloNome();
    if (!modal.classList.contains("dentro") && !campo.value.trim() && !forcarTitulo) {
      titulo.hidden = true;
      campo.hidden = false;
      if (lapis) lapis.hidden = true;
      return;
    }
    campo.hidden = true;
    titulo.hidden = false;
    if (lapis) lapis.hidden = false;
  }

  function abaModal(nome) {
    document.querySelectorAll("[data-modal-tab]").forEach((botao) => {
      const ativo = botao.dataset.modalTab === nome;
      botao.classList.toggle("active", ativo);
      botao.setAttribute("aria-selected", ativo ? "true" : "false");
    });
    document.getElementById("panelProjeto").classList.toggle("active", nome === "projeto");
    document.getElementById("panelEntregaveis").classList.toggle("active", nome === "entregaveis");
  }

  function ajustarNiveis(lista) {
    let prev = 1;
    lista.forEach((a, i) => {
      let n = Math.min(3, Math.max(1, Number(a.nivel) || 1));
      if (i === 0) n = 1;
      else if (n > prev + 1) n = prev + 1;
      a.nivel = n;
      prev = n;
    });
  }

  function renderAcoesEditor() {
    const box = document.getElementById("listaAcoes");
    if (!acoesEdit.length) {
      box.innerHTML = `<p class="acao-vazia">Nenhuma ação ainda.</p>`;
      return;
    }
    box.innerHTML = acoesEdit.map((a, i) => {
      const prev = i === 0 ? 1 : acoesEdit[i - 1].nivel;
      const podeDescer = i > 0 && a.nivel < Math.min(3, prev + 1);
      const podeSubir = a.nivel > 1;
      const recuo = (a.nivel - 1) * 18;
      return `
        <div class="acao-row" data-i="${i}" data-acao-id="${a.id || ""}" style="margin-left:${recuo}px">
          <span class="nv-tag">Nível ${a.nivel}</span>
          <button type="button" class="ico" data-subir="${i}" title="Subir um nível" aria-label="Subir um nível" ${podeSubir ? "" : "disabled"}>
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <button type="button" class="ico" data-descer="${i}" title="Descer um nível" aria-label="Descer um nível" ${podeDescer ? "" : "disabled"}>
            <i class="fa-solid fa-arrow-right"></i>
          </button>
          <select class="acao-situacao ${situacaoDe(a)}" data-situacao="${i}" aria-label="Status da ação ${i + 1}">${opcoesSituacao(situacaoDe(a))}</select>
          <select data-termo="${i}" aria-label="Termo da ação ${i + 1}">${opcoesTermo(a.texto)}</select>
          <input type="text" data-texto="${i}" maxlength="300" value="${escapeHtml(a.texto)}" placeholder="Descreva a ação" ${termoIdDoTexto(a.texto) ? "readonly" : ""} />
          <input type="text" class="acao-resp${a.conta ? " sgc" : ""}${a.responsavelUsuario && !a.conta ? " base" : ""}" data-resp="${i}" list="listaUsuariosSgc" maxlength="100" value="${escapeHtml(a.responsavel || "")}" placeholder="Responsável" aria-label="Responsável da ação ${i + 1}" title="${escapeHtml(tituloRespAcao(a))}" autocomplete="off" />
          <button type="button" class="marca${a.prioridadeAlta ? " on alta" : ""}" data-prioridade="${i}" aria-pressed="${a.prioridadeAlta ? "true" : "false"}">Alta</button>
          <button type="button" class="marca${a.atrasado ? " on atraso" : ""}" data-atraso="${i}" aria-pressed="${a.atrasado ? "true" : "false"}">Atrasado</button>
          <button type="button" class="ico" data-duplicar="${i}" title="Duplicar ação" aria-label="Duplicar ação">
            <i class="fa-solid fa-copy"></i>
          </button>
          <button type="button" class="ico" data-remover="${i}" title="Remover ação" aria-label="Remover ação">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>`;
    }).join("");
  }

  function lerTextoAcao(i) {
    const el = document.querySelector(`#listaAcoes [data-texto="${i}"]`);
    if (el && acoesEdit[i]) acoesEdit[i].texto = el.value;
  }

  function tituloRespAcao(a) {
    if (a.conta && a.responsavelUsuario) {
      return a.responsavelUsuario.toLowerCase() === String(a.responsavel || "").toLowerCase()
        ? "Usuário cadastrado. Recebe aviso no sino."
        : `Usuário @${a.responsavelUsuario}. Recebe aviso no sino.`;
    }
    if (a.responsavelUsuario && a.base) return `Pessoa da ${a.base}. Sem conta nesta página, não recebe aviso.`;
    if (a.responsavelUsuario) return `Usuário @${a.responsavelUsuario}. Sem conta nesta página, não recebe aviso.`;
    if (a.responsavel) return "Nome sem cadastro. Não recebe aviso.";
    return "Responsável desta ação";
  }

  function lerCamposAcao(i) {
    lerTextoAcao(i);
    const el = document.querySelector(`#listaAcoes [data-resp="${i}"]`);
    if (!el || !acoesEdit[i]) return;
    const pessoa = resolverPessoa(el.value);
    if (!pessoa) {
      acoesEdit[i].responsavel = "";
      acoesEdit[i].responsavelUsuario = "";
      acoesEdit[i].conta = false;
      acoesEdit[i].base = "";
    } else if (pessoa.usuario) {
      acoesEdit[i].responsavel = String(pessoa.nome || "").slice(0, 100);
      acoesEdit[i].responsavelUsuario = pessoa.usuario;
      acoesEdit[i].conta = !!pessoa.conta;
      acoesEdit[i].base = pessoa.base || "";
    } else {
      const igual = String(acoesEdit[i].responsavel || "").trim().toLowerCase() === String(pessoa.nome || "").trim().toLowerCase();
      acoesEdit[i].responsavel = String(pessoa.nome || "").slice(0, 100);
      if (!igual) {
        acoesEdit[i].responsavelUsuario = "";
        acoesEdit[i].conta = false;
        acoesEdit[i].base = "";
      }
    }
    el.classList.toggle("sgc", !!acoesEdit[i].conta);
    el.classList.toggle("base", !!acoesEdit[i].responsavelUsuario && !acoesEdit[i].conta);
    el.title = tituloRespAcao(acoesEdit[i]);
  }

  function normalizarRespAcao(i) {
    const el = document.querySelector(`#listaAcoes [data-resp="${i}"]`);
    lerCamposAcao(i);
    if (!el || !acoesEdit[i] || !acoesEdit[i].responsavelUsuario) return;
    el.value = acoesEdit[i].responsavel;
  }

  function renderSelComecar() {
    const sel = document.getElementById("selComecar");
    if (!sel) return;
    const opcoes = [`<option value="">Em branco</option>`].concat(modelos.map((m) => (
      `<option value="${m.id}">${escapeHtml(m.nome)}</option>`
    )));
    sel.innerHTML = opcoes.join("");
  }

  function preencherDoModelo(modelo) {
    const legado = !!modelo.legado;
    document.getElementById("campoNome").value = modelo.nome || "";
    sincronizarTituloNome();
    document.getElementById("campoDesc").value = legado ? "" : (modelo.descricao || "");
    const respModelo = legado ? { nome: "", usuario: "", conta: false, base: "" } : enriquecerPessoa(modelo.responsavel, modelo.responsavelUsuario);
    document.getElementById("campoResp").value = respModelo.nome || "";
    responsavelUsuario = respModelo.usuario || "";
    responsavelConta = !!respModelo.conta;
    responsavelBase = respModelo.base || "";
    sincronizarResponsavel(false);
    document.getElementById("campoEquipe").value = "";
    equipeEdit = legado ? [] : (Array.isArray(modelo.equipe) ? modelo.equipe : []).map((e) => enriquecerPessoa(e.nome, e.usuario));
    renderEquipe();
    document.getElementById("campoCadastro").value = hojeIso();
    document.getElementById("campoInicio").value = "";
    document.getElementById("campoFim").value = "";
    const statusSel = document.getElementById("campoStatus");
    if (legado) {
      statusSel.value = filtroStatus.value || "A FAZER";
      document.getElementById("campoPrioridade").checked = false;
    } else {
      const status = modelo.status || "A FAZER";
      statusSel.value = [...statusSel.options].some((o) => o.value === status) ? status : "A FAZER";
      document.getElementById("campoPrioridade").checked = !!modelo.prioridadeAlta;
    }
    document.getElementById("campoModelo").checked = false;
    registrosEdit = [];
    renderRegistrosEditor();
    const lista = Array.isArray(modelo.acoes) ? modelo.acoes : (modelo.itens || []);
    acoesEdit = lista.map((a) => {
      const pessoaAcao = enriquecerPessoa(a.responsavel, a.responsavelUsuario);
      return {
        texto: a.texto || "",
        nivel: Math.min(3, Math.max(1, Number(a.nivel) || 1)),
        situacao: "nao_iniciada",
        feito: false,
        prioridadeAlta: !!a.prioridadeAlta,
        atrasado: !!a.atrasado,
        responsavel: pessoaAcao.nome || a.responsavel || "",
        responsavelUsuario: pessoaAcao.usuario || "",
        conta: !!pessoaAcao.conta,
        base: pessoaAcao.base || "",
      };
    });
    ajustarNiveis(acoesEdit);
    renderAcoesEditor();
  }

  function inserirAcao(depoisDe) {
    if (acoesEdit.length >= 40) {
      alert("No máximo 40 ações.");
      return;
    }
    acoesEdit.forEach((_, i) => lerCamposAcao(i));
    const nivel = depoisDe >= 0 && acoesEdit[depoisDe] ? acoesEdit[depoisDe].nivel : 1;
    const item = { texto: "", nivel, situacao: "nao_iniciada", feito: false, prioridadeAlta: false, atrasado: false, responsavel: "", responsavelUsuario: "", conta: false, base: "" };
    const idx = depoisDe >= 0 ? depoisDe + 1 : acoesEdit.length;
    acoesEdit.splice(idx, 0, item);
    ajustarNiveis(acoesEdit);
    renderAcoesEditor();
    const foco = document.querySelector(`#listaAcoes [data-texto="${idx}"]`);
    if (foco) foco.focus();
  }

  function etapasAcao() {
    return window.SGCCronologia ? window.SGCCronologia.ETAPAS : [];
  }

  function publicarEtapas() {
    if (window.SGCCronologia && window.SGCCronologia.definirExtras) {
      window.SGCCronologia.definirExtras(minhasEtapas);
    }
  }

  function termoIdDoTexto(texto) {
    const nome = String(texto || "").trim().toLowerCase();
    if (!nome) return "";
    const etapa = etapasAcao().find((e) => e.id !== "outro" && e.nome.toLowerCase() === nome);
    if (etapa) return etapa.id;
    const minha = minhasEtapas.find((e) => e.nome.toLowerCase() === nome);
    return minha ? `c:${minha.id}` : "";
  }

  function opcaoEtapa(e, selecionada) {
    return `<option value="${escapeHtml(e.id)}" ${e.id === selecionada ? "selected" : ""}>${escapeHtml(e.nome)}</option>`;
  }

  function opcoesTermo(texto) {
    const atual = termoIdDoTexto(texto);
    const livre = `<option value="" ${atual ? "" : "selected"}>Texto livre</option>`;
    const padrao = etapasAcao().filter((e) => e.id !== "outro").map((e) => opcaoEtapa(e, atual)).join("");
    const minhas = minhasEtapas.map((e) => opcaoEtapa({ id: `c:${e.id}`, nome: e.nome }, atual)).join("");
    const outra = etapasAcao().filter((e) => e.id === "outro").map((e) => opcaoEtapa(e, atual)).join("");
    return `${livre}${padrao}${minhas}${outra}<option value="__nova__">Criar etapa...</option>`;
  }

  function valorEtapaRegistro(r) {
    if (r.etapa === "outro") {
      const rotulo = String(r.rotulo || "").trim().toLowerCase();
      const minha = minhasEtapas.find((e) => e.nome.toLowerCase() === rotulo);
      if (minha) return `c:${minha.id}`;
    }
    return r.etapa || "pesquisa";
  }

  function opcoesEtapa(registro) {
    const atual = valorEtapaRegistro(registro);
    const padrao = etapasAcao().filter((e) => e.id !== "outro").map((e) => opcaoEtapa(e, atual)).join("");
    const minhas = minhasEtapas.map((e) => opcaoEtapa({ id: `c:${e.id}`, nome: e.nome }, atual)).join("");
    const outra = etapasAcao().filter((e) => e.id === "outro").map((e) => opcaoEtapa(e, atual)).join("");
    return `${padrao}${minhas}${outra}<option value="__nova__">Criar etapa...</option>`;
  }

  async function criarEtapa(nomeBruto) {
    const nome = String(nomeBruto || "").trim().slice(0, 80);
    if (!nome) return null;
    const repetida = etapasAcao().concat(minhasEtapas).some((e) => e.id !== "outro" && e.nome.toLowerCase() === nome.toLowerCase());
    if (repetida) {
      alert("Essa etapa já existe.");
      return null;
    }
    if (minhasEtapas.length >= 24) {
      alert("No máximo 24 etapas da sua conta.");
      return null;
    }
    const cores = ["#fb8c00", "#8e24aa", "#1e88e5", "#d81b60", "#6d4c41", "#5e35b1", "#039be5", "#7cb342"];
    const item = {
      id: `c${Date.now().toString(36)}`,
      nome,
      cor: cores[minhasEtapas.length % cores.length],
    };
    minhasEtapas = await window.GestaoDB.salvarEtapas(minhasEtapas.concat([item]));
    publicarEtapas();
    return minhasEtapas.find((e) => e.nome.toLowerCase() === nome.toLowerCase()) || item;
  }

  function lerRegistrosForm() {
    registrosEdit.forEach((_, i) => {
      const data = document.querySelector(`#listaRegistros [data-reg-data="${i}"]`);
      const etapa = document.querySelector(`#listaRegistros [data-reg-etapa="${i}"]`);
      const rotulo = document.querySelector(`#listaRegistros [data-reg-rotulo="${i}"]`);
      const titulo = document.querySelector(`#listaRegistros [data-reg-titulo="${i}"]`);
      const texto = document.querySelector(`#listaRegistros [data-reg-texto="${i}"]`);
      if (!registrosEdit[i]) return;
      if (data) registrosEdit[i].data = data.value;
      if (etapa && etapa.value !== "__nova__") {
        if (etapa.value.indexOf("c:") === 0) {
          const minha = minhasEtapas.find((e) => `c:${e.id}` === etapa.value);
          registrosEdit[i].etapa = "outro";
          if (minha) {
            registrosEdit[i].rotulo = minha.nome;
            registrosEdit[i].cor = minha.cor;
          }
        } else {
          registrosEdit[i].etapa = etapa.value;
          if (etapa.value !== "outro") registrosEdit[i].rotulo = "";
        }
      }
      if (rotulo && !(etapa && etapa.value.indexOf("c:") === 0)) registrosEdit[i].rotulo = rotulo.value;
      if (titulo) registrosEdit[i].titulo = titulo.value;
      if (texto) registrosEdit[i].texto = texto.value;
    });
  }

  function renderRegistrosEditor() {
    const box = document.getElementById("listaRegistros");
    if (!box) return;
    if (!registrosEdit.length) {
      box.innerHTML = `<p class="acao-vazia">Nenhum registro ainda.</p>`;
      return;
    }
    const cores = (window.SGCCronologia ? window.SGCCronologia.ETAPAS : []).map((e) => e.cor);
    box.innerHTML = registrosEdit.map((r, i) => `
      <div class="reg-card">
        <input type="date" data-reg-data="${i}" value="${escapeHtml(r.data)}" aria-label="Data do registro ${i + 1}" />
        <select data-reg-etapa="${i}" aria-label="Etapa do registro ${i + 1}">${opcoesEtapa(r)}</select>
        <button type="button" class="ico" data-reg-remover="${i}" title="Remover registro" aria-label="Remover registro">
          <i class="fa-solid fa-xmark"></i>
        </button>
        <input class="largo" data-reg-rotulo="${i}" maxlength="80" value="${escapeHtml(r.rotulo)}" placeholder="Nome da etapa" ${r.etapa === "outro" ? "" : "hidden"} />
        <div class="reg-cores largo" ${r.etapa === "outro" ? "" : "hidden"}>
          ${cores.map((cor) => `<button type="button" class="reg-cor${(r.cor || "#607d8b") === cor ? " on" : ""}" data-reg-cor="${i}" data-cor="${cor}" style="background:${cor}" aria-label="Cor ${cor}"></button>`).join("")}
        </div>
        <input class="largo" data-reg-titulo="${i}" maxlength="120" value="${escapeHtml(r.titulo)}" placeholder="Título, ex.: Faca enviada" />
        <input class="largo" data-reg-texto="${i}" maxlength="500" value="${escapeHtml(r.texto)}" placeholder="O que aconteceu" />
      </div>`).join("");
  }

  function mostrarClienteNoProjeto(nome) {
    const linha = document.getElementById("modalClienteNome");
    if (!linha) return;
    const texto = String(nome || "").trim();
    linha.hidden = !texto;
    linha.textContent = texto ? ("Cliente · " + texto) : "";
  }

  function marcarDentro(projeto) {
    const onde = document.getElementById("modalOnde");
    const titulo = document.getElementById("modalTitulo");
    if (projeto) {
      const nome = projeto.nome || "Projeto";
      titulo.textContent = nome;
      if (onde) onde.hidden = false;
      modal.classList.add("dentro");
      mostrarClienteNoProjeto(projeto.clienteNome);
      document.title = nome + " · Gestão de projetos";
      return;
    }
    titulo.textContent = "Novo projeto";
    if (onde) onde.hidden = true;
    modal.classList.remove("dentro");
    mostrarClienteNoProjeto(clienteNovoNome);
    document.title = "Gestão de projetos";
  }

  function fecharModal() {
    modal.hidden = true;
    editandoId = null;
    clienteNovoId = null;
    clienteNovoNome = "";
    modal.classList.remove("dentro");
    const onde = document.getElementById("modalOnde");
    if (onde) onde.hidden = true;
    mostrarClienteNoProjeto("");
    document.title = "Gestão de projetos";
    soltarThumbs();
  }

  function textoEntregaveis(n) {
    return n === 1 ? "1 entregável" : `${n} entregáveis`;
  }

  function textoComentarios(n) {
    return n === 1 ? "1 comentário" : `${n} comentários`;
  }

  function tempoRelativo(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const seg = Math.round((Date.now() - d.getTime()) / 1000);
    if (seg < 45) return "agora";
    const min = Math.round(seg / 60);
    if (min < 60) return min <= 1 ? "há 1 min" : `há ${min} min`;
    const horas = Math.round(min / 60);
    if (horas < 24) return horas === 1 ? "há 1 hora" : `há ${horas} horas`;
    const dias = Math.round(horas / 24);
    if (dias < 30) return dias === 1 ? "há 1 dia" : `há ${dias} dias`;
    const meses = Math.round(dias / 30);
    if (meses < 12) return meses === 1 ? "há 1 mês" : `há ${meses} meses`;
    const anos = Math.round(dias / 365);
    return anos <= 1 ? "há 1 ano" : `há ${anos} anos`;
  }

  function diaComentario(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }

  function comentarioMeu(c) {
    const eu = usuario().trim().toLowerCase();
    if (!eu) return false;
    return String(c.usuario || "").trim().toLowerCase() === eu
      || String(c.autor || "").trim().toLowerCase() === eu;
  }

  function renderComentarios() {
    const box = document.getElementById("listaComentarios");
    const trava = document.getElementById("comentarioTrava");
    const bloco = document.getElementById("blocoComentario");
    const titulo = document.getElementById("comentarioTitulo");
    const projeto = projetos.find((p) => Number(p.id) === Number(editandoId));
    const lista = projeto && Array.isArray(projeto.comentarios) ? projeto.comentarios : [];
    const salvo = !!editandoId;
    if (trava) trava.hidden = salvo;
    if (bloco) bloco.hidden = !salvo;
    if (titulo) titulo.textContent = lista.length ? `Comentários (${lista.length})` : "Comentários";
    if (!box) return;
    if (!lista.length) {
      box.innerHTML = `<p class="acao-vazia">${salvo ? "Nenhum comentário ainda." : "Salve o projeto para comentar."}</p>`;
      return;
    }
    let dia = "";
    box.innerHTML = lista.map((c) => {
      const rotulo = diaComentario(c.criadoEm);
      const quebra = rotulo && rotulo !== dia ? `<div class="com-dia"><span>${escapeHtml(rotulo)}</span></div>` : "";
      dia = rotulo || dia;
      const nome = c.autor || c.usuario || "Usuário";
      const inicial = escapeHtml(String(nome).trim().charAt(0).toUpperCase() || "?");
      const login = c.usuario && c.usuario.toLowerCase() !== String(nome).toLowerCase()
        ? `<span class="com-login">@${escapeHtml(c.usuario)}</span>` : "";
      const apagar = comentarioMeu(c)
        ? `<button type="button" data-comentario-apagar="${c.id}" aria-label="Apagar comentário">Apagar</button>` : "";
      return `
        ${quebra}
        <article class="com-item">
          <span class="com-avatar" aria-hidden="true">${inicial}</span>
          <div class="com-corpo">
            <div class="com-topo">
              <strong>${escapeHtml(nome)}</strong>
              ${login}
              <time datetime="${escapeHtml(c.criadoEm || "")}">${escapeHtml(tempoRelativo(c.criadoEm))}</time>
              ${apagar}
            </div>
            <p>${escapeHtml(c.texto)}</p>
          </div>
        </article>`;
    }).join("");
    box.scrollTop = box.scrollHeight;
  }

  async function enviarComentario() {
    if (!editandoId) {
      alert("Salve o projeto antes de comentar.");
      return;
    }
    const campo = document.getElementById("campoComentario");
    const texto = campo.value.trim();
    if (!texto) {
      campo.focus();
      return;
    }
    const btn = document.getElementById("btnComentar");
    btn.disabled = true;
    try {
      const data = await api("POST", "comentar", { body: { id: editandoId, texto } });
      const projeto = projetos.find((p) => Number(p.id) === Number(editandoId));
      if (projeto) projeto.comentarios = data.comentarios || [];
      campo.value = "";
      renderComentarios();
      render();
    } finally {
      btn.disabled = false;
    }
  }

  async function apagarComentario(id) {
    if (!editandoId || !confirm("Apagar este comentário?")) return;
    const data = await api("POST", "excluirComentario", { body: { id: editandoId, comentarioId: id } });
    const projeto = projetos.find((p) => Number(p.id) === Number(editandoId));
    if (projeto) projeto.comentarios = data.comentarios || [];
    renderComentarios();
    render();
  }

  function textoTamanho(n) {
    const bytes = Number(n) || 0;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    const mb = (bytes / (1024 * 1024)).toFixed(1).replace(".", ",");
    return `${mb} MB`;
  }

  function soltarThumbs(manter) {
    for (const [id, url] of thumbs) {
      if (manter && manter.has(id)) continue;
      URL.revokeObjectURL(url);
      thumbs.delete(id);
    }
  }

  function entregaveisAtuais() {
    const p = projetos.find((x) => Number(x.id) === Number(editandoId));
    return p && Array.isArray(p.entregaveis) ? p.entregaveis : [];
  }

  function aplicarEntregaveis(lista) {
    const p = projetos.find((x) => Number(x.id) === Number(editandoId));
    if (p) p.entregaveis = lista;
    render();
    renderEntregaveis();
  }

  async function obterEntregavel(item) {
    return window.GestaoDB.baixarEntregavel(item);
  }

  async function abrirEntregavel(item) {
    if (item.tipo === "LINK") {
      let destino;
      try { destino = new URL(item.url); } catch (_) { destino = null; }
      if (!destino || (destino.protocol !== "https:" && destino.protocol !== "http:")) {
        throw new Error("Link inválido.");
      }
      const link = document.createElement("a");
      link.href = destino.href;
      link.target = "_blank";
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      return;
    }
    const blob = await obterEntregavel(item);
    const url = URL.createObjectURL(blob);
    const janela = window.open(url, "_blank", "noopener");
    if (!janela) {
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }

  async function baixarEntregavel(item) {
    const blob = await obterEntregavel(item);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = item.nome || (item.tipo === "PDF" ? "entregavel.pdf" : "foto");
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function carregarThumb(item, geracao) {
    if (thumbs.has(item.id)) return;
    try {
      const blob = await obterEntregavel(item);
      if (geracao !== geracaoEnt) return;
      const url = URL.createObjectURL(blob);
      const img = document.querySelector(`#listaEntregaveis img[data-id="${item.id}"]`);
      if (!img) {
        URL.revokeObjectURL(url);
        return;
      }
      thumbs.set(item.id, url);
      img.src = url;
    } catch (_) { /* Abrir continua disponível */ }
  }

  function botaoEnt(classe, rotulo, aoClicar, confirmar) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = classe;
    botao.textContent = rotulo;
    botao.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (confirmar && !window.confirm(confirmar)) return;
      Promise.resolve()
        .then(aoClicar)
        .catch((err) => alert((err && err.message) || "Não foi possível concluir."));
    });
    return botao;
  }

  function renderEntregaveis() {
    const geracao = ++geracaoEnt;
    const box = document.getElementById("listaEntregaveis");
    const trava = document.getElementById("entregavelTrava");
    const add = document.getElementById("btnAddEntregavel");
    const aba = document.getElementById("tabModalEntregaveis");
    const lista = entregaveisAtuais();
    const salvo = !!editandoId;
    if (trava) trava.hidden = salvo;
    if (add) add.disabled = !salvo;
    const campoLink = document.getElementById("campoLinkEnt");
    const btnLink = document.getElementById("btnAddLink");
    if (campoLink) campoLink.disabled = !salvo;
    if (btnLink) btnLink.disabled = !salvo;
    if (aba) aba.textContent = lista.length ? `Entregáveis (${lista.length})` : "Entregáveis";
    soltarThumbs(new Set(lista.map((item) => item.id)));
    box.replaceChildren();
    if (!lista.length) {
      const vazio = document.createElement("p");
      vazio.className = "ent-vazio";
      vazio.textContent = salvo ? "Nenhuma foto ou PDF ainda." : "Salve o projeto para anexar o material final.";
      box.appendChild(vazio);
      return;
    }
    const grade = document.createElement("div");
    grade.className = "ent-grade";
    lista.forEach((item) => {
      const card = document.createElement("article");
      card.className = "ent-card";
      if (item.tipo === "IMAGEM") {
        const img = document.createElement("img");
        img.alt = item.nome || "Foto";
        img.dataset.id = String(item.id);
        if (thumbs.has(item.id)) img.src = thumbs.get(item.id);
        card.appendChild(img);
        carregarThumb(item, geracao);
      } else if (item.tipo === "LINK") {
        const ico = document.createElement("div");
        ico.className = "ent-linkico";
        ico.innerHTML = '<i class="fa-solid fa-link"></i>';
        card.appendChild(ico);
      } else {
        const ico = document.createElement("div");
        ico.className = "ent-pdf";
        ico.innerHTML = '<i class="fa-solid fa-file-pdf"></i>';
        card.appendChild(ico);
      }
      const nome = document.createElement("div");
      nome.className = "ent-nome";
      nome.textContent = item.nome || (item.tipo === "LINK" ? "Link" : item.tipo === "PDF" ? "PDF" : "Foto");
      nome.title = item.url || nome.textContent;
      const meta = document.createElement("div");
      meta.className = "ent-meta";
      meta.textContent = item.tipo === "LINK" ? "Link" : textoTamanho(item.tamanho);
      const acoes = document.createElement("div");
      acoes.className = "ent-botoes";
      acoes.appendChild(botaoEnt("ent-btn", "Abrir", () => abrirEntregavel(item)));
      if (item.tipo !== "LINK") acoes.appendChild(botaoEnt("ent-btn", "Baixar", () => baixarEntregavel(item)));
      const remover = botaoEnt("ent-ico", "", () => removerEntregavel(item), "Remover este entregável?");
      const icone = document.createElement("i");
      icone.className = "fa-solid fa-trash";
      icone.setAttribute("aria-hidden", "true");
      remover.appendChild(icone);
      remover.setAttribute("aria-label", "Remover entregável");
      remover.title = "Remover";
      acoes.appendChild(remover);
      card.append(nome, meta, acoes);
      grade.appendChild(card);
    });
    box.appendChild(grade);
  }

  function lerDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
      reader.readAsDataURL(file);
    });
  }

  async function enviarEntregaveis(files) {
    if (!editandoId) {
      alert("Salve o projeto antes de anexar fotos ou PDFs.");
      return;
    }
    const lista = [...files];
    if (!lista.length) return;
    for (const file of lista) {
      const nome = file.name || "Arquivo";
      if (!file.size) throw new Error(`"${nome}" está vazio.`);
      if (file.size > 3 * 1024 * 1024) {
        const ehPdf = /\.pdf$/i.test(nome) || file.type === "application/pdf";
        if (ehPdf) {
          throw new Error(`"${nome}" passa de 3 MB. PDF desse tamanho não entra como arquivo. Cole o link do OneDrive ou do SharePoint no campo abaixo.`);
        }
        throw new Error(`"${nome}" passa de 3 MB.`);
      }
    }
    const add = document.getElementById("btnAddEntregavel");
    add.disabled = true;
    try {
      for (const file of lista) {
        const data = await lerDataUrl(file);
        const resp = await api("POST", "entregavel", {
          body: { id: editandoId, nome: file.name, mime: file.type || "", data },
        });
        aplicarEntregaveis(resp.entregaveis || []);
      }
    } finally {
      add.disabled = !editandoId;
    }
  }

  async function enviarLink() {
    if (!editandoId) {
      alert("Salve o projeto antes de anexar fotos ou PDFs.");
      return;
    }
    const campo = document.getElementById("campoLinkEnt");
    const url = campo.value.trim();
    if (!url) {
      alert("Cole o link do PDF.");
      campo.focus();
      return;
    }
    const btn = document.getElementById("btnAddLink");
    btn.disabled = true;
    try {
      const resp = await api("POST", "entregavelLink", { body: { id: editandoId, url } });
      campo.value = "";
      aplicarEntregaveis(resp.entregaveis || []);
    } finally {
      btn.disabled = !editandoId;
    }
  }

  async function removerEntregavel(item) {
    if (!editandoId) {
      alert("Salve o projeto antes de remover um entregável.");
      return;
    }
    const entregavelId = Number(item && item.id);
    if (!entregavelId) throw new Error("Informe o entregável.");
    const anterior = entregaveisAtuais().slice();
    aplicarEntregaveis(anterior.filter((e) => Number(e.id) !== entregavelId));
    try {
      const resp = await api("POST", "excluirEntregavel", {
        body: { id: editandoId, entregavelId },
      });
      const lista = (resp.entregaveis || []).filter((e) => Number(e.id) !== entregavelId);
      aplicarEntregaveis(lista);
    } catch (err) {
      aplicarEntregaveis(anterior);
      throw err;
    }
  }

  async function mudarStatus(id, status) {
    const p = projetos.find((x) => Number(x.id) === Number(id));
    if (!p || p.status === status) return;
    const anterior = { status: p.status, ordem: p.ordem };
    const ordem = projetos
      .filter((x) => x.status === status)
      .reduce((m, x) => Math.max(m, Number(x.ordem) || 0), -1) + 1;
    p.status = status;
    p.ordem = ordem;
    if (status === "CONCLUIDO") mesesAbertos.add(chaveMes(p));
    render();
    try {
      await api("POST", "mover", { body: { itens: [{ id: p.id, status, ordem }] } });
    } catch (err) {
      p.status = anterior.status;
      p.ordem = anterior.ordem;
      render();
      alert(err.message);
    }
  }

  function cardApos(lista, y) {
    const cards = [...lista.querySelectorAll(".kb-card:not(.dragging)")];
    for (const card of cards) {
      const box = card.getBoundingClientRect();
      if (y < box.top + box.height / 2) return card;
    }
    return null;
  }

  function lerQuadro() {
    const out = [];
    board.querySelectorAll(".kb-col").forEach((col) => {
      const status = col.dataset.col;
      let ordemProjeto = 0;
      col.querySelectorAll(".kb-card").forEach((card) => {
        const kind = card.dataset.kind || "projeto";
        out.push({
          kind,
          id: Number(card.dataset.id),
          status,
          ordem: kind === "projeto" ? ordemProjeto++ : 0,
        });
      });
    });
    return out;
  }

  async function persistirOrdem(layout) {
    if (filtroLigado()) {
      render();
      return;
    }
    const mudou = [];
    const mudouAcao = [];
    for (const item of layout) {
      if (item.kind === "acao") {
        const sit = situacaoDaColuna(item.status);
        const achado = acharAcao(item.id);
        if (!sit || !achado) continue;
        if (achado.projeto.status === "PAUSADO" || achado.projeto.status === "CANCELADO") continue;
        if (situacaoDe(achado.acao) !== sit) mudouAcao.push({ acao: achado.acao, situacao: sit });
        continue;
      }
      const p = projetos.find((x) => Number(x.id) === item.id);
      if (!p) continue;
      if (p.status !== item.status || Number(p.ordem) !== item.ordem) mudou.push(item);
    }
    if (!mudou.length && !mudouAcao.length) {
      render();
      return;
    }
    const antes = projetos.map((p) => ({
      ...p,
      acoes: (p.acoes || []).map((a) => ({ ...a })),
    }));
    for (const item of mudouAcao) {
      item.acao.situacao = item.situacao;
      item.acao.feito = item.situacao === "finalizada";
    }
    for (const item of mudou) {
      const p = projetos.find((x) => Number(x.id) === item.id);
      if (!p) continue;
      p.status = item.status;
      p.ordem = item.ordem;
    }
    const mexeConcluido = mudou.some((item) => item.status === "CONCLUIDO")
      || mudouAcao.some((item) => item.situacao === "finalizada");
    if (mexeConcluido) {
      for (const item of mudou) {
        if (item.status !== "CONCLUIDO") continue;
        const p = projetos.find((x) => Number(x.id) === item.id);
        if (p) mesesAbertos.add(chaveMes(p));
      }
      for (const item of mudouAcao) {
        if (item.situacao !== "finalizada") continue;
        const achado = acharAcao(item.acao.id);
        if (achado) mesesAbertos.add(chaveMes(achado.projeto));
      }
    }
    render();
    try {
      if (mudou.length) await api("POST", "mover", { body: { itens: mudou } });
      for (const item of mudouAcao) {
        await api("POST", "marcar", { body: { id: item.acao.id, situacao: item.situacao } });
      }
    } catch (err) {
      projetos = antes;
      render();
      alert(err.message);
    }
  }

  document.querySelectorAll(".req-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".req-tab").forEach((t) => t.classList.toggle("active", t === tab));
      document.getElementById("panelKanban").classList.toggle("active", tab.dataset.tab === "kanban");
      document.getElementById("panelLista").classList.toggle("active", tab.dataset.tab === "lista");
      document.getElementById("panelCrono").classList.toggle("active", tab.dataset.tab === "crono");
      document.getElementById("panelClientes").classList.toggle("active", tab.dataset.tab === "clientes");
      if (tab.dataset.tab === "clientes" && window.GestaoClientes) window.GestaoClientes.render();
    });
  });

  document.getElementById("btnNovo").addEventListener("click", () => abrirModal(null));
  document.getElementById("btnAddRegistro").addEventListener("click", () => {
    if (registrosEdit.length >= 80) {
      alert("No máximo 80 registros.");
      return;
    }
    lerRegistrosForm();
    registrosEdit.push({ data: hojeIso(), etapa: "pesquisa", rotulo: "", titulo: "", texto: "", cor: "" });
    renderRegistrosEditor();
    const foco = document.querySelector(`#listaRegistros [data-reg-titulo="${registrosEdit.length - 1}"]`);
    if (foco) foco.focus();
  });
  document.getElementById("listaRegistros").addEventListener("input", () => lerRegistrosForm());
  document.getElementById("listaRegistros").addEventListener("change", async (e) => {
    if (!e.target.matches("[data-reg-etapa]")) return;
    const i = Number(e.target.dataset.regEtapa);
    if (e.target.value === "__nova__") {
      const nome = window.prompt("Nome da etapa desta conta");
      if (nome && registrosEdit[i]) {
        try {
          const criada = await criarEtapa(nome);
          if (criada) {
            registrosEdit[i].etapa = "outro";
            registrosEdit[i].rotulo = criada.nome;
            registrosEdit[i].cor = criada.cor;
          }
        } catch (err) {
          alert(err.message);
        }
      }
      renderRegistrosEditor();
      return;
    }
    lerRegistrosForm();
    if (registrosEdit[i] && registrosEdit[i].etapa === "outro" && !registrosEdit[i].cor) {
      registrosEdit[i].cor = "#607d8b";
    }
    renderRegistrosEditor();
  });
  document.getElementById("listaRegistros").addEventListener("click", (e) => {
    const cor = e.target.closest("[data-cor]");
    const remover = e.target.closest("[data-reg-remover]");
    if (!cor && !remover) return;
    lerRegistrosForm();
    if (cor) {
      const i = Number(cor.dataset.regCor);
      if (registrosEdit[i]) registrosEdit[i].cor = cor.dataset.cor;
    } else {
      registrosEdit.splice(Number(remover.dataset.regRemover), 1);
    }
    renderRegistrosEditor();
  });
  document.getElementById("cronoMes").addEventListener("change", () => renderCrono());
  document.getElementById("btnCronoPrint").addEventListener("click", () => {
    document.body.classList.add("imprimindo-crono");
    const limpar = () => {
      document.body.classList.remove("imprimindo-crono");
      window.removeEventListener("afterprint", limpar);
    };
    window.addEventListener("afterprint", limpar);
    window.print();
  });
  document.getElementById("btnAddAcao").addEventListener("click", () => inserirAcao(acoesEdit.length - 1));
  document.getElementById("campoResp").addEventListener("input", () => sincronizarResponsavel(false));
  document.getElementById("campoResp").addEventListener("change", () => sincronizarResponsavel(true));
  document.getElementById("campoResp").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    sincronizarResponsavel(true);
  });
  document.getElementById("btnAddTag").addEventListener("click", async () => {
    if (!editandoId) {
      alert("Salve o projeto antes de marcar uma tag.");
      return;
    }
    const campo = document.getElementById("campoTag");
    const nome = campo.value.trim();
    if (!nome) {
      alert("Escreva o nome da tag.");
      return;
    }
    const existe = minhasTags.find((t) => t.nome.toLowerCase() === nome.toLowerCase());
    if (existe) {
      campo.value = "";
      try { await alternarTag(existe); } catch (err) { alert(err.message); }
      return;
    }
    if (minhasTags.length >= 40) {
      alert("No máximo 40 tags na sua conta.");
      return;
    }
    const cores = ["#5c6bc0", "#00897b", "#ef6c00", "#8e24aa", "#c62828", "#2e7d32", "#0277bd", "#6d4c41"];
    try {
      const tag = await window.GestaoDB.criarTag(nome, cores[minhasTags.length % cores.length]);
      minhasTags.push(tag);
      minhasTags.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      renderFiltroTags();
      campo.value = "";
      await alternarTag(tag);
    } catch (err) {
      alert(err.message);
    }
  });
  document.getElementById("listaTagsProjeto").addEventListener("click", async (e) => {
    const apagar = e.target.closest("[data-tag-apagar]");
    if (apagar) {
      e.stopPropagation();
      const tag = minhasTags.find((t) => String(t.id) === apagar.dataset.tagApagar);
      if (!tag) return;
      if (!window.confirm(`Apagar a tag ${tag.nome}? Ela sai de todos os seus projetos.`)) return;
      try {
        await window.GestaoDB.apagarTag(tag.id);
        minhasTags = minhasTags.filter((t) => Number(t.id) !== Number(tag.id));
        projetos.forEach((p) => { p.tags = (p.tags || []).filter((t) => Number(t.id) !== Number(tag.id)); });
        renderFiltroTags();
        renderTagsProjeto();
        render();
      } catch (err) {
        alert(err.message);
      }
      return;
    }
    const botao = e.target.closest("[data-tag]");
    if (!botao) return;
    const tag = minhasTags.find((t) => String(t.id) === botao.dataset.tag);
    if (!tag) return;
    try { await alternarTag(tag); } catch (err) { alert(err.message); }
  });
  document.getElementById("btnConvidar").addEventListener("click", async () => {
    if (!editandoId) {
      alert("Salve o projeto antes de convidar.");
      return;
    }
    const campo = document.getElementById("campoConvite");
    const email = campo.value.trim();
    if (!email) {
      alert("Informe o e-mail.");
      return;
    }
    try {
      const convite = await window.GestaoDB.convidar(editandoId, email);
      campo.value = "";
      await carregarConvites();
      if (convite && convite.token) await copiarTexto(linkConvite(convite.token));
      alert(convite && convite.cadastrado
        ? "Convite feito. O projeto já aparece no quadro dessa conta. O link também foi copiado."
        : "Link copiado. Envie para a pessoa se cadastrar com esse e-mail.");
    } catch (err) {
      alert(err.message);
    }
  });
  document.getElementById("listaConvites").addEventListener("click", async (e) => {
    const copiar = e.target.closest("[data-convite-copiar]");
    const revogar = e.target.closest("[data-convite-revogar]");
    if (copiar) {
      await copiarTexto(linkConvite(copiar.dataset.conviteCopiar));
      return;
    }
    if (!revogar) return;
    try {
      await window.GestaoDB.revogarConvite(revogar.dataset.conviteRevogar);
      await carregarConvites();
    } catch (err) {
      alert(err.message);
    }
  });
  document.getElementById("btnAddEquipe").addEventListener("click", adicionarPessoa);
  document.getElementById("campoEquipe").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    adicionarPessoa();
  });
  document.getElementById("campoEquipe").addEventListener("change", () => {
    const pessoa = resolverPessoa(document.getElementById("campoEquipe").value);
    if (pessoa && pessoa.usuario) adicionarPessoa();
  });
  document.getElementById("listaEquipe").addEventListener("click", (e) => {
    const botao = e.target.closest("[data-equipe-remover]");
    if (!botao) return;
    equipeEdit.splice(Number(botao.dataset.equipeRemover), 1);
    renderEquipe();
  });
  document.getElementById("selComecar").addEventListener("change", (e) => {
    const id = e.target.value;
    if (!id) {
      abrirModal(null);
      return;
    }
    const modelo = modelos.find((m) => String(m.id) === String(id));
    if (modelo) preencherDoModelo(modelo);
  });
  document.getElementById("listaAcoes").addEventListener("input", (e) => {
    const texto = e.target.closest("[data-texto]");
    if (!texto) return;
    const i = Number(texto.dataset.texto);
    if (acoesEdit[i]) acoesEdit[i].texto = texto.value;
  });
  document.getElementById("listaAcoes").addEventListener("focusout", (e) => {
    const resp = e.target.closest("[data-resp]");
    if (!resp) return;
    normalizarRespAcao(Number(resp.dataset.resp));
  });
  document.getElementById("listaAcoes").addEventListener("change", async (e) => {
    const resp = e.target.closest("[data-resp]");
    if (resp) {
      normalizarRespAcao(Number(resp.dataset.resp));
      return;
    }
    const termo = e.target.closest("[data-termo]");
    if (termo) {
      const i = Number(termo.dataset.termo);
      const acao = acoesEdit[i];
      const input = document.querySelector(`#listaAcoes [data-texto="${i}"]`);
      if (!acao || !input) return;
      if (termo.value === "__nova__") {
        const nome = window.prompt("Nome da etapa desta conta");
        if (nome) {
          try {
            const criada = await criarEtapa(nome);
            if (criada) acao.texto = criada.nome;
          } catch (err) {
            alert(err.message);
          }
        }
        renderAcoesEditor();
        return;
      }
      if (termo.value.indexOf("c:") === 0) {
        const minha = minhasEtapas.find((item) => `c:${item.id}` === termo.value);
        if (minha) {
          acao.texto = minha.nome;
          input.value = minha.nome;
          input.readOnly = true;
        }
        return;
      }
      const etapa = etapasAcao().find((item) => item.id === termo.value);
      if (etapa && etapa.id !== "outro") {
        acao.texto = etapa.nome;
        input.value = etapa.nome;
        input.readOnly = true;
        return;
      }
      input.readOnly = false;
      if (etapa && etapa.id === "outro" && termoIdDoTexto(input.value)) {
        input.value = "";
        acao.texto = "";
      }
      input.focus();
      return;
    }
    const sit = e.target.closest("[data-situacao]");
    if (!sit) return;
    const i = Number(sit.dataset.situacao);
    if (!acoesEdit[i]) return;
    acoesEdit[i].situacao = situacaoDe({ situacao: sit.value });
    acoesEdit[i].feito = acoesEdit[i].situacao === "finalizada";
    sit.className = `acao-situacao ${acoesEdit[i].situacao}`;
  });
  document.getElementById("listaAcoes").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.matches("[data-texto]")) return;
    e.preventDefault();
    inserirAcao(Number(e.target.dataset.texto));
  });
  document.getElementById("listaAcoes").addEventListener("click", (e) => {
    const descer = e.target.closest("[data-descer]");
    const subir = e.target.closest("[data-subir]");
    const remover = e.target.closest("[data-remover]");
    const duplicar = e.target.closest("[data-duplicar]");
    const prioridade = e.target.closest("[data-prioridade]");
    const atraso = e.target.closest("[data-atraso]");
    if (!descer && !subir && !remover && !duplicar && !prioridade && !atraso) return;
    acoesEdit.forEach((_, i) => lerCamposAcao(i));
    if (prioridade) {
      const i = Number(prioridade.dataset.prioridade);
      if (acoesEdit[i]) acoesEdit[i].prioridadeAlta = !acoesEdit[i].prioridadeAlta;
    } else if (atraso) {
      const i = Number(atraso.dataset.atraso);
      if (acoesEdit[i]) acoesEdit[i].atrasado = !acoesEdit[i].atrasado;
    } else if (descer) {
      const i = Number(descer.dataset.descer);
      const prev = acoesEdit[i - 1] ? acoesEdit[i - 1].nivel : 1;
      const teto = Math.min(3, prev + 1);
      if (i > 0 && acoesEdit[i] && acoesEdit[i].nivel < teto) acoesEdit[i].nivel += 1;
    } else if (subir) {
      const i = Number(subir.dataset.subir);
      if (acoesEdit[i] && acoesEdit[i].nivel > 1) acoesEdit[i].nivel -= 1;
      ajustarNiveis(acoesEdit);
    } else if (duplicar) {
      if (acoesEdit.length >= 40) {
        alert("No máximo 40 ações.");
        return;
      }
      const i = Number(duplicar.dataset.duplicar);
      const origem = acoesEdit[i];
      if (!origem) return;
      acoesEdit.splice(i + 1, 0, {
        texto: origem.texto,
        nivel: origem.nivel,
        situacao: "nao_iniciada",
        feito: false,
        prioridadeAlta: !!origem.prioridadeAlta,
        atrasado: !!origem.atrasado,
        responsavel: origem.responsavel || "",
        responsavelUsuario: origem.responsavelUsuario || "",
        conta: !!origem.conta,
        base: origem.base || "",
      });
      ajustarNiveis(acoesEdit);
    } else if (remover) {
      acoesEdit.splice(Number(remover.dataset.remover), 1);
      ajustarNiveis(acoesEdit);
    }
    renderAcoesEditor();
  });
  document.getElementById("btnCancelar").addEventListener("click", fecharModal);
  document.getElementById("btnFecharProjeto").addEventListener("click", fecharModal);
  document.getElementById("campoNome").addEventListener("input", sincronizarTituloNome);
  document.getElementById("campoNome").addEventListener("blur", () => fecharEdicaoNome(false));
  document.getElementById("campoNome").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    fecharEdicaoNome(false);
  });
  document.getElementById("btnEditarNome").addEventListener("click", abrirEdicaoNome);
  document.getElementById("modalTitulo").addEventListener("click", abrirEdicaoNome);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) fecharModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) fecharModal();
  });

  document.querySelectorAll("[data-modal-tab]").forEach((botao) => {
    botao.addEventListener("click", () => abaModal(botao.dataset.modalTab));
  });
  document.getElementById("btnAddEntregavel").addEventListener("click", () => {
    if (!editandoId) {
      alert("Salve o projeto antes de anexar fotos ou PDFs.");
      return;
    }
    const input = document.getElementById("fileEntregavel");
    input.value = "";
    input.click();
  });
  document.getElementById("fileEntregavel").addEventListener("change", (e) => {
    enviarEntregaveis(e.target.files || []).catch((err) => alert(err.message));
  });
  document.getElementById("btnAddLink").addEventListener("click", () => {
    enviarLink().catch((err) => alert(err.message));
  });
  document.getElementById("btnComentar").addEventListener("click", () => {
    enviarComentario().catch((err) => alert(err.message));
  });
  document.getElementById("campoComentario").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      enviarComentario().catch((err) => alert(err.message));
    }
  });
  document.getElementById("listaComentarios").addEventListener("click", (e) => {
    const botao = e.target.closest("[data-comentario-apagar]");
    if (!botao) return;
    apagarComentario(Number(botao.dataset.comentarioApagar)).catch((err) => alert(err.message));
  });
  document.getElementById("campoLinkEnt").addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      enviarLink().catch((err) => alert(err.message));
    }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nome = document.getElementById("campoNome").value.trim();
    if (!nome) {
      abaModal("projeto");
      alert("Informe o nome do projeto.");
      abrirEdicaoNome();
      return;
    }
    const inicio = document.getElementById("campoInicio").value;
    const fim = document.getElementById("campoFim").value;
    if (inicio && fim && inicio > fim) {
      alert("A data de início é maior que a de fim.");
      return;
    }
    const btn = document.getElementById("btnSalvar");
    btn.disabled = true;
    sincronizarResponsavel(true);
    if (document.getElementById("campoEquipe").value.trim()) adicionarPessoa(true);
    acoesEdit.forEach((_, i) => lerCamposAcao(i));
    lerRegistrosForm();
    const body = {
      id: editandoId || undefined,
      nome: document.getElementById("campoNome").value,
      descricao: document.getElementById("campoDesc").value,
      responsavel: document.getElementById("campoResp").value,
      responsavelUsuario,
      equipe: equipeEdit.map((e) => ({ nome: e.nome, usuario: e.usuario || "" })),
      cadastro: document.getElementById("campoCadastro").value,
      inicio,
      fim,
      status: document.getElementById("campoStatus").value,
      prioridadeAlta: document.getElementById("campoPrioridade").checked,
      modelo: document.getElementById("campoModelo").checked,
      acoes: acoesEdit
        .map((a) => ({
          id: a.id || undefined,
          texto: a.texto,
          nivel: a.nivel,
          situacao: situacaoDe(a),
          feito: situacaoDe(a) === "finalizada",
          prioridadeAlta: !!a.prioridadeAlta,
          atrasado: !!a.atrasado,
          responsavel: a.responsavel || "",
          responsavelUsuario: a.responsavelUsuario || "",
        }))
        .filter((a) => String(a.texto || "").trim()),
      registros: registrosEdit
        .filter((r) => String(r.titulo || "").trim() || String(r.texto || "").trim())
        .map((r) => ({
          id: r.id || undefined,
          data: r.data,
          etapa: r.etapa || "pesquisa",
          rotulo: r.rotulo,
          titulo: r.titulo,
          texto: r.texto,
          cor: r.cor,
        })),
    };
    if (!editandoId && clienteNovoId) body.clienteId = clienteNovoId;
    try {
      const data = await api("POST", "salvar", { body });
      if (Array.isArray(data.templates)) modelos = data.templates;
      const salvo = data.projeto;
      if (!Array.isArray(salvo.comentarios)) {
        const anterior = projetos.find((p) => Number(p.id) === Number(salvo.id));
        salvo.comentarios = anterior && anterior.comentarios ? anterior.comentarios : [];
      }
      const idx = projetos.findIndex((p) => Number(p.id) === Number(salvo.id));
      if (idx >= 0) projetos[idx] = salvo;
      else projetos.push(salvo);
      if (salvo.status === "CONCLUIDO") mesesAbertos.add(chaveMes(salvo));
      fecharModal();
      render();
      if (window.GestaoClientes) window.GestaoClientes.render();
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false;
    }
  });

  btnExcluir.addEventListener("click", async () => {
    const p = projetos.find((x) => Number(x.id) === Number(editandoId));
    if (!p) return;
    if (!confirm(`Excluir o projeto "${p.nome}", as ações, os registros da cronologia, os entregáveis, os comentários e o modelo ligado a ele? Não dá para desfazer.`)) return;
    btnExcluir.disabled = true;
    try {
      const data = await api("DELETE", "projeto", { query: { id: String(p.id) } });
      projetos = projetos.filter((x) => Number(x.id) !== Number(p.id));
      if (Array.isArray(data.templates)) modelos = data.templates;
      else modelos = modelos.filter((m) => Number(m.projetoId) !== Number(p.id));
      fecharModal();
      render();
    } catch (err) {
      alert(err.message);
    } finally {
      btnExcluir.disabled = false;
    }
  });

  async function marcarAcao(id, situacao) {
    const proxima = situacaoDe({ situacao });
    let achou = null;
    for (const p of projetos) {
      const a = (p.acoes || []).find((x) => Number(x.id) === Number(id));
      if (a) {
        achou = a;
        break;
      }
    }
    if (!achou || situacaoDe(achou) === proxima) return;
    const anterior = situacaoDe(achou);
    achou.situacao = proxima;
    achou.feito = proxima === "finalizada";
    render();
    try {
      await api("POST", "marcar", { body: { id, situacao: proxima } });
    } catch (err) {
      achou.situacao = anterior;
      achou.feito = anterior === "finalizada";
      render();
      alert(err.message);
    }
  }

  document.body.addEventListener("change", async (e) => {
    const box = e.target.closest("select[data-acao]");
    if (box && !box.closest("#formProjeto")) {
      await marcarAcao(Number(box.dataset.acao), box.value);
      return;
    }
    const sel = e.target.closest(".status-sel");
    if (!sel || !sel.dataset.id || sel.closest("#formProjeto")) return;
    await mudarStatus(Number(sel.dataset.id), sel.value);
  });

  function destacarAcao(id) {
    const row = document.querySelector(`#listaAcoes [data-acao-id="${id}"]`);
    if (!row) return;
    row.classList.add("acao-foco");
    row.scrollIntoView({ block: "center" });
  }

  document.body.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-edit]");
    if (!btn) return;
    const p = projetos.find((x) => Number(x.id) === Number(btn.dataset.edit));
    if (!p) return;
    abrirModal(p);
    const foco = Number(btn.dataset.acaoFoco);
    if (foco) requestAnimationFrame(() => destacarAcao(foco));
  });

  busca.addEventListener("input", () => {
    render();
    if (window.GestaoClientes) window.GestaoClientes.render();
  });
  filtroStatus.addEventListener("change", () => render());
  if (filtroTag) filtroTag.addEventListener("change", () => render());

  const dicaAcao = document.createElement("div");
  dicaAcao.className = "nv-dica";
  dicaAcao.hidden = true;
  document.body.appendChild(dicaAcao);

  function esconderDicaAcao() {
    dicaAcao.hidden = true;
  }

  function mostrarDicaAcao(alvo) {
    const texto = alvo.dataset.cheio || "";
    if (!texto || alvo.scrollWidth <= alvo.clientWidth + 1) {
      esconderDicaAcao();
      return;
    }
    dicaAcao.textContent = texto;
    dicaAcao.hidden = false;
    const box = alvo.getBoundingClientRect();
    const largura = Math.min(280, window.innerWidth - 16);
    let left = box.left;
    if (left + largura > window.innerWidth - 8) left = window.innerWidth - largura - 8;
    dicaAcao.style.width = `${largura}px`;
    dicaAcao.style.left = `${Math.max(8, left)}px`;
    let top = box.bottom + 4;
    dicaAcao.style.top = `${top}px`;
    const altura = dicaAcao.offsetHeight;
    if (top + altura > window.innerHeight - 8) {
      dicaAcao.style.top = `${Math.max(8, box.top - altura - 4)}px`;
    }
  }

  board.addEventListener("mouseover", (e) => {
    const alvo = e.target.closest(".nv-txt");
    if (!alvo || !board.contains(alvo)) {
      esconderDicaAcao();
      return;
    }
    mostrarDicaAcao(alvo);
  });
  board.addEventListener("mouseout", (e) => {
    const alvo = e.target.closest(".nv-txt");
    if (!alvo) return;
    esconderDicaAcao();
  });
  board.addEventListener("scroll", esconderDicaAcao, true);

  board.addEventListener("mousedown", (e) => {
    const card = e.target.closest(".kb-card");
    if (!card || card.dataset.trava === "1") return;
    const interativo = e.target.closest("button, a, input, select, textarea, label");
    if (interativo && !interativo.classList.contains("kb-handle")) card.draggable = false;
  });
  document.addEventListener("mouseup", () => {
    board.querySelectorAll(".kb-card:not([data-trava])").forEach((card) => {
      card.draggable = true;
    });
  });

  board.addEventListener("dragstart", (e) => {
    const card = e.target.closest(".kb-card");
    const interativo = e.target.closest("button, a, input, select, textarea, label");
    if (!card || filtroLigado() || card.dataset.trava === "1" || (interativo && !interativo.classList.contains("kb-handle"))) {
      e.preventDefault();
      return;
    }
    esconderDicaAcao();
    arrasteAtivo = true;
    dragKind = card.dataset.kind || "projeto";
    dragId = Number(card.dataset.id);
    card.classList.add("dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      try { e.dataTransfer.setData("text/plain", String(dragId)); } catch (_) { /* ignore */ }
      try { e.dataTransfer.setDragImage(card, 24, 24); } catch (_) { /* ignore */ }
    }
  });

  function abrirParaArraste(col) {
    board.querySelectorAll(".kb-col.recolhida").forEach((el) => {
      if (el === col) return;
      if (el.dataset.dragAberta === "1" && !colunasAbertas.has(el.dataset.col)) {
        el.classList.remove("aberta");
        delete el.dataset.dragAberta;
        const btn = el.querySelector("[data-toggle]");
        if (btn) btn.setAttribute("aria-expanded", "false");
      }
    });
    if (!col.classList.contains("recolhida") || col.classList.contains("aberta")) return;
    col.classList.add("aberta");
    col.dataset.dragAberta = "1";
    const btn = col.querySelector("[data-toggle]");
    if (btn) btn.setAttribute("aria-expanded", "true");
  }

  function garantirMes(col, chave) {
    const wrap = col.querySelector(":scope > .kb-cards");
    let mes = wrap.querySelector(`:scope > .kb-mes[data-mes="${CSS.escape(chave)}"]`);
    if (!mes) {
      mes = document.createElement("section");
      mes.className = "kb-mes";
      mes.dataset.mes = chave;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "kb-mes-head";
      btn.dataset.mesToggle = chave;
      btn.innerHTML = `<span class="kb-mes-titulo">${escapeHtml(rotuloMes(chave))}</span><span class="kb-head-side"><span class="kb-count">0</span><i class="fa-solid fa-chevron-down kb-chevron" aria-hidden="true"></i></span>`;
      const lista = document.createElement("div");
      lista.className = "kb-mes-cards";
      mes.append(btn, lista);
      const ancora = [...wrap.querySelectorAll(":scope > .kb-mes")].find((el) => mesAntes(chave, el.dataset.mes));
      if (ancora) wrap.insertBefore(mes, ancora);
      else wrap.appendChild(mes);
      const vazio = wrap.querySelector(":scope > .empty");
      if (vazio) vazio.remove();
    }
    mes.classList.add("aberta");
    const btn = mes.querySelector(".kb-mes-head");
    if (btn) {
      btn.setAttribute("aria-expanded", "true");
      btn.title = "Recolher";
    }
    return mes.querySelector(".kb-mes-cards");
  }

  function atualizarContagem(col) {
    const total = col.querySelectorAll(".kb-card").length;
    const badge = col.querySelector(":scope > .kb-col-head .kb-count");
    if (badge) badge.textContent = String(total);
    col.querySelectorAll(":scope > .kb-cards > .kb-mes").forEach((mes) => {
      const n = mes.querySelectorAll(".kb-card").length;
      const conta = mes.querySelector(".kb-count");
      if (conta) conta.textContent = String(n);
    });
  }

  board.addEventListener("click", (e) => {
    const mesBtn = e.target.closest("[data-mes-toggle]");
    if (mesBtn && board.contains(mesBtn)) {
      const mes = mesBtn.closest(".kb-mes");
      if (!mes) return;
      const chave = mes.dataset.mes;
      const aberta = mes.classList.toggle("aberta");
      if (aberta) mesesAbertos.add(chave);
      else mesesAbertos.delete(chave);
      mesBtn.setAttribute("aria-expanded", aberta ? "true" : "false");
      mesBtn.title = aberta ? "Recolher" : "Mostrar";
      return;
    }
    const toggle = e.target.closest("[data-toggle]");
    if (toggle && board.contains(toggle)) {
      const col = toggle.closest(".kb-col");
      if (!col) return;
      const aberta = col.classList.toggle("aberta");
      if (aberta) colunasAbertas.add(col.dataset.col);
      else colunasAbertas.delete(col.dataset.col);
      toggle.setAttribute("aria-expanded", aberta ? "true" : "false");
      toggle.title = aberta ? "Recolher" : "Mostrar";
      return;
    }
    if (ignorarCliqueCartao) return;
    if (e.target.closest("button, a, input, select, textarea, label")) return;
    const card = e.target.closest(".kb-card");
    if (!card || !board.contains(card)) return;
    const projeto = projetos.find((x) => Number(x.id) === Number(card.dataset.projeto || card.dataset.id));
    if (!projeto) return;
    abrirModal(projeto);
    if (card.dataset.kind === "acao") {
      const foco = Number(card.dataset.id);
      if (foco) requestAnimationFrame(() => destacarAcao(foco));
    }
  });

  board.addEventListener("dragover", (e) => {
    if (!dragId) return;
    const col = e.target.closest(".kb-col");
    if (!col) return;
    if (dragKind === "acao" && (col.dataset.col === "PAUSADO" || col.dataset.col === "CANCELADO")) {
      board.querySelectorAll(".kb-col.over").forEach((el) => el.classList.remove("over"));
      return;
    }
    e.preventDefault();
    board.querySelectorAll(".kb-col.over").forEach((el) => {
      if (el !== col) el.classList.remove("over");
    });
    col.classList.add("over");
    abrirParaArraste(col);
    const card = cardArraste();
    if (!card) return;
    const origem = card.closest(".kb-col");
    let lista;
    let posicionar = true;
    if (col.dataset.col === "CONCLUIDO") {
      const projeto = projetos.find((x) => Number(x.id) === Number(card.dataset.projeto));
      lista = garantirMes(col, chaveMes(projeto || {}));
      const mesCard = lista.closest(".kb-mes");
      const sobre = e.target.closest(".kb-mes");
      posicionar = !sobre || sobre === mesCard;
    } else {
      lista = col.querySelector(":scope > .kb-cards");
    }
    if (!lista) return;
    if (posicionar) {
      const apos = cardApos(lista, e.clientY);
      if (apos) lista.insertBefore(card, apos);
      else lista.appendChild(card);
    } else if (!lista.contains(card)) {
      lista.appendChild(card);
    }
    board.querySelectorAll(".kb-mes").forEach((mes) => {
      if (!mes.querySelector(".kb-card")) mes.remove();
    });
    atualizarContagem(col);
    if (origem && origem !== col) atualizarContagem(origem);
  });

  board.addEventListener("drop", (e) => {
    if (!dragId) return;
    e.preventDefault();
    salvandoArraste = true;
    const card = cardArraste();
    const dest = card && card.closest(".kb-col");
    if (dest && dest.classList.contains("recolhida")) {
      colunasAbertas.add(dest.dataset.col);
      delete dest.dataset.dragAberta;
    }
    const layout = lerQuadro();
    dragId = null;
    board.querySelectorAll(".dragging, .over").forEach((el) => el.classList.remove("dragging", "over"));
    persistirOrdem(layout).finally(() => { salvandoArraste = false; });
  });

  board.addEventListener("dragend", () => {
    board.querySelectorAll(".dragging, .over").forEach((el) => el.classList.remove("dragging", "over"));
    if (!salvandoArraste) renderKanban();
    if (arrasteAtivo) {
      ignorarCliqueCartao = true;
      setTimeout(() => { ignorarCliqueCartao = false; }, 80);
    }
    arrasteAtivo = false;
    dragId = null;
  });

  window.GestaoAbrirProjeto = (id) => {
    const p = projetos.find((x) => Number(x.id) === Number(id));
    if (p) abrirModal(p);
  };

  window.GestaoListarProjetos = () => projetos;

  window.GestaoDefinirClienteNoProjeto = (id, clienteId, clienteNome) => {
    const p = projetos.find((x) => Number(x.id) === Number(id));
    if (!p) return;
    p.clienteId = clienteId ? Number(clienteId) : null;
    p.clienteNome = clienteNome || "";
  };

  window.GestaoNovoProjetoDoCliente = (cliente) => {
    clienteNovoId = Number(cliente && cliente.id) || null;
    clienteNovoNome = (cliente && cliente.nome) || "";
    abrirModal(null);
  };

  try {
    const [data, mods, pessoas] = await Promise.all([
      api("GET", "listar"),
      api("GET", "templates").catch(() => ({ templates: [] })),
      api("GET", "usuarios").catch(() => ({ usuarios: [] })),
    ]);
    projetos = data.projetos || [];
    modelos = mods.templates || [];
    usuariosSgc = pessoas.usuarios || [];
    minhasEtapas = await window.GestaoDB.carregarEtapas();
    minhasTags = await window.GestaoDB.listarTags();
    renderFiltroTags();
    publicarEtapas();
    preencherUsuarios();
    render();
    const conviteAberto = Number(sessionStorage.getItem("gestaoConviteProjeto"));
    if (conviteAberto) sessionStorage.removeItem("gestaoConviteProjeto");
    const aberto = conviteAberto || Number(new URLSearchParams(location.search).get("projeto"));
    if (aberto) {
      const alvo = projetos.find((p) => Number(p.id) === aberto);
      if (alvo) abrirModal(alvo);
    }
    if (window.GestaoClientes) window.GestaoClientes.render();
  } catch (err) {
    tbody.innerHTML = `<tr><td class="empty" colspan="6">${escapeHtml(err.message)}</td></tr>`;
    board.innerHTML = `<p class="empty">${escapeHtml(err.message)}</p>`;
  }
});
