/* Controlador principal: menu lateral mobile, filtros recolhíveis, autenticação, espelho local e abas */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  let authMode = "login"; // 'login' | 'signup'
  let isPasswordRecoveryFlow = false;
  let lastIsMobile = global.innerWidth <= 768;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast ${type === "error" ? "toast-error" : type === "success" ? "toast-success" : ""}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function openDrawer() {
    document.getElementById("drawer-backdrop").classList.remove("hidden");
    document.getElementById("mobile-drawer").classList.remove("hidden");
  }

  function closeDrawer() {
    document.getElementById("drawer-backdrop").classList.add("hidden");
    document.getElementById("mobile-drawer").classList.add("hidden");
  }

  function updateHeaderModeUI() {
    const badge = document.getElementById("storage-status");
    const mobileDot = document.getElementById("mobile-status-dot");
    const drawerStatusText = document.getElementById("drawer-status-text");

    const btnMirror = document.getElementById("btn-mirror-local");
    const btnOpenFolder = document.getElementById("btn-open-folder");
    const btnSignout = document.getElementById("btn-signout");

    const drawerMirror = document.getElementById("drawer-btn-mirror");
    const drawerOpenFolder = document.getElementById("drawer-btn-open-folder");
    const drawerAccountSec = document.getElementById("drawer-account-section");

    const isCloud = CB.store.isCloudActive();
    const localMode = CB.csvStorage.getMode();
    const supportsDirPicker = CB.csvStorage.isDirectoryPickerSupported();

    btnMirror.classList.toggle("hidden", !isCloud);
    btnSignout.classList.toggle("hidden", !isCloud);
    btnOpenFolder.classList.toggle("hidden", isCloud);

    // No celular/navegadores sem File System Access API, oculta opções de pasta local no drawer
    drawerMirror.classList.toggle("hidden", !isCloud || !supportsDirPicker);
    drawerOpenFolder.classList.toggle("hidden", isCloud || !supportsDirPicker);
    drawerAccountSec.classList.toggle("hidden", !isCloud);

    let statusClass = "status-demo";
    let statusLabel = "Modo Demonstração / Offline";

    if (isCloud) {
      const user = CB.cloudStorage.getUser();
      const email = user ? user.email : "Nuvem";
      const hasMirror = CB.csvStorage.hasMirrorConnected();
      statusClass = "status-connected";
      statusLabel = hasMirror
        ? `Nuvem (${email}) + Espelho local ativo`
        : `Nuvem (${email})`;

      const mirrorText = hasMirror
        ? "🛡️ Atualizar Espelho data/"
        : "🛡️ Espelhar na pasta data/";
      btnMirror.textContent = mirrorText;
      drawerMirror.textContent = mirrorText;
    } else if (localMode === "connected") {
      statusClass = "status-connected";
      statusLabel = "Conectado à pasta data/ (modo local)";
    } else if (localMode === "readonly") {
      statusClass = "status-readonly";
      statusLabel = "Importado manualmente (use Exportar para salvar)";
    }

    badge.className = `status-badge ${statusClass}`;
    badge.textContent = statusLabel;

    mobileDot.className = `mobile-status-dot ${statusClass}`;
    mobileDot.title = statusLabel;

    drawerStatusText.textContent = statusLabel;
  }

  function hideWelcomePanel() {
    const panel = document.getElementById("welcome-panel");
    if (panel) panel.classList.add("hidden");
  }

  function showWelcomePanel() {
    const panel = document.getElementById("welcome-panel");
    if (panel) panel.classList.remove("hidden");
  }

  function showAuthScreen(recoveryMode = false) {
    document.getElementById("auth-screen").classList.remove("hidden");
    document.getElementById("auth-tabs").classList.toggle("hidden", recoveryMode);
    document.getElementById("auth-form").classList.toggle("hidden", recoveryMode);
    document.getElementById("recovery-form").classList.toggle("hidden", !recoveryMode);
    hideWelcomePanel();
    closeDrawer();
  }

  function hideAuthScreen() {
    document.getElementById("auth-screen").classList.add("hidden");
  }

  function syncProjectFilterOptions(state) {
    const select = document.getElementById("filter-project");
    if (!select) return;

    const current = state.filters.projectId;
    const options = [`<option value="all">Todos os Projetos</option>`];
    for (const p of state.projects) {
      options.push(`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`);
    }
    select.innerHTML = options.join("");
    select.value = state.projects.some((p) => p.id === current) ? current : "all";
  }

  function updateMobileFilterBadge(state) {
    const btn = document.getElementById("btn-toggle-filters");
    if (!btn) return;
    const hasActiveFilter =
      state.filters.projectId !== "all" ||
      state.filters.status !== "all" ||
      (state.filters.search || "").trim().length > 0;
    btn.textContent = hasActiveFilter ? "🔍 Filtros (ativos)" : "🔍 Filtros";
  }

  function renderApp(state) {
    syncProjectFilterOptions(state);
    updateMobileFilterBadge(state);

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.view === state.activeView;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    document.querySelectorAll(".zoom-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.zoom === state.zoom);
    });

    const timelineControls = document.getElementById("timeline-controls");
    if (timelineControls) {
      timelineControls.classList.toggle("hidden", state.activeView !== "timeline");
    }

    const timelineEl = document.getElementById("view-timeline");
    const kanbanEl = document.getElementById("view-kanban");
    const calendarEl = document.getElementById("view-calendar");
    const dashboardEl = document.getElementById("view-dashboard");

    timelineEl.classList.toggle("active", state.activeView === "timeline");
    kanbanEl.classList.toggle("active", state.activeView === "kanban");
    calendarEl.classList.toggle("active", state.activeView === "calendar");
    dashboardEl.classList.toggle("active", state.activeView === "dashboard");

    if (state.activeView === "timeline") {
      CB.timelineTreeView.render(timelineEl);
    } else if (state.activeView === "kanban") {
      CB.kanbanView.render(kanbanEl);
    } else if (state.activeView === "calendar") {
      CB.calendarView.render(calendarEl);
    } else if (state.activeView === "dashboard") {
      CB.dashboardView.render(dashboardEl);
    }
  }

  function setupAuthUI() {
    const tabs = document.querySelectorAll(".auth-tab-btn");
    const form = document.getElementById("auth-form");
    const emailInput = document.getElementById("auth-email");
    const passInput = document.getElementById("auth-password");
    const forgotBtn = document.getElementById("btn-forgot-password");
    const msgEl = document.getElementById("auth-message");
    const submitBtn = document.getElementById("auth-submit-btn");
    const btnOffline = document.getElementById("btn-auth-offline");

    const recForm = document.getElementById("recovery-form");
    const recNewPass = document.getElementById("recovery-new-password");
    const recConfirmPass = document.getElementById("recovery-confirm-password");
    const recMsg = document.getElementById("recovery-message");
    const recSubmitBtn = document.getElementById("recovery-submit-btn");

    function showBoxMsg(el, text, isError = true) {
      el.textContent = text;
      el.classList.remove("hidden", "is-error", "is-success");
      el.classList.add(isError ? "is-error" : "is-success");
    }

    function clearAuthMsg() {
      msgEl.classList.add("hidden");
    }

    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        authMode = tab.dataset.authMode;
        tabs.forEach((t) => t.classList.toggle("active", t === tab));
        clearAuthMsg();
        if (authMode === "login") {
          submitBtn.textContent = "Entrar na minha conta";
          passInput.setAttribute("autocomplete", "current-password");
          forgotBtn.classList.remove("hidden");
        } else {
          submitBtn.textContent = "Criar minha conta";
          passInput.setAttribute("autocomplete", "new-password");
          forgotBtn.classList.add("hidden");
        }
      });
    });

    forgotBtn.addEventListener("click", async () => {
      clearAuthMsg();
      const email = emailInput.value.trim();
      if (!email) {
        showBoxMsg(msgEl, "Digite seu e-mail no campo acima para receber o link de redefinição.");
        emailInput.focus();
        return;
      }

      forgotBtn.disabled = true;
      try {
        await CB.cloudStorage.resetPassword(email);
        showBoxMsg(
          msgEl,
          `Enviamos um link de recuperação para ${email}. Verifique sua caixa de entrada e spam!`,
          false
        );
      } catch (err) {
        showBoxMsg(msgEl, err.message || "Erro ao enviar e-mail de recuperação.");
      } finally {
        forgotBtn.disabled = false;
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAuthMsg();
      submitBtn.disabled = true;
      const oldLabel = submitBtn.textContent;
      submitBtn.textContent = "Conectando...";

      try {
        if (authMode === "login") {
          await CB.cloudStorage.signIn(emailInput.value.trim(), passInput.value);
          const data = await CB.cloudStorage.loadAllData();
          CB.store.loadData(data);
          hideAuthScreen();
          hideWelcomePanel();
          updateHeaderModeUI();
          showToast("Conectado à nuvem com sucesso!", "success");
        } else {
          const res = await CB.cloudStorage.signUp(emailInput.value.trim(), passInput.value);
          if (res.needsEmailConfirmation) {
            showBoxMsg(
              msgEl,
              "Conta criada! Confira seu e-mail para confirmar o cadastro e depois entre na aba 'Entrar'.",
              false
            );
          } else {
            const data = await CB.cloudStorage.loadAllData();
            CB.store.loadData(data);
            hideAuthScreen();
            hideWelcomePanel();
            updateHeaderModeUI();
            showToast("Conta criada e conectada!", "success");
          }
        }
      } catch (err) {
        showBoxMsg(msgEl, err.message || "Não foi possível autenticar.");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = oldLabel;
      }
    });

    recForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      recMsg.classList.add("hidden");

      const p1 = recNewPass.value;
      const p2 = recConfirmPass.value;
      if (p1 !== p2) {
        showBoxMsg(recMsg, "As duas senhas digitadas não coincidem.");
        return;
      }

      recSubmitBtn.disabled = true;
      const oldLabel = recSubmitBtn.textContent;
      recSubmitBtn.textContent = "Salvando...";

      try {
        await CB.cloudStorage.updatePassword(p1);
        isPasswordRecoveryFlow = false;
        if (global.history && global.location.hash) {
          global.history.replaceState(null, "", global.location.pathname + global.location.search);
        }
        const data = await CB.cloudStorage.loadAllData();
        CB.store.loadData(data);
        recForm.reset();
        hideAuthScreen();
        hideWelcomePanel();
        updateHeaderModeUI();
        showToast("Nova senha salva com sucesso!", "success");
      } catch (err) {
        showBoxMsg(recMsg, err.message || "Não foi possível atualizar a senha.");
      } finally {
        recSubmitBtn.disabled = false;
        recSubmitBtn.textContent = oldLabel;
      }
    });

    btnOffline.addEventListener("click", () => {
      isPasswordRecoveryFlow = false;
      hideAuthScreen();
      updateHeaderModeUI();
      showWelcomePanel();
    });
  }

  function setupProjectModal() {
    const modal = document.getElementById("project-modal");
    const btnOpen = document.getElementById("btn-new-project");
    const btnClose = document.getElementById("btn-close-project-modal");
    const btnCancel = document.getElementById("btn-cancel-project-modal");
    const listEl = document.getElementById("project-manage-list");
    const form = document.getElementById("project-form");
    const editIdInput = document.getElementById("project-edit-id");
    const formTitle = document.getElementById("project-form-title");
    const nameInput = document.getElementById("project-name");
    const folderInput = document.getElementById("project-folder");
    const colorInput = document.getElementById("project-color");
    const btnCancelEdit = document.getElementById("btn-cancel-project-edit");
    const btnSubmit = document.getElementById("btn-submit-project");

    let folderEditedManually = false;

    function slugify(str) {
      return str
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "");
    }

    function resetToCreateMode() {
      form.reset();
      editIdInput.value = "";
      formTitle.textContent = "Criar Novo Projeto";
      btnSubmit.textContent = "Criar Projeto";
      btnCancelEdit.classList.add("hidden");
      folderInput.disabled = false;
      colorInput.value = "#8b5cf6";
      folderEditedManually = false;
    }

    function startEditMode(proj) {
      editIdInput.value = proj.id;
      formTitle.textContent = `Editar Projeto: ${proj.name}`;
      btnSubmit.textContent = "Salvar Alterações";
      btnCancelEdit.classList.remove("hidden");
      nameInput.value = proj.name;
      folderInput.value = proj.folder;
      folderInput.disabled = true;
      colorInput.value = proj.color || "#3b82f6";
      nameInput.focus();
    }

    function renderProjectList() {
      const state = CB.store.getState();
      if (state.projects.length === 0) {
        listEl.innerHTML = `<li class="todo-empty">Nenhum projeto cadastrado. Crie o primeiro abaixo!</li>`;
        return;
      }

      listEl.innerHTML = state.projects
        .map((proj) => {
          const taskCount = state.tasks.filter((t) => t.project_id === proj.id).length;
          return `
            <li class="project-manage-item">
              <div class="project-manage-info">
                <span class="project-dot" style="background:${escapeHtml(proj.color)}"></span>
                <div class="project-manage-texts">
                  <span class="project-manage-name">${escapeHtml(proj.name)}</span>
                  <span class="project-manage-meta">data/${escapeHtml(proj.folder)}/ • ${taskCount} tarefa(s)</span>
                </div>
              </div>
              <div class="project-manage-actions">
                <button class="btn btn-small btn-secondary" data-edit-proj="${escapeHtml(proj.id)}" type="button">
                  ✏️ Editar
                </button>
                <button class="btn btn-small btn-danger" data-delete-proj="${escapeHtml(proj.id)}" type="button">
                  🗑️ Excluir
                </button>
              </div>
            </li>
          `;
        })
        .join("");

      listEl.querySelectorAll("[data-edit-proj]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const proj = CB.store.getProjectById(btn.dataset.editProj);
          if (proj) startEditMode(proj);
        });
      });

      listEl.querySelectorAll("[data-delete-proj]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const proj = CB.store.getProjectById(btn.dataset.deleteProj);
          if (!proj) return;
          const taskCount = CB.store.getState().tasks.filter((t) => t.project_id === proj.id).length;

          const ok = global.confirm(
            `Deseja excluir o projeto "${proj.name}" e TODAS as ${taskCount} tarefa(s) e checklists vinculados a ele?`
          );
          if (!ok) return;

          try {
            await CB.store.deleteProject(proj.id);
            if (editIdInput.value === proj.id) {
              resetToCreateMode();
            }
            renderProjectList();
            showToast(`Projeto "${proj.name}" excluído.`, "success");
          } catch (err) {
            showToast(`Erro ao excluir projeto: ${err.message}`, "error");
          }
        });
      });
    }

    function open() {
      resetToCreateMode();
      renderProjectList();
      modal.classList.remove("hidden");
      setTimeout(() => nameInput.focus(), 30);
    }

    function close() {
      modal.classList.add("hidden");
      resetToCreateMode();
    }

    btnOpen.addEventListener("click", open);
    btnClose.addEventListener("click", close);
    btnCancel.addEventListener("click", close);
    btnCancelEdit.addEventListener("click", resetToCreateMode);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.classList.contains("hidden")) {
        close();
      }
    });

    nameInput.addEventListener("input", () => {
      if (!editIdInput.value && !folderEditedManually) {
        folderInput.value = slugify(nameInput.value);
      }
    });

    folderInput.addEventListener("input", () => {
      if (!editIdInput.value) {
        folderEditedManually = folderInput.value.trim().length > 0;
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const editingId = editIdInput.value;

      try {
        if (editingId) {
          const updated = await CB.store.updateProject(editingId, {
            name: nameInput.value,
            color: colorInput.value,
          });
          resetToCreateMode();
          renderProjectList();
          showToast(`Projeto "${updated.name}" atualizado!`, "success");
        } else {
          const proj = await CB.store.addProject({
            name: nameInput.value,
            folder: folderInput.value,
            color: colorInput.value,
          });
          close();
          showToast(`Projeto "${proj.name}" criado!`, "success");
        }
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    return { open };
  }

  async function handleConnectLocalFolder() {
    try {
      const data = await CB.csvStorage.openDataDirectory();
      CB.store.loadData(data);
      updateHeaderModeUI();
      hideWelcomePanel();
      showToast("Pasta data/ conectada no modo local!", "success");
    } catch (err) {
      if (err && err.name === "AbortError") return;
      showToast(err.message || "Não foi possível abrir a pasta.", "error");
    }
  }

  async function handleMirrorLocal() {
    try {
      if (!CB.csvStorage.hasMirrorConnected()) {
        await CB.csvStorage.connectMirrorDirectory();
      }
      await CB.store.mirrorNow();
      updateHeaderModeUI();
      showToast("Espelho salvo com sucesso na pasta data/!", "success");
    } catch (err) {
      if (err && err.name === "AbortError") return;
      showToast(err.message || "Erro ao espelhar para pasta local.", "error");
    }
  }

  async function handleSignOut() {
    await CB.cloudStorage.signOut();
    CB.csvStorage.disconnectMirror();
    CB.store.resetToDemoSeed();
    updateHeaderModeUI();
    showAuthScreen(false);
    showToast("Você saiu da conta.", "info");
  }

  function handleExportCSVs() {
    const s = CB.store.getState();
    CB.csvStorage.exportAllCSVs(s.projects, s.tasks, s.todos);
    showToast("Exportando arquivos CSV...", "success");
  }

  function bindEvents() {
    const projectModalCtrl = setupProjectModal();

    // Menu Lateral Mobile (Hamburger Drawer)
    document.getElementById("btn-mobile-menu").addEventListener("click", openDrawer);
    document.getElementById("btn-close-drawer").addEventListener("click", closeDrawer);
    document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer();
    });

    document.getElementById("drawer-btn-project").addEventListener("click", () => {
      closeDrawer();
      projectModalCtrl.open();
    });

    document.getElementById("drawer-btn-guide").addEventListener("click", () => {
      closeDrawer();
      showWelcomePanel();
    });

    document.getElementById("drawer-btn-mirror").addEventListener("click", async () => {
      closeDrawer();
      await handleMirrorLocal();
    });

    document.getElementById("drawer-btn-open-folder").addEventListener("click", async () => {
      closeDrawer();
      await handleConnectLocalFolder();
    });

    const fallbackInput = document.getElementById("fallback-folder-input");
    document.getElementById("drawer-btn-import").addEventListener("click", () => {
      closeDrawer();
      fallbackInput.value = "";
      fallbackInput.click();
    });

    document.getElementById("drawer-btn-export").addEventListener("click", () => {
      closeDrawer();
      handleExportCSVs();
    });

    document.getElementById("drawer-btn-signout").addEventListener("click", async () => {
      closeDrawer();
      await handleSignOut();
    });

    // Painel Inicial / Guia
    document.getElementById("btn-dismiss-guide").addEventListener("click", hideWelcomePanel);
    document.getElementById("btn-welcome-open-folder").addEventListener("click", handleConnectLocalFolder);
    document.getElementById("btn-show-guide").addEventListener("click", showWelcomePanel);

    // Botões do Cabeçalho Desktop
    document.getElementById("btn-open-folder").addEventListener("click", handleConnectLocalFolder);
    document.getElementById("btn-mirror-local").addEventListener("click", handleMirrorLocal);
    document.getElementById("btn-signout").addEventListener("click", handleSignOut);
    document.getElementById("btn-export-csv").addEventListener("click", handleExportCSVs);

    document.getElementById("btn-import-csv").addEventListener("click", () => {
      fallbackInput.value = "";
      fallbackInput.click();
    });

    fallbackInput.addEventListener("change", async (e) => {
      try {
        const isCloud = CB.store.isCloudActive();
        const data = await CB.csvStorage.importFromFileList(e.target.files, isCloud);
        if (!data) return;

        if (isCloud) {
          const ok = global.confirm(
            `Encontrados ${data.projects.length} projeto(s), ${data.tasks.length} tarefa(s) e ${data.todos.length} passo(s).\n\nDeseja enviar e mesclar esses dados para sua conta na nuvem?`
          );
          if (!ok) return;
          await CB.store.mergeAndUploadBundle(data);
          showToast("CSVs enviados e salvos na nuvem!", "success");
        } else {
          CB.store.loadData(data);
          updateHeaderModeUI();
          hideWelcomePanel();
          showToast("CSVs importados! Lembre de exportar ao finalizar.", "info");
        }
      } catch (err) {
        showToast(err.message || "Falha ao importar CSVs.", "error");
      }
    });

    document.getElementById("btn-new-task").addEventListener("click", () => {
      CB.taskModal.openNew();
    });

    // Toggle de Filtros no Celular
    const toggleFiltersBtn = document.getElementById("btn-toggle-filters");
    const filtersBox = document.getElementById("toolbar-filters");
    toggleFiltersBtn.addEventListener("click", () => {
      const opened = filtersBox.classList.toggle("is-open");
      toggleFiltersBtn.classList.toggle("is-active", opened);
      toggleFiltersBtn.setAttribute("aria-expanded", opened ? "true" : "false");
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        CB.store.setActiveView(btn.dataset.view);
      });
    });

    document.getElementById("filter-project").addEventListener("change", (e) => {
      CB.store.setFilters({ projectId: e.target.value });
    });

    document.getElementById("filter-status").addEventListener("change", (e) => {
      CB.store.setFilters({ status: e.target.value });
    });

    document.getElementById("filter-search").addEventListener("input", (e) => {
      CB.store.setFilters({ search: e.target.value });
    });

    document.getElementById("btn-go-today").addEventListener("click", () => {
      CB.timelineTreeView.scrollToToday(document.getElementById("view-timeline"), true);
    });

    document.getElementById("btn-expand-all").addEventListener("click", () => {
      CB.store.setAllCollapsed(false);
    });

    document.getElementById("btn-collapse-all").addEventListener("click", () => {
      CB.store.setAllCollapsed(true);
    });

    document.querySelectorAll(".zoom-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        CB.store.setZoom(btn.dataset.zoom);
      });
    });

    // Re-renderiza automaticamente se cruzar o ponto de corte mobile/desktop (ex: girar tablet)
    global.addEventListener("resize", () => {
      const nowMobile = global.innerWidth <= 768;
      if (nowMobile !== lastIsMobile) {
        lastIsMobile = nowMobile;
        renderApp(CB.store.getState());
      }
    });

    setupAuthUI();
  }

  async function bootstrap() {
    bindEvents();
    CB.store.subscribe(renderApp);
    renderApp(CB.store.getState());

    if (CB.cloudStorage && CB.cloudStorage.isConfigured()) {
      isPasswordRecoveryFlow =
        global.location && global.location.hash.includes("type=recovery");

      CB.cloudStorage.onPasswordRecovery(() => {
        isPasswordRecoveryFlow = true;
        updateHeaderModeUI();
        showAuthScreen(true);
      });

      try {
        const user = await CB.cloudStorage.initSession();
        if (isPasswordRecoveryFlow) {
          updateHeaderModeUI();
          showAuthScreen(true);
          return;
        }
        if (user) {
          const data = await CB.cloudStorage.loadAllData();
          CB.store.loadData(data);
          hideAuthScreen();
          hideWelcomePanel();
          updateHeaderModeUI();
          return;
        }
      } catch (err) {
        showToast(`Aviso ao verificar sessão na nuvem: ${err.message}`, "error");
      }
      updateHeaderModeUI();
      showAuthScreen(false);
    } else {
      updateHeaderModeUI();
      showWelcomePanel();
    }
  }

  CB.app = { showToast };

  document.addEventListener("DOMContentLoaded", bootstrap);
})(window);