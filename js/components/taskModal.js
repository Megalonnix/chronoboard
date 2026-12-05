/* Modal de Criação e Edição de Tarefas + Descrição Detalhada + To-Do List */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  let draftTodos = [];
  let currentEditingId = null;
  let initialized = false;

  function els() {
    return {
      backdrop: document.getElementById("task-modal"),
      titleHeader: document.getElementById("modal-title"),
      btnClose: document.getElementById("btn-close-modal"),
      btnCancel: document.getElementById("btn-cancel-modal"),
      btnDelete: document.getElementById("btn-delete-task"),
      form: document.getElementById("task-form"),
      inputId: document.getElementById("task-id"),
      selectProject: document.getElementById("task-project"),
      selectParent: document.getElementById("task-parent"),
      inputTitle: document.getElementById("task-title"),
      inputDescription: document.getElementById("task-description"),
      selectStatus: document.getElementById("task-status"),
      inputStart: document.getElementById("task-start-date"),
      inputEnd: document.getElementById("task-end-date"),
      inputLabels: document.getElementById("task-labels"),
      todoProgress: document.getElementById("modal-todo-progress"),
      todoList: document.getElementById("modal-todo-list"),
      newTodoInput: document.getElementById("new-todo-input"),
      btnAddTodo: document.getElementById("btn-add-todo"),
    };
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function populateProjectOptions(selectedId) {
    const { selectProject } = els();
    const projects = CB.store.getState().projects;
    selectProject.innerHTML = projects
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
      .join("");
    if (selectedId && projects.some((p) => p.id === selectedId)) {
      selectProject.value = selectedId;
    }
  }

  function populateParentOptions(projectId, selectedParentId) {
    const { selectParent } = els();
    const allTasks = CB.store.getState().tasks;
    const forbidden = currentEditingId
      ? CB.treeUtils.getDescendantIds(allTasks, currentEditingId)
      : new Set();
    if (currentEditingId) forbidden.add(currentEditingId);

    const candidates = allTasks
      .filter((t) => t.project_id === projectId && !forbidden.has(t.id))
      .sort((a, b) => (a.start_date || "").localeCompare(b.start_date || ""));

    const options = [`<option value="null">— Tarefa Raiz (sem pai) —</option>`];
    for (const t of candidates) {
      options.push(`<option value="${escapeHtml(t.id)}">${escapeHtml(t.title)}</option>`);
    }
    selectParent.innerHTML = options.join("");

    if (selectedParentId && candidates.some((t) => t.id === selectedParentId)) {
      selectParent.value = selectedParentId;
    } else {
      selectParent.value = "null";
    }
  }

  function renderTodoList() {
    const { todoList, todoProgress } = els();
    const total = draftTodos.length;
    const done = draftTodos.filter((t) => t.done).length;

    todoProgress.textContent = `${done}/${total} concluídos`;
    todoProgress.classList.toggle("all-done", total > 0 && done === total);

    if (total === 0) {
      todoList.innerHTML = `<li class="todo-empty">Nenhum passo adicionado ainda. Liste aqui tudo o que precisa fazer!</li>`;
      return;
    }

    todoList.innerHTML = draftTodos
      .map(
        (item, idx) => `
        <li class="todo-item ${item.done ? "is-done" : ""}" data-idx="${idx}">
          <input class="todo-checkbox" type="checkbox" ${item.done ? "checked" : ""} aria-label="Marcar passo" />
          <input class="todo-text-input" type="text" value="${escapeHtml(item.text)}" />
          <div class="todo-item-actions">
            <button class="todo-mini-btn move-up" type="button" title="Mover para cima" ${idx === 0 ? "disabled" : ""}>↑</button>
            <button class="todo-mini-btn move-down" type="button" title="Mover para baixo" ${
              idx === total - 1 ? "disabled" : ""
            }>↓</button>
            <button class="todo-mini-btn delete" type="button" title="Remover passo">✕</button>
          </div>
        </li>
      `
      )
      .join("");

    todoList.querySelectorAll(".todo-item").forEach((li) => {
      const idx = Number(li.dataset.idx);
      const cb = li.querySelector(".todo-checkbox");
      const textInput = li.querySelector(".todo-text-input");
      const btnUp = li.querySelector(".move-up");
      const btnDown = li.querySelector(".move-down");
      const btnDel = li.querySelector(".delete");

      cb.addEventListener("change", () => {
        draftTodos[idx].done = cb.checked;
        renderTodoList();
      });

      textInput.addEventListener("input", () => {
        draftTodos[idx].text = textInput.value;
      });

      btnUp.addEventListener("click", () => {
        if (idx <= 0) return;
        const [moved] = draftTodos.splice(idx, 1);
        draftTodos.splice(idx - 1, 0, moved);
        renderTodoList();
      });

      btnDown.addEventListener("click", () => {
        if (idx >= draftTodos.length - 1) return;
        const [moved] = draftTodos.splice(idx, 1);
        draftTodos.splice(idx + 1, 0, moved);
        renderTodoList();
      });

      btnDel.addEventListener("click", () => {
        draftTodos.splice(idx, 1);
        renderTodoList();
      });
    });
  }

  function addDraftTodo() {
    const { newTodoInput } = els();
    const text = newTodoInput.value.trim();
    if (!text) return;
    draftTodos.push({ id: null, text, done: false });
    newTodoInput.value = "";
    renderTodoList();
    newTodoInput.focus();
  }

  function openNew(prefill = {}) {
    init();
    const state = CB.store.getState();
    if (state.projects.length === 0) {
      CB.app.showToast("Crie um projeto primeiro antes de adicionar tarefas.", "error");
      return;
    }

    currentEditingId = null;
    const defaultProjectId =
      prefill.project_id ||
      (state.filters.projectId !== "all" ? state.filters.projectId : state.projects[0].id);

    const today = CB.dateUtils.todayISO();
    const dom = els();

    dom.titleHeader.textContent = "Nova Tarefa";
    dom.inputId.value = "";
    dom.inputTitle.value = "";
    dom.inputDescription.value = prefill.description || "";
    dom.selectStatus.value = prefill.status || "not_started";
    dom.inputStart.value = prefill.start_date || today;
    dom.inputEnd.value = prefill.end_date || prefill.start_date || today;
    dom.inputLabels.value = "";
    dom.btnDelete.classList.add("hidden");

    populateProjectOptions(defaultProjectId);
    populateParentOptions(dom.selectProject.value, prefill.parent_id || null);

    draftTodos = [];
    renderTodoList();

    dom.backdrop.classList.remove("hidden");
    setTimeout(() => dom.inputTitle.focus(), 30);
  }

  function openEdit(taskId) {
    init();
    const task = CB.store.getTaskById(taskId);
    if (!task) return;

    currentEditingId = task.id;
    const dom = els();

    dom.titleHeader.textContent = "Editar Tarefa";
    dom.inputId.value = task.id;
    dom.inputTitle.value = task.title;
    dom.inputDescription.value = task.description || "";
    dom.selectStatus.value = task.status;
    dom.inputStart.value = task.start_date;
    dom.inputEnd.value = task.end_date;
    dom.inputLabels.value = (task.labels || "").replace(/\|/g, ", ");
    dom.btnDelete.classList.remove("hidden");

    populateProjectOptions(task.project_id);
    populateParentOptions(task.project_id, task.parent_id);

    draftTodos = CB.store.getTodosForTask(task.id).map((td) => ({
      id: td.id,
      text: td.text,
      done: td.done,
    }));
    renderTodoList();

    dom.backdrop.classList.remove("hidden");
  }

  function close() {
    els().backdrop.classList.add("hidden");
    currentEditingId = null;
    draftTodos = [];
  }

  function init() {
    if (initialized) return;
    initialized = true;
    const dom = els();

    dom.btnClose.addEventListener("click", close);
    dom.btnCancel.addEventListener("click", close);

    dom.backdrop.addEventListener("click", (e) => {
      if (e.target === dom.backdrop) close();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !dom.backdrop.classList.contains("hidden")) {
        close();
      }
    });

    dom.selectProject.addEventListener("change", () => {
      populateParentOptions(dom.selectProject.value, null);
    });

    dom.btnAddTodo.addEventListener("click", addDraftTodo);

    dom.newTodoInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addDraftTodo();
      }
    });

    dom.btnDelete.addEventListener("click", async () => {
      if (!currentEditingId) return;
      const ok = global.confirm(
        "Deseja excluir esta tarefa e suas eventuais subtarefas e checklists?"
      );
      if (!ok) return;
      try {
        await CB.store.deleteTask(currentEditingId);
        close();
        CB.app.showToast("Tarefa excluída.", "success");
      } catch (err) {
        CB.app.showToast(`Erro ao excluir: ${err.message}`, "error");
      }
    });

    dom.form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (dom.newTodoInput.value.trim()) {
        addDraftTodo();
      }

      const rawLabels = dom.inputLabels.value
        .split(/[,|]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .join("|");

      const payload = {
        id: dom.inputId.value || null,
        project_id: dom.selectProject.value,
        parent_id: dom.selectParent.value === "null" ? null : dom.selectParent.value,
        title: dom.inputTitle.value,
        description: dom.inputDescription.value,
        status: dom.selectStatus.value,
        start_date: dom.inputStart.value,
        end_date: dom.inputEnd.value,
        labels: rawLabels,
      };

      try {
        await CB.store.upsertTask(payload, draftTodos);
        close();

        let msg = "Tarefa atualizada em memória.";
        if (CB.store.isCloudActive()) {
          msg = CB.csvStorage.hasMirrorConnected()
            ? "Tarefa salva na nuvem e espelhada em data/!"
            : "Tarefa salva na nuvem!";
        } else if (CB.csvStorage.getMode() === "connected") {
          msg = "Tarefa salva nos arquivos CSV!";
        }
        CB.app.showToast(msg, "success");
      } catch (err) {
        CB.app.showToast(`Erro ao salvar: ${err.message}`, "error");
      }
    });
  }

  CB.taskModal = {
    openNew,
    openEdit,
    close,
  };
})(window);