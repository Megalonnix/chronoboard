/* Leitura, gravação e espelhamento dos CSVs na pasta data/ (+ fallback Importar/Exportar) */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  const INDEX_HEADERS = [
    "id",
    "name",
    "folder",
    "color",
    "tasks_file",
    "todos_file",
    "next_project_id",
  ];

  const TASKS_HEADERS = [
    "id",
    "parent_id",
    "next_id",
    "title",
    "status",
    "start_date",
    "end_date",
    "labels",
    "collapsed",
  ];

  const TODOS_HEADERS = ["id", "task_id", "text", "done", "next_id"];

  let rootDirHandle = null;
  let mirrorDirHandle = null;
  let mode = "demo"; // 'demo' | 'connected' | 'readonly'

  function isDirectoryPickerSupported() {
    return typeof global.showDirectoryPicker === "function";
  }

  function getMode() {
    return mode;
  }

  function hasMirrorConnected() {
    return Boolean(mirrorDirHandle);
  }

  function disconnectMirror() {
    mirrorDirHandle = null;
  }

  async function readTextFile(dirHandle, fileName) {
    const fileHandle = await dirHandle.getFileHandle(fileName);
    const file = await fileHandle.getFile();
    return await file.text();
  }

  async function writeTextFile(dirHandle, fileName, content) {
    const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(content);
    await writable.close();
  }

  async function fileExists(dirHandle, fileName) {
    try {
      await dirHandle.getFileHandle(fileName);
      return true;
    } catch {
      return false;
    }
  }

  async function dirExists(dirHandle, dirName) {
    try {
      await dirHandle.getDirectoryHandle(dirName);
      return true;
    } catch {
      return false;
    }
  }

  function mapProjectRow(row) {
    const { parseNullable } = CB.csvUtils;
    return {
      id: (row.id || "").trim(),
      name: (row.name || "Sem Nome").trim(),
      folder: (row.folder || "").trim(),
      color: (row.color || "#3b82f6").trim(),
      tasks_file: (row.tasks_file || "tasks.csv").trim(),
      todos_file: (row.todos_file || "todos.csv").trim(),
      next_project_id: parseNullable(row.next_project_id),
    };
  }

  function mapTaskRow(row, projectId) {
    const { parseNullable, parseBoolean } = CB.csvUtils;
    return {
      id: (row.id || "").trim(),
      project_id: projectId,
      parent_id: parseNullable(row.parent_id),
      next_id: parseNullable(row.next_id),
      title: row.title || "Tarefa sem título",
      status: ["not_started", "ongoing", "finished"].includes(row.status)
        ? row.status
        : "not_started",
      start_date: (row.start_date || CB.dateUtils.todayISO()).trim(),
      end_date: (row.end_date || row.start_date || CB.dateUtils.todayISO()).trim(),
      labels: row.labels || "",
      collapsed: parseBoolean(row.collapsed),
    };
  }

  function mapTodoRow(row, projectId) {
    const { parseNullable, parseBoolean } = CB.csvUtils;
    return {
      id: (row.id || "").trim(),
      project_id: projectId,
      task_id: (row.task_id || "").trim(),
      text: row.text || "",
      done: parseBoolean(row.done),
      next_id: parseNullable(row.next_id),
    };
  }

  function buildIndexCSV(projects) {
    const rows = projects.map((p, idx) => ({
      id: p.id,
      name: p.name,
      folder: p.folder,
      color: p.color,
      tasks_file: p.tasks_file,
      todos_file: p.todos_file,
      next_project_id: idx < projects.length - 1 ? projects[idx + 1].id : "null",
    }));
    return CB.csvUtils.toCSV(INDEX_HEADERS, rows);
  }

  function buildTasksCSV(projectTasks) {
    const rows = projectTasks.map((t) => ({
      id: t.id,
      parent_id: t.parent_id || "null",
      next_id: t.next_id || "null",
      title: t.title,
      status: t.status,
      start_date: t.start_date,
      end_date: t.end_date,
      labels: t.labels || "",
      collapsed: t.collapsed ? "true" : "false",
    }));
    return CB.csvUtils.toCSV(TASKS_HEADERS, rows);
  }

  function buildTodosCSV(projectTodos) {
    const rows = projectTodos.map((td) => ({
      id: td.id,
      task_id: td.task_id,
      text: td.text,
      done: td.done ? "true" : "false",
      next_id: td.next_id || "null",
    }));
    return CB.csvUtils.toCSV(TODOS_HEADERS, rows);
  }

  async function pickDataDirectoryHandle() {
    if (!isDirectoryPickerSupported()) {
      throw new Error(
        "Seu navegador não suporta gravação direta em pastas locais. Use Chrome, Edge ou Brave, ou use o botão 'Exportar CSVs'."
      );
    }

    let picked = await global.showDirectoryPicker({ mode: "readwrite" });

    // Se o usuário selecionou chronoboard/ em vez de chronoboard/data/, entra em data/
    if (!(await fileExists(picked, "index.csv")) && (await dirExists(picked, "data"))) {
      picked = await picked.getDirectoryHandle("data");
    }

    const perm = await picked.requestPermission({ mode: "readwrite" });
    if (perm !== "granted") {
      throw new Error("Permissão de leitura/gravação na pasta foi negada.");
    }
    return picked;
  }

  /* Modo offline/local: conecta com a pasta data/ e lê os CSVs */
  async function openDataDirectory() {
    const picked = await pickDataDirectoryHandle();
    rootDirHandle = picked;

    if (!(await fileExists(rootDirHandle, "index.csv"))) {
      await writeTextFile(rootDirHandle, "index.csv", CB.csvUtils.toCSV(INDEX_HEADERS, []));
    }

    const indexText = await readTextFile(rootDirHandle, "index.csv");
    const rawProjects = CB.csvUtils.parseCSV(indexText).map(mapProjectRow);
    const projects = CB.treeUtils.orderLinkedList(rawProjects, "next_project_id");

    const allTasks = [];
    const allTodos = [];

    for (const proj of projects) {
      if (!proj.folder) continue;
      const projDir = await rootDirHandle.getDirectoryHandle(proj.folder, { create: true });

      if (!(await fileExists(projDir, proj.tasks_file))) {
        await writeTextFile(projDir, proj.tasks_file, CB.csvUtils.toCSV(TASKS_HEADERS, []));
      }
      if (!(await fileExists(projDir, proj.todos_file))) {
        await writeTextFile(projDir, proj.todos_file, CB.csvUtils.toCSV(TODOS_HEADERS, []));
      }

      const tasksText = await readTextFile(projDir, proj.tasks_file);
      const todosText = await readTextFile(projDir, proj.todos_file);

      allTasks.push(
        ...CB.csvUtils
          .parseCSV(tasksText)
          .map((r) => mapTaskRow(r, proj.id))
          .filter((t) => t.id)
      );

      allTodos.push(
        ...CB.csvUtils
          .parseCSV(todosText)
          .map((r) => mapTodoRow(r, proj.id))
          .filter((td) => td.id)
      );
    }

    mode = "connected";
    return { projects, tasks: allTasks, todos: allTodos };
  }

  /* Modo Nuvem -> Espelho Local (Opção A): conecta pasta data/ e espelha tudo */
  async function connectMirrorDirectory() {
    mirrorDirHandle = await pickDataDirectoryHandle();
    return true;
  }

  async function writeMirrorSnapshot(projects, tasks, todos) {
    if (!mirrorDirHandle) return false;

    const currentFolders = new Set(projects.map((p) => p.folder).filter(Boolean));

    // Remove somente subpastas que pertenciam ao index.csv antigo e foram excluídas da nuvem
    if (await fileExists(mirrorDirHandle, "index.csv")) {
      try {
        const oldIndex = await readTextFile(mirrorDirHandle, "index.csv");
        const oldProjects = CB.csvUtils.parseCSV(oldIndex).map(mapProjectRow);
        for (const oldP of oldProjects) {
          if (oldP.folder && !currentFolders.has(oldP.folder)) {
            try {
              await mirrorDirHandle.removeEntry(oldP.folder, { recursive: true });
            } catch {
              // ignora se já não existir
            }
          }
        }
      } catch {
        // segue normalmente se index antigo estiver vazio/ilegível
      }
    }

    await writeTextFile(mirrorDirHandle, "index.csv", buildIndexCSV(projects));

    for (const proj of projects) {
      if (!proj.folder) continue;
      const projDir = await mirrorDirHandle.getDirectoryHandle(proj.folder, { create: true });
      const pTasks = tasks.filter((t) => t.project_id === proj.id);
      const pTodos = todos.filter((td) => td.project_id === proj.id);
      await writeTextFile(projDir, proj.tasks_file, buildTasksCSV(pTasks));
      await writeTextFile(projDir, proj.todos_file, buildTodosCSV(pTodos));
    }

    return true;
  }

  /* Salva o arquivo data/index.csv (modo local) */
  async function saveIndex(projects) {
    if (mode !== "connected" || !rootDirHandle) return false;
    await writeTextFile(rootDirHandle, "index.csv", buildIndexCSV(projects));
    return true;
  }

  /* Salva tasks.csv e todos.csv de um projeto específico (modo local) */
  async function saveProjectFiles(project, projectTasks, projectTodos) {
    if (mode !== "connected" || !rootDirHandle) return false;
    const projDir = await rootDirHandle.getDirectoryHandle(project.folder, { create: true });
    await writeTextFile(projDir, project.tasks_file, buildTasksCSV(projectTasks));
    await writeTextFile(projDir, project.todos_file, buildTodosCSV(projectTodos));
    return true;
  }

  /* Remove a subpasta do projeto excluído dentro de data/ (modo local) */
  async function deleteProjectFolder(folderName) {
    if (mode !== "connected" || !rootDirHandle || !folderName) return false;
    try {
      await rootDirHandle.removeEntry(folderName, { recursive: true });
      return true;
    } catch (err) {
      if (err && err.name === "NotFoundError") return false;
      throw err;
    }
  }

  /* Importa uma pasta selecionada via <input webkitdirectory> */
  async function importFromFileList(fileList, keepCurrentMode = false) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return null;

    const findBySuffix = (suffix) =>
      files.find((f) => f.webkitRelativePath.replace(/\\/g, "/").endsWith(suffix));

    const indexFile = findBySuffix("/index.csv") || files.find((f) => f.name === "index.csv");
    if (!indexFile) {
      throw new Error("Arquivo index.csv não encontrado na pasta selecionada.");
    }

    const indexText = await indexFile.text();
    const rawProjects = CB.csvUtils.parseCSV(indexText).map(mapProjectRow);
    const projects = CB.treeUtils.orderLinkedList(rawProjects, "next_project_id");

    const allTasks = [];
    const allTodos = [];

    for (const proj of projects) {
      const tFile = findBySuffix(`/${proj.folder}/${proj.tasks_file}`);
      const tdFile = findBySuffix(`/${proj.folder}/${proj.todos_file}`);

      if (tFile) {
        const tText = await tFile.text();
        allTasks.push(
          ...CB.csvUtils
            .parseCSV(tText)
            .map((r) => mapTaskRow(r, proj.id))
            .filter((t) => t.id)
        );
      }

      if (tdFile) {
        const tdText = await tdFile.text();
        allTodos.push(
          ...CB.csvUtils
            .parseCSV(tdText)
            .map((r) => mapTodoRow(r, proj.id))
            .filter((td) => td.id)
        );
      }
    }

    if (!keepCurrentMode) {
      rootDirHandle = null;
      mode = "readonly";
    }
    return { projects, tasks: allTasks, todos: allTodos };
  }

  function triggerDownload(filename, content) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* Exporta todos os CSVs para backup manual */
  function exportAllCSVs(projects, tasks, todos) {
    const downloads = [{ name: "index.csv", content: buildIndexCSV(projects) }];

    for (const proj of projects) {
      const pTasks = tasks.filter((t) => t.project_id === proj.id);
      const pTodos = todos.filter((td) => td.project_id === proj.id);

      downloads.push({
        name: `${proj.folder}__${proj.tasks_file}`,
        content: buildTasksCSV(pTasks),
      });
      downloads.push({
        name: `${proj.folder}__${proj.todos_file}`,
        content: buildTodosCSV(pTodos),
      });
    }

    downloads.forEach((item, idx) => {
      setTimeout(() => triggerDownload(item.name, item.content), idx * 200);
    });
  }

  CB.csvStorage = {
    isDirectoryPickerSupported,
    getMode,
    hasMirrorConnected,
    disconnectMirror,
    openDataDirectory,
    connectMirrorDirectory,
    writeMirrorSnapshot,
    saveIndex,
    saveProjectFiles,
    deleteProjectFolder,
    importFromFileList,
    exportAllCSVs,
  };
})(window);