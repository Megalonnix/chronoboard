/* Camada de autenticação, recuperação de senha e persistência na nuvem via Supabase */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  let client = null;
  let currentUser = null;

  /* Garante apenas a raiz https://xxxx.supabase.co (remove /rest/v1 se colado por engano) */
  function sanitizeSupabaseUrl(rawUrl) {
    const trimmed = (rawUrl || "").trim();
    if (!trimmed) return "";
    try {
      return new URL(trimmed).origin;
    } catch {
      return trimmed.replace(/\/rest\/v1.*$/i, "").replace(/\/+$/, "");
    }
  }

  function isConfigured() {
    const cfg = CB.cloudConfig || {};
    const url = sanitizeSupabaseUrl(cfg.SUPABASE_URL);
    const key = (cfg.SUPABASE_ANON_KEY || "").trim();
    return (
      typeof global.supabase !== "undefined" &&
      url.startsWith("https://") &&
      !url.includes("COLE_AQUI") &&
      key.length > 15 &&
      !key.includes("COLE_AQUI")
    );
  }

  function getClient() {
    if (client) return client;
    if (!isConfigured()) return null;

    const cfg = CB.cloudConfig;
    const cleanUrl = sanitizeSupabaseUrl(cfg.SUPABASE_URL);
    const storageObj =
      cfg.AUTH_STORAGE_MODE === "session" ? global.sessionStorage : global.localStorage;

    client = global.supabase.createClient(cleanUrl, cfg.SUPABASE_ANON_KEY.trim(), {
      auth: {
        storage: storageObj,
        persistSession: true,
        autoRefreshToken: true,
      },
    });
    return client;
  }

  async function initSession() {
    const sb = getClient();
    if (!sb) return null;
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    currentUser = data?.session?.user || null;
    return currentUser;
  }

  function onPasswordRecovery(callback) {
    const sb = getClient();
    if (!sb) return;
    sb.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        currentUser = session?.user || currentUser;
        callback(currentUser);
      }
    });
  }

  function getUser() {
    return currentUser;
  }

  function isSignedIn() {
    return Boolean(currentUser);
  }

  async function signIn(email, password) {
    const sb = getClient();
    if (!sb) throw new Error("Supabase não está configurado em js/cloudConfig.js.");
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    currentUser = data.user;
    return currentUser;
  }

  async function signUp(email, password) {
    const sb = getClient();
    if (!sb) throw new Error("Supabase não está configurado em js/cloudConfig.js.");
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) throw error;
    currentUser = data.session ? data.user : null;
    return {
      user: data.user,
      needsEmailConfirmation: !data.session,
    };
  }

  async function resetPassword(email) {
    const sb = getClient();
    if (!sb) throw new Error("Supabase não está configurado em js/cloudConfig.js.");
    const options = {};
    if (global.location && global.location.protocol.startsWith("http")) {
      options.redirectTo = global.location.href.split("#")[0];
    }
    const { error } = await sb.auth.resetPasswordForEmail(email, options);
    if (error) throw error;
  }

  async function updatePassword(newPassword) {
    const sb = getClient();
    if (!sb) throw new Error("Supabase não está configurado em js/cloudConfig.js.");
    const { data, error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
    if (data?.user) currentUser = data.user;
    return currentUser;
  }

  async function signOut() {
    const sb = getClient();
    if (sb) {
      await sb.auth.signOut();
    }
    currentUser = null;
  }

  function requireUserId() {
    if (!currentUser) throw new Error("Usuário não autenticado.");
    return currentUser.id;
  }

  async function loadAllData() {
    const sb = getClient();
    const userId = requireUserId();

    const [projRes, taskRes, todoRes] = await Promise.all([
      sb.from("projects").select("*").eq("user_id", userId),
      sb.from("tasks").select("*").eq("user_id", userId),
      sb.from("todos").select("*").eq("user_id", userId),
    ]);

    if (projRes.error) throw projRes.error;
    if (taskRes.error) throw taskRes.error;
    if (todoRes.error) throw todoRes.error;

    const rawProjects = (projRes.data || []).map((p) => ({
      id: p.id,
      name: p.name,
      folder: p.folder,
      color: p.color || "#3b82f6",
      tasks_file: p.tasks_file || "tasks.csv",
      todos_file: p.todos_file || "todos.csv",
      next_project_id: p.next_project_id || null,
    }));

    const projects = CB.treeUtils.orderLinkedList(rawProjects, "next_project_id");

    const tasks = (taskRes.data || []).map((t) => ({
      id: t.id,
      project_id: t.project_id,
      parent_id: t.parent_id || null,
      next_id: t.next_id || null,
      title: t.title,
      description: t.description || "",
      status: t.status || "not_started",
      start_date: t.start_date,
      end_date: t.end_date,
      labels: t.labels || "",
      collapsed: Boolean(t.collapsed),
    }));

    const todos = (todoRes.data || []).map((td) => ({
      id: td.id,
      project_id: td.project_id,
      task_id: td.task_id,
      text: td.text,
      done: Boolean(td.done),
      next_id: td.next_id || null,
    }));

    return { projects, tasks, todos };
  }

  async function upsertProjects(projects) {
    if (!projects || projects.length === 0) return;
    const sb = getClient();
    const userId = requireUserId();
    const now = new Date().toISOString();

    const rows = projects.map((p) => ({
      id: p.id,
      user_id: userId,
      name: p.name,
      folder: p.folder,
      color: p.color || "#3b82f6",
      tasks_file: p.tasks_file || "tasks.csv",
      todos_file: p.todos_file || "todos.csv",
      next_project_id: p.next_project_id || null,
      updated_at: now,
    }));

    const { error } = await sb.from("projects").upsert(rows, { onConflict: "user_id,id" });
    if (error) throw error;
  }

  async function deleteProject(projectId) {
    const sb = getClient();
    const userId = requireUserId();
    const { error } = await sb
      .from("projects")
      .delete()
      .eq("user_id", userId)
      .eq("id", projectId);
    if (error) throw error;
  }

  async function upsertTasks(tasks) {
    if (!tasks || tasks.length === 0) return;
    const sb = getClient();
    const userId = requireUserId();
    const now = new Date().toISOString();

    const rows = tasks.map((t) => ({
      id: t.id,
      user_id: userId,
      project_id: t.project_id,
      parent_id: t.parent_id || null,
      next_id: t.next_id || null,
      title: t.title,
      description: t.description || "",
      status: t.status || "not_started",
      start_date: t.start_date,
      end_date: t.end_date,
      labels: t.labels || "",
      collapsed: Boolean(t.collapsed),
      updated_at: now,
    }));

    const { error } = await sb.from("tasks").upsert(rows, { onConflict: "user_id,id" });
    if (error) throw error;
  }

  async function deleteTasksByIds(taskIds) {
    if (!taskIds || taskIds.length === 0) return;
    const sb = getClient();
    const userId = requireUserId();
    const { error } = await sb
      .from("tasks")
      .delete()
      .eq("user_id", userId)
      .in("id", taskIds);
    if (error) throw error;
  }

  async function replaceTodosForTask(taskId, todos) {
    const sb = getClient();
    const userId = requireUserId();

    const { error: delErr } = await sb
      .from("todos")
      .delete()
      .eq("user_id", userId)
      .eq("task_id", taskId);
    if (delErr) throw delErr;

    if (!todos || todos.length === 0) return;
    const now = new Date().toISOString();
    const rows = todos.map((td) => ({
      id: td.id,
      user_id: userId,
      project_id: td.project_id,
      task_id: td.task_id,
      text: td.text,
      done: Boolean(td.done),
      next_id: td.next_id || null,
      updated_at: now,
    }));

    const { error: insErr } = await sb.from("todos").upsert(rows, { onConflict: "user_id,id" });
    if (insErr) throw insErr;
  }

  async function importBundle({ projects, tasks, todos }) {
    const sb = getClient();
    const userId = requireUserId();
    const now = new Date().toISOString();

    if (projects && projects.length > 0) {
      await upsertProjects(projects);
    }
    if (tasks && tasks.length > 0) {
      await upsertTasks(tasks);
    }
    if (todos && todos.length > 0) {
      const rows = todos.map((td) => ({
        id: td.id,
        user_id: userId,
        project_id: td.project_id,
        task_id: td.task_id,
        text: td.text,
        done: Boolean(td.done),
        next_id: td.next_id || null,
        updated_at: now,
      }));
      const { error } = await sb.from("todos").upsert(rows, { onConflict: "user_id,id" });
      if (error) throw error;
    }
  }

  CB.cloudStorage = {
    isConfigured,
    initSession,
    onPasswordRecovery,
    getUser,
    isSignedIn,
    signIn,
    signUp,
    resetPassword,
    updatePassword,
    signOut,
    loadAllData,
    upsertProjects,
    deleteProject,
    upsertTasks,
    deleteTasksByIds,
    replaceTodosForTask,
    importBundle,
  };
})(window);