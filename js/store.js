/* Estado central em memória (zero localStorage para dados) + sincronização Nuvem (Supabase) e Espelho CSV */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  const listeners = new Set();

  function getTodayYearMonth() {
    const parts = CB.dateUtils.parseISOParts(CB.dateUtils.todayISO());
    return { year: parts.year, month: parts.month - 1 };
  }

  /* Dados iniciais de demonstração apenas para o modo offline sem pasta vinculada */
  function createDemoSeed() {
    const today = CB.dateUtils.todayISO();
    const d = (offset) => CB.dateUtils.addDays(today, offset);

    return {
      projects: [
        {
          id: "proj-faculdade",
          name: "Faculdade",
          folder: "faculdade",
          color: "#3b82f6",
          tasks_file: "tasks.csv",
          todos_file: "todos.csv",
          next_project_id: "proj-pessoal",
        },
        {
          id: "proj-pessoal",
          name: "Pessoal",
          folder: "pessoal",
          color: "#10b981",
          tasks_file: "tasks.csv",
          todos_file: "todos.csv",
          next_project_id: null,
        },
      ],
      tasks: [
        {
          id: "fac-1",
          project_id: "proj-faculdade",
          parent_id: null,
          next_id: "fac-5",
          title: "Reta Final do Semestre",
          description: "Fechamento das provas e entregas finais antes das férias.",
          status: "ongoing",
          start_date: d(-6),
          end_date: d(12),
          labels: "Semestre",
          collapsed: false,
        },
        {
          id: "fac-2",
          project_id: "proj-faculdade",
          parent_id: "fac-1",
          next_id: "fac-3",
          title: "Prova de Cálculo II",
          description: "Cai integrais impróprias, séries numéricas e convergência.",
          status: "ongoing",
          start_date: d(-4),
          end_date: d(4),
          labels: "Prova|Urgente",
          collapsed: false,
        },
        {
          id: "fac-3",
          project_id: "proj-faculdade",
          parent_id: "fac-1",
          next_id: "fac-4",
          title: "Trabalho de Algoritmos",
          description: "Entrega no repositório da disciplina com relatório de complexidade.",
          status: "ongoing",
          start_date: d(-2),
          end_date: d(8),
          labels: "Grupo|Código",
          collapsed: false,
        },
        {
          id: "fac-6",
          project_id: "proj-faculdade",
          parent_id: "fac-3",
          next_id: null,
          title: "Implementar Árvore e Testes",
          description: "",
          status: "finished",
          start_date: d(-2),
          end_date: d(0),
          labels: "Código",
          collapsed: false,
        },
        {
          id: "fac-4",
          project_id: "proj-faculdade",
          parent_id: "fac-1",
          next_id: null,
          title: "Seminário de Redes",
          description: "",
          status: "not_started",
          start_date: d(3),
          end_date: d(11),
          labels: "Apresentação",
          collapsed: false,
        },
        {
          id: "fac-5",
          project_id: "proj-faculdade",
          parent_id: null,
          next_id: null,
          title: "Inscrição Iniciação Científica",
          description: "",
          status: "not_started",
          start_date: d(2),
          end_date: d(15),
          labels: "Pesquisa",
          collapsed: false,
        },
        {
          id: "pes-1",
          project_id: "proj-pessoal",
          parent_id: null,
          next_id: "pes-4",
          title: "Organizar Saúde e Rotina",
          description: "",
          status: "ongoing",
          start_date: d(-3),
          end_date: d(6),
          labels: "Saúde",
          collapsed: false,
        },
        {
          id: "pes-2",
          project_id: "proj-pessoal",
          parent_id: "pes-1",
          next_id: "pes-3",
          title: "Consulta Dentista",
          description: "",
          status: "finished",
          start_date: d(-3),
          end_date: d(-3),
          labels: "Consulta",
          collapsed: false,
        },
        {
          id: "pes-3",
          project_id: "proj-pessoal",
          parent_id: "pes-1",
          next_id: null,
          title: "Renovar Receita e Exames",
          description: "Levar exames antigos e documento com foto.",
          status: "ongoing",
          start_date: d(0),
          end_date: d(5),
          labels: "Saúde",
          collapsed: false,
        },
        {
          id: "pes-4",
          project_id: "proj-pessoal",
          parent_id: null,
          next_id: null,
          title: "Planejar Viagem de Férias",
          description: "",
          status: "not_started",
          start_date: d(6),
          end_date: d(18),
          labels: "Viagem|Lazer",
          collapsed: false,
        },
        {
          id: "pes-5",
          project_id: "proj-pessoal",
          parent_id: "pes-4",
          next_id: null,
          title: "Cotar Passagens e Hospedagem",
          description: "",
          status: "not_started",
          start_date: d(6),
          end_date: d(9),
          labels: "Financeiro",
          collapsed: false,
        },
      ],
      todos: [
        { id: "ft-1", project_id: "proj-faculdade", task_id: "fac-2", text: "Revisar integrais impróprias", done: true, next_id: "ft-2" },
        { id: "ft-2", project_id: "proj-faculdade", task_id: "fac-2", text: "Resolver lista 4 completa", done: true, next_id: "ft-3" },
        { id: "ft-3", project_id: "proj-faculdade", task_id: "fac-2", text: "Fazer simulado da prova antiga", done: false, next_id: null },
        { id: "ft-4", project_id: "proj-faculdade", task_id: "fac-3", text: "Definir formato de entrada com a dupla", done: true, next_id: "ft-5" },
        { id: "ft-5", project_id: "proj-faculdade", task_id: "fac-3", text: "Escrever relatório de complexidade", done: false, next_id: null },
        { id: "ft-6", project_id: "proj-faculdade", task_id: "fac-6", text: "Escrever casos de teste unitários", done: true, next_id: null },
        { id: "ft-7", project_id: "proj-faculdade", task_id: "fac-4", text: "Montar roteiro dos slides", done: false, next_id: "ft-8" },
        { id: "ft-8", project_id: "proj-faculdade", task_id: "fac-4", text: "Ensaiar apresentação de 10 minutos", done: false, next_id: null },
        { id: "pt-1", project_id: "proj-pessoal", task_id: "pes-2", text: "Fazer limpeza e revisão anual", done: true, next_id: null },
        { id: "pt-2", project_id: "proj-pessoal", task_id: "pes-3", text: "Pegar pedido de exame atualizado", done: true, next_id: "pt-3" },
        { id: "pt-3", project_id: "proj-pessoal", task_id: "pes-3", text: "Agendar coleta pela manhã em jejum", done: false, next_id: null },
        { id: "pt-4", project_id: "proj-pessoal", task_id: "pes-5", text: "Comparar preços de passagens", done: false, next_id: "pt-5" },
        { id: "pt-5", project_id: "proj-pessoal", task_id: "pes-5", text: "Verificar opções de hospedagem", done: false, next_id: null },
      ],
    };
  }

  const seed = createDemoSeed();

  const state = {
    projects: seed.projects,
    tasks: seed.tasks,
    todos: seed.todos,
    activeView: "timeline",
    zoom: "week",
    filters: {
      projectId: "all",
      status: "all",
      search: "",
    },
    calendarMonth: getTodayYearMonth(),
  };

  function isCloudActive() {
    return Boolean(CB.cloudStorage && CB.cloudStorage.isSignedIn());
  }

  function generateId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function notify() {
    for (const fn of listeners) fn(state);
  }

  function getState() {
    return state;
  }

  function getProjectById(id) {
    return state.projects.find((p) => p.id === id) || null;
  }

  function getProjectOrderMap() {
    const map = new Map();
    state.projects.forEach((p, idx) => map.set(p.id, idx));
    return map;
  }

  function getTaskById(id) {
    return state.tasks.find((t) => t.id === id) || null;
  }

  function getFilteredTasks() {
    const { projectId, status, search } = state.filters;
    const q = (search || "").trim().toLowerCase();

    return state.tasks.filter((t) => {
      if (projectId !== "all" && t.project_id !== projectId) return false;
      if (status !== "all" && t.status !== status) return false;
      if (q) {
        const inTitle = (t.title || "").toLowerCase().includes(q);
        const inDesc = (t.description || "").toLowerCase().includes(q);
        const inLabels = (t.labels || "").toLowerCase().includes(q);
        if (!inTitle && !inDesc && !inLabels) return false;
      }
      return true;
    });
  }

  function getTodosForTask(taskId) {
    const list = state.todos.filter((td) => td.task_id === taskId);
    return CB.treeUtils.orderLinkedList(list, "next_id");
  }

  function getTodoStats(taskId) {
    const list = state.todos.filter((td) => td.task_id === taskId);
    const done = list.filter((td) => td.done).length;
    return { total: list.length, done };
  }

  function rechainProjects() {
    state.projects.forEach((p, idx) => {
      p.next_project_id = idx < state.projects.length - 1 ? state.projects[idx + 1].id : null;
    });
  }

  function rechainProjectTasks(projectId) {
    const projectTasks = state.tasks.filter((t) => t.project_id === projectId);
    const groups = new Map();

    for (const t of projectTasks) {
      const key = t.parent_id || "__root__";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(t);
    }

    for (const siblings of groups.values()) {
      const ordered = CB.treeUtils.orderLinkedList(siblings, "next_id");
      ordered.forEach((item, idx) => {
        item.next_id = idx < ordered.length - 1 ? ordered[idx + 1].id : null;
      });
    }
  }

  async function syncMirrorIfConnected() {
    if (!CB.csvStorage.hasMirrorConnected()) return false;
    try {
      await CB.csvStorage.writeMirrorSnapshot(state.projects, state.tasks, state.todos);
      return true;
    } catch (err) {
      if (CB.app && CB.app.showToast) {
        CB.app.showToast(`Aviso no espelho local: ${err.message}`, "error");
      }
      return false;
    }
  }

  async function mirrorNow() {
    if (!CB.csvStorage.hasMirrorConnected()) return false;
    await CB.csvStorage.writeMirrorSnapshot(state.projects, state.tasks, state.todos);
    return true;
  }

  async function persistProjectsLocal(projectIds) {
    if (CB.csvStorage.getMode() !== "connected") return;
    const unique = [...new Set(projectIds.filter(Boolean))];
    for (const pid of unique) {
      const proj = getProjectById(pid);
      if (!proj) continue;
      rechainProjectTasks(pid);
      const pTasks = state.tasks.filter((t) => t.project_id === pid);
      const pTodos = state.todos.filter((td) => td.project_id === pid);
      await CB.csvStorage.saveProjectFiles(proj, pTasks, pTodos);
    }
  }

  function loadData({ projects, tasks, todos }) {
    state.projects = projects || [];
    state.tasks = tasks || [];
    state.todos = todos || [];
    if (state.filters.projectId !== "all" && !getProjectById(state.filters.projectId)) {
      state.filters.projectId = "all";
    }
    notify();
  }

  function resetToDemoSeed() {
    const fresh = createDemoSeed();
    loadData(fresh);
  }

  function setActiveView(view) {
    state.activeView = view;
    notify();
  }

  function setZoom(zoom) {
    state.zoom = zoom;
    notify();
  }

  function setFilters(partial) {
    state.filters = { ...state.filters, ...partial };
    notify();
  }

  function shiftCalendarMonth(delta) {
    const d = new Date(Date.UTC(state.calendarMonth.year, state.calendarMonth.month + delta, 1));
    state.calendarMonth = { year: d.getUTCFullYear(), month: d.getUTCMonth() };
    notify();
  }

  function setCalendarToday() {
    state.calendarMonth = getTodayYearMonth();
    notify();
  }

  async function upsertTask(taskPayload, todoItems) {
    const isNew = !taskPayload.id;
    let start = taskPayload.start_date || CB.dateUtils.todayISO();
    let end = taskPayload.end_date || start;
    if (CB.dateUtils.diffDays(start, end) < 0) {
      end = start;
    }

    const touchedProjects = [taskPayload.project_id];
    let savedTask;

    if (isNew) {
      const proj = getProjectById(taskPayload.project_id);
      const prefix = proj ? proj.folder.slice(0, 3) : "tsk";
      savedTask = {
        id: generateId(prefix),
        project_id: taskPayload.project_id,
        parent_id: taskPayload.parent_id || null,
        next_id: null,
        title: taskPayload.title.trim(),
        description: (taskPayload.description || "").trim(),
        status: taskPayload.status || "not_started",
        start_date: start,
        end_date: end,
        labels: taskPayload.labels || "",
        collapsed: false,
      };
      state.tasks.push(savedTask);
    } else {
      const existing = getTaskById(taskPayload.id);
      if (!existing) return null;
      if (existing.project_id !== taskPayload.project_id) {
        touchedProjects.push(existing.project_id);
        existing.parent_id = null;
      } else {
        existing.parent_id = taskPayload.parent_id || null;
      }
      existing.project_id = taskPayload.project_id;
      existing.title = taskPayload.title.trim();
      existing.description = (taskPayload.description || "").trim();
      existing.status = taskPayload.status || "not_started";
      existing.start_date = start;
      existing.end_date = end;
      existing.labels = taskPayload.labels || "";
      savedTask = existing;
    }

    state.todos = state.todos.filter((td) => td.task_id !== savedTask.id);
    const cleanedTodos = (todoItems || [])
      .map((item) => ({
        id: item.id || generateId("td"),
        project_id: savedTask.project_id,
        task_id: savedTask.id,
        text: (item.text || "").trim(),
        done: Boolean(item.done),
        next_id: null,
      }))
      .filter((item) => item.text.length > 0);

    cleanedTodos.forEach((item, idx) => {
      item.next_id = idx < cleanedTodos.length - 1 ? cleanedTodos[idx + 1].id : null;
    });

    state.todos.push(...cleanedTodos);

    for (const pid of [...new Set(touchedProjects)]) {
      rechainProjectTasks(pid);
    }
    notify();

    if (isCloudActive()) {
      const tasksToSync = state.tasks.filter((t) => touchedProjects.includes(t.project_id));
      await CB.cloudStorage.upsertTasks(tasksToSync);
      await CB.cloudStorage.replaceTodosForTask(savedTask.id, cleanedTodos);
      await syncMirrorIfConnected();
    } else {
      await persistProjectsLocal(touchedProjects);
    }

    return savedTask;
  }

  async function updateTaskStatus(taskId, newStatus) {
    const task = getTaskById(taskId);
    if (!task || task.status === newStatus) return;
    task.status = newStatus;
    notify();

    if (isCloudActive()) {
      await CB.cloudStorage.upsertTasks([task]);
      await syncMirrorIfConnected();
    } else {
      await persistProjectsLocal([task.project_id]);
    }
  }

  async function toggleTaskCollapsed(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    task.collapsed = !task.collapsed;
    notify();

    if (isCloudActive()) {
      await CB.cloudStorage.upsertTasks([task]);
      await syncMirrorIfConnected();
    } else {
      await persistProjectsLocal([task.project_id]);
    }
  }

  async function setAllCollapsed(collapsed) {
    const changedTasks = [];
    const touchedProjects = new Set();

    for (const t of state.tasks) {
      if (t.collapsed !== collapsed) {
        t.collapsed = collapsed;
        changedTasks.push(t);
        touchedProjects.add(t.project_id);
      }
    }
    notify();

    if (changedTasks.length === 0) return;

    if (isCloudActive()) {
      await CB.cloudStorage.upsertTasks(changedTasks);
      await syncMirrorIfConnected();
    } else {
      await persistProjectsLocal([...touchedProjects]);
    }
  }

  async function deleteTask(taskId) {
    const task = getTaskById(taskId);
    if (!task) return;
    const descendants = CB.treeUtils.getDescendantIds(state.tasks, taskId);
    descendants.add(taskId);

    const idsToDelete = [...descendants];
    state.tasks = state.tasks.filter((t) => !descendants.has(t.id));
    state.todos = state.todos.filter((td) => !descendants.has(td.task_id));

    rechainProjectTasks(task.project_id);
    notify();

    if (isCloudActive()) {
      await CB.cloudStorage.deleteTasksByIds(idsToDelete);
      const remainingProjectTasks = state.tasks.filter((t) => t.project_id === task.project_id);
      await CB.cloudStorage.upsertTasks(remainingProjectTasks);
      await syncMirrorIfConnected();
    } else {
      await persistProjectsLocal([task.project_id]);
    }
  }

  async function addProject({ name, folder, color }) {
    const cleanFolder = folder.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    if (!cleanFolder) {
      throw new Error("Informe um nome de subpasta válido.");
    }
    if (state.projects.some((p) => p.folder === cleanFolder)) {
      throw new Error(`Já existe um projeto usando a pasta "${cleanFolder}".`);
    }

    const newProject = {
      id: `proj-${cleanFolder}`,
      name: name.trim(),
      folder: cleanFolder,
      color: color || "#8b5cf6",
      tasks_file: "tasks.csv",
      todos_file: "todos.csv",
      next_project_id: null,
    };

    state.projects.push(newProject);
    rechainProjects();
    notify();

    if (isCloudActive()) {
      await CB.cloudStorage.upsertProjects(state.projects);
      await syncMirrorIfConnected();
    } else if (CB.csvStorage.getMode() === "connected") {
      await CB.csvStorage.saveIndex(state.projects);
      await CB.csvStorage.saveProjectFiles(newProject, [], []);
    }
    return newProject;
  }

  async function updateProject(projectId, { name, color }) {
    const proj = getProjectById(projectId);
    if (!proj) throw new Error("Projeto não encontrado.");
    const cleanName = (name || "").trim();
    if (!cleanName) throw new Error("O nome do projeto não pode ficar vazio.");

    proj.name = cleanName;
    if (color) proj.color = color;
    notify();

    if (isCloudActive()) {
      await CB.cloudStorage.upsertProjects([proj]);
      await syncMirrorIfConnected();
    } else if (CB.csvStorage.getMode() === "connected") {
      await CB.csvStorage.saveIndex(state.projects);
    }
    return proj;
  }

  async function deleteProject(projectId) {
    const proj = getProjectById(projectId);
    if (!proj) return;

    const removedTaskIds = new Set(
      state.tasks.filter((t) => t.project_id === projectId).map((t) => t.id)
    );

    state.projects = state.projects.filter((p) => p.id !== projectId);
    state.tasks = state.tasks.filter((t) => t.project_id !== projectId);
    state.todos = state.todos.filter(
      (td) => td.project_id !== projectId && !removedTaskIds.has(td.task_id)
    );

    if (state.filters.projectId === projectId) {
      state.filters.projectId = "all";
    }

    rechainProjects();
    notify();

    if (isCloudActive()) {
      await CB.cloudStorage.deleteProject(projectId);
      await CB.cloudStorage.upsertProjects(state.projects);
      await syncMirrorIfConnected();
    } else if (CB.csvStorage.getMode() === "connected") {
      await CB.csvStorage.saveIndex(state.projects);
      await CB.csvStorage.deleteProjectFolder(proj.folder);
    }
  }

  async function mergeAndUploadBundle({ projects, tasks, todos }) {
    const projMap = new Map(state.projects.map((p) => [p.id, p]));
    for (const p of projects || []) projMap.set(p.id, p);
    state.projects = [...projMap.values()];
    rechainProjects();

    const taskMap = new Map(state.tasks.map((t) => [t.id, t]));
    for (const t of tasks || []) taskMap.set(t.id, t);
    state.tasks = [...taskMap.values()];

    const todoMap = new Map(state.todos.map((td) => [td.id, td]));
    for (const td of todos || []) todoMap.set(td.id, td);
    state.todos = [...todoMap.values()];

    for (const p of state.projects) {
      rechainProjectTasks(p.id);
    }
    notify();

    if (isCloudActive()) {
      await CB.cloudStorage.importBundle({
        projects: state.projects,
        tasks: state.tasks,
        todos: state.todos,
      });
      await syncMirrorIfConnected();
    }
  }

  CB.store = {
    subscribe,
    getState,
    isCloudActive,
    getProjectById,
    getProjectOrderMap,
    getTaskById,
    getFilteredTasks,
    getTodosForTask,
    getTodoStats,
    loadData,
    resetToDemoSeed,
    mirrorNow,
    setActiveView,
    setZoom,
    setFilters,
    shiftCalendarMonth,
    setCalendarToday,
    upsertTask,
    updateTaskStatus,
    toggleTaskCollapsed,
    setAllCollapsed,
    deleteTask,
    addProject,
    updateProject,
    deleteProject,
    mergeAndUploadBundle,
  };
})(window);