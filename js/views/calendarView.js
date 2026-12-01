/* Visão 3: Calendário Mensal sincronizado com todas as tarefas e checklists */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  const WEEKDAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function render(container) {
    const state = CB.store.getState();
    const { year, month } = state.calendarMonth;
    const monthTitle = CB.dateUtils.getMonthYearLabel(year, month);
    const cells = CB.dateUtils.getMonthCalendarCells(year, month);
    const filteredTasks = CB.store.getFilteredTasks().sort((a, b) => {
      if (a.start_date !== b.start_date) {
        return (a.start_date || "").localeCompare(b.start_date || "");
      }
      return (a.end_date || "").localeCompare(b.end_date || "");
    });

    const weekdaysHtml = WEEKDAYS.map((w) => `<div class="calendar-weekday">${w}</div>`).join("");

    const cellsHtml = cells
      .map((cell) => {
        const cls = ["calendar-cell"];
        if (cell.isWeekend) cls.push("is-weekend");
        if (!cell.isCurrentMonth) cls.push("is-outside-month");
        if (cell.isToday) cls.push("is-today");

        const dayTasks = filteredTasks.filter(
          (t) => t.start_date <= cell.iso && t.end_date >= cell.iso
        );

        const eventsHtml = dayTasks
          .map((t) => {
            const proj = CB.store.getProjectById(t.project_id);
            const projColor = proj ? proj.color : "#3b82f6";
            const projName = proj ? proj.name : "Projeto";
            const stats = CB.store.getTodoStats(t.id);
            const todoLabel = stats.total > 0 ? `${stats.done}/${stats.total}` : "";
            const isStart = t.start_date === cell.iso;
            const prefix = isStart ? "" : "↔ ";

            return `
              <div
                class="calendar-event-pill status-${escapeHtml(t.status)}"
                data-open-task="${escapeHtml(t.id)}"
                style="border-left-color:${escapeHtml(projColor)}"
                title="${escapeHtml(t.title)} (${escapeHtml(projName)}) — ${CB.dateUtils.formatFullBR(
                  t.start_date
                )} até ${CB.dateUtils.formatFullBR(t.end_date)}"
              >
                <span class="calendar-event-title">${prefix}${escapeHtml(t.title)}</span>
                ${todoLabel ? `<span class="calendar-event-todo">☑${todoLabel}</span>` : ""}
              </div>
            `;
          })
          .join("");

        return `
          <div class="${cls.join(" ")}">
            <div class="calendar-cell-header">
              <span class="calendar-day-num">${cell.dayNum}</span>
              <button
                class="calendar-day-add"
                data-add-date="${cell.iso}"
                type="button"
                title="Criar tarefa em ${CB.dateUtils.formatFullBR(cell.iso)}"
              >+</button>
            </div>
            <div class="calendar-events">${eventsHtml}</div>
          </div>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="calendar-shell">
        <div class="calendar-topbar">
          <div class="calendar-nav">
            <button id="cal-prev-month" class="btn btn-small btn-secondary" type="button" title="Mês anterior">‹</button>
            <h3 class="calendar-month-title">${escapeHtml(monthTitle)}</h3>
            <button id="cal-next-month" class="btn btn-small btn-secondary" type="button" title="Próximo mês">›</button>
            <button id="cal-today" class="btn btn-small btn-ghost" type="button">Hoje</button>
          </div>

          <div class="legend-items">
            <span class="legend-item"><span class="legend-swatch status-not_started"></span> Não Iniciado</span>
            <span class="legend-item"><span class="legend-swatch status-ongoing"></span> Em Andamento</span>
            <span class="legend-item"><span class="legend-swatch status-finished"></span> Concluído</span>
          </div>
        </div>

        <div class="calendar-weekdays">${weekdaysHtml}</div>
        <div class="calendar-grid">${cellsHtml}</div>
      </div>
    `;

    container.querySelector("#cal-prev-month")?.addEventListener("click", () => {
      CB.store.shiftCalendarMonth(-1);
    });

    container.querySelector("#cal-next-month")?.addEventListener("click", () => {
      CB.store.shiftCalendarMonth(1);
    });

    container.querySelector("#cal-today")?.addEventListener("click", () => {
      CB.store.setCalendarToday();
    });

    container.querySelectorAll("[data-open-task]").forEach((el) => {
      el.addEventListener("click", () => {
        CB.taskModal.openEdit(el.dataset.openTask);
      });
    });

    container.querySelectorAll("[data-add-date]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const iso = btn.dataset.addDate;
        CB.taskModal.openNew({ start_date: iso, end_date: iso });
      });
    });
  }

  CB.calendarView = { render };
})(window);