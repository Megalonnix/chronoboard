/* Visão 2: Quadro Kanban estilo Trello sincronizado com a Árvore e os CSVs */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  const COLUMNS = [
    { key: "not_started", title: "Não Iniciado" },
    { key: "ongoing", title: "Em Andamento" },
    { key: "finished", title: "Concluído" },
  ];

  let draggedTaskId = null;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderCard(task) {
    const proj = CB.store.getProjectById(task.project_id);
    const projColor = proj ? proj.color : "#3b82f6";
    const projName = proj ? proj.name : "Projeto";
    const parentTask = task.parent_id ? CB.store.getTaskById(task.parent_id) : null;
    const stats = CB.store.getTodoStats(task.id);

    const descText = (task.description || "").trim();
    const descHtml = descText
      ? `<p class="kanban-card-desc">${escapeHtml(descText)}</p>`
      : "";

    const labels = (task.labels || "")
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);

    const labelsHtml =
      labels.length > 0
        ? `<div class="kanban-card-labels">${labels
            .map((lbl) => `<span class="label-chip">${escapeHtml(lbl)}</span>`)
            .join("")}</div>`
        : "";

    const pct = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
    const allDone = stats.total > 0 && stats.done === stats.total;

    const progressBarHtml =
      stats.total > 0
        ? `<div class="kanban-progress-track">
             <div class="kanban-progress-fill ${allDone ? "all-done" : ""}" style="width:${pct}%"></div>
           </div>`
        : "";

    const todoBadgeHtml =
      stats.total > 0
        ? `<span class="kanban-todo-badge ${allDone ? "all-done" : ""}">☑ ${stats.done}/${stats.total}</span>`
        : "";

    const dateText =
      task.start_date === task.end_date
        ? CB.dateUtils.formatShortBR(task.start_date)
        : `${CB.dateUtils.formatShortBR(task.start_date)} → ${CB.dateUtils.formatShortBR(task.end_date)}`;

    return `
      <article
        class="kanban-card"
        draggable="true"
        data-task-id="${escapeHtml(task.id)}"
        style="border-left-color:${escapeHtml(projColor)}"
      >
        <div class="kanban-card-top">
          <span class="kanban-project-tag">
            <span class="project-dot" style="background:${escapeHtml(projColor)}"></span>
            ${escapeHtml(projName)}
          </span>
          <span class="status-pill status-${escapeHtml(task.status)}">
            ${task.status === "not_started" ? "A fazer" : task.status === "ongoing" ? "Ativo" : "Feito"}
          </span>
        </div>

        ${
          parentTask
            ? `<div class="kanban-parent-crumb" title="Subtarefa de ${escapeHtml(parentTask.title)}">
                 ↳ ${escapeHtml(parentTask.title)}
               </div>`
            : ""
        }

        <h4 class="kanban-card-title">${escapeHtml(task.title)}</h4>

        ${descHtml}
        ${labelsHtml}
        ${progressBarHtml}

        <div class="kanban-card-footer">
          <span class="kanban-dates">📅 ${dateText}</span>
          ${todoBadgeHtml}
        </div>
      </article>
    `;
  }

  function render(container) {
    const filteredTasks = CB.store.getFilteredTasks().sort((a, b) => {
      if (a.start_date !== b.start_date) {
        return (a.start_date || "").localeCompare(b.start_date || "");
      }
      return (a.end_date || "").localeCompare(b.end_date || "");
    });

    const columnsHtml = COLUMNS.map((col) => {
      const colTasks = filteredTasks.filter((t) => t.status === col.key);
      const cardsHtml =
        colTasks.length > 0
          ? colTasks.map(renderCard).join("")
          : `<div class="kanban-empty-col">Arraste cartões para cá ou adicione abaixo</div>`;

      return `
        <section class="kanban-column" data-status="${col.key}">
          <div class="kanban-column-header">
            <div class="kanban-column-title">
              <span class="status-pill status-${col.key}">${col.title}</span>
            </div>
            <span class="kanban-count">${colTasks.length}</span>
          </div>

          <div class="kanban-cards-list">
            ${cardsHtml}
          </div>

          <div class="kanban-column-footer">
            <button class="kanban-add-card-btn" data-new-status="${col.key}" type="button">
              + Nova tarefa aqui
            </button>
          </div>
        </section>
      `;
    }).join("");

    container.innerHTML = `<div class="kanban-board">${columnsHtml}</div>`;

    container.querySelectorAll(".kanban-card").forEach((card) => {
      card.addEventListener("click", () => {
        CB.taskModal.openEdit(card.dataset.taskId);
      });

      card.addEventListener("dragstart", (e) => {
        draggedTaskId = card.dataset.taskId;
        card.classList.add("dragging");
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", draggedTaskId);
        }
      });

      card.addEventListener("dragend", () => {
        card.classList.remove("dragging");
        draggedTaskId = null;
        container.querySelectorAll(".kanban-column").forEach((c) => c.classList.remove("drag-over"));
      });
    });

    container.querySelectorAll(".kanban-column").forEach((colEl) => {
      colEl.addEventListener("dragover", (e) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        colEl.classList.add("drag-over");
      });

      colEl.addEventListener("dragleave", (e) => {
        if (!colEl.contains(e.relatedTarget)) {
          colEl.classList.remove("drag-over");
        }
      });

      colEl.addEventListener("drop", async (e) => {
        e.preventDefault();
        colEl.classList.remove("drag-over");
        const taskId =
          draggedTaskId || (e.dataTransfer ? e.dataTransfer.getData("text/plain") : null);
        const newStatus = colEl.dataset.status;
        if (taskId && newStatus) {
          try {
            await CB.store.updateTaskStatus(taskId, newStatus);
          } catch (err) {
            CB.app.showToast(`Erro ao salvar status: ${err.message}`, "error");
          }
        }
      });
    });

    container.querySelectorAll("[data-new-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        CB.taskModal.openNew({ status: btn.dataset.newStatus });
      });
    });
  }

  CB.kanbanView = { render };
})(window);