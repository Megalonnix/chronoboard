/* Visão 4: Resumo de Desempenho, Progresso por Projeto e Radar de Prazos */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderRadarRow(task, badgeHtml) {
    const proj = CB.store.getProjectById(task.project_id);
    const projColor = proj ? proj.color : "#3b82f6";
    const projName = proj ? proj.name : "Projeto";
    const stats = CB.store.getTodoStats(task.id);
    const todoInfo = stats.total > 0 ? ` • ☑ ${stats.done}/${stats.total}` : "";

    return `
      <div class="radar-item" data-open-task="${escapeHtml(task.id)}" style="border-left-color:${escapeHtml(projColor)}">
        <div class="radar-item-info">
          <span class="radar-item-title">${escapeHtml(task.title)}</span>
          <span class="radar-item-meta">${escapeHtml(projName)} • Prazo: ${CB.dateUtils.formatFullBR(
            task.end_date
          )}${todoInfo}</span>
        </div>
        ${badgeHtml}
      </div>
    `;
  }

  function render(container) {
    const state = CB.store.getState();
    const tasks = CB.store.getFilteredTasks();
    const today = CB.dateUtils.todayISO();
    const soonLimit = CB.dateUtils.addDays(today, 3);

    const total = tasks.length;
    const notStarted = tasks.filter((t) => t.status === "not_started").length;
    const ongoing = tasks.filter((t) => t.status === "ongoing").length;
    const finished = tasks.filter((t) => t.status === "finished").length;
    const pctDone = total > 0 ? Math.round((finished / total) * 100) : 0;

    let todosTotal = 0;
    let todosDone = 0;
    for (const t of tasks) {
      const st = CB.store.getTodoStats(t.id);
      todosTotal += st.total;
      todosDone += st.done;
    }
    const pctTodos = todosTotal > 0 ? Math.round((todosDone / todosTotal) * 100) : 0;

    const lateTasks = tasks
      .filter((t) => t.status !== "finished" && t.end_date < today)
      .sort((a, b) => a.end_date.localeCompare(b.end_date));

    const soonTasks = tasks
      .filter((t) => t.status !== "finished" && t.end_date >= today && t.end_date <= soonLimit)
      .sort((a, b) => a.end_date.localeCompare(b.end_date));

    const visibleProjects =
      state.filters.projectId === "all"
        ? state.projects
        : state.projects.filter((p) => p.id === state.filters.projectId);

    const projectsHtml =
      visibleProjects.length > 0
        ? visibleProjects
            .map((p) => {
              const pTasks = tasks.filter((t) => t.project_id === p.id);
              const pTotal = pTasks.length;
              const pFin = pTasks.filter((t) => t.status === "finished").length;
              const pOng = pTasks.filter((t) => t.status === "ongoing").length;
              const pNot = pTasks.filter((t) => t.status === "not_started").length;
              const pPct = pTotal > 0 ? Math.round((pFin / pTotal) * 100) : 0;

              return `
                <div class="proj-stat-row">
                  <div class="proj-stat-top">
                    <span class="proj-stat-name">
                      <span class="project-dot" style="background:${escapeHtml(p.color)}"></span>
                      ${escapeHtml(p.name)}
                    </span>
                    <span class="proj-stat-pct">${pFin}/${pTotal} concluídas (${pPct}%)</span>
                  </div>
                  <div class="kpi-progress-track">
                    <div class="kpi-progress-fill" style="width:${pPct}%; background:${escapeHtml(p.color)}"></div>
                  </div>
                  <div class="proj-stat-breakdown">
                    <span>Não iniciadas: <strong>${pNot}</strong></span>
                    <span>• Em andamento: <strong>${pOng}</strong></span>
                    <span>• Concluídas: <strong>${pFin}</strong></span>
                  </div>
                </div>
              `;
            })
            .join("")
        : `<p class="dash-empty-note">Nenhum projeto cadastrado.</p>`;

    const lateHtml =
      lateTasks.length > 0
        ? lateTasks
            .map((t) => {
              const diff = CB.dateUtils.diffDays(t.end_date, today);
              const label = diff === 1 ? "1 dia de atraso" : `${diff} dias de atraso`;
              return renderRadarRow(t, `<span class="radar-badge-late">${label}</span>`);
            })
            .join("")
        : `<p class="dash-empty-note">Nenhuma tarefa atrasada!</p>`;

    const soonHtml =
      soonTasks.length > 0
        ? soonTasks
            .map((t) => {
              const diff = CB.dateUtils.diffDays(today, t.end_date);
              const label = diff === 0 ? "Vence hoje!" : diff === 1 ? "Amanhã" : `Em ${diff} dias`;
              return renderRadarRow(t, `<span class="radar-badge-soon">${label}</span>`);
            })
            .join("")
        : `<p class="dash-empty-note">Nenhuma tarefa vencendo nos próximos 3 dias.</p>`;

    container.innerHTML = `
      <div class="dashboard-shell">
        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-label">Total de Tarefas</span>
            <span class="kpi-value">${total}</span>
            <span class="kpi-sub">${notStarted} a fazer • ${ongoing} em andamento • ${finished} feitas</span>
          </div>

          <div class="kpi-card">
            <span class="kpi-label">Taxa de Conclusão</span>
            <span class="kpi-value">${pctDone}%</span>
            <div class="kpi-progress-track">
              <div class="kpi-progress-fill" style="width:${pctDone}%"></div>
            </div>
            <span class="kpi-sub">${finished} de ${total} tarefas finalizadas</span>
          </div>

          <div class="kpi-card">
            <span class="kpi-label">Passos (To-Do List)</span>
            <span class="kpi-value">${todosDone}/${todosTotal}</span>
            <div class="kpi-progress-track">
              <div class="kpi-progress-fill" style="width:${pctTodos}%"></div>
            </div>
            <span class="kpi-sub">${pctTodos}% dos passos concluídos</span>
          </div>

          <div class="kpi-card ${lateTasks.length > 0 ? "kpi-alert" : ""}">
            <span class="kpi-label">Tarefas Atrasadas</span>
            <span class="kpi-value">${lateTasks.length}</span>
            <span class="kpi-sub">${soonTasks.length} vencendo nos próximos 3 dias</span>
          </div>
        </div>

        <div class="dashboard-grid">
          <section class="dash-panel">
            <div class="dash-panel-header">
              <h3>Desempenho por Projeto</h3>
              <span class="kpi-sub">${visibleProjects.length} projeto(s)</span>
            </div>
            <div class="dash-panel-body">
              ${projectsHtml}
            </div>
          </section>

          <section class="dash-panel">
            <div class="dash-panel-header">
              <h3>Radar de Prazos (clique para abrir)</h3>
              <span class="kpi-sub">Hoje: ${CB.dateUtils.formatFullBR(today)}</span>
            </div>
            <div class="dash-panel-body">
              <div>
                <h4 class="radar-group-title is-late">Atrasadas (${lateTasks.length})</h4>
                <div class="radar-list">${lateHtml}</div>
              </div>
              <div>
                <h4 class="radar-group-title">Vencendo em até 3 dias (${soonTasks.length})</h4>
                <div class="radar-list">${soonHtml}</div>
              </div>
            </div>
          </section>
        </div>
      </div>
    `;

    container.querySelectorAll("[data-open-task]").forEach((el) => {
      el.addEventListener("click", () => {
        CB.taskModal.openEdit(el.dataset.openTask);
      });
    });
  }

  CB.dashboardView = { render };
})(window);