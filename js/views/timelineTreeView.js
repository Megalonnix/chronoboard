/* Visão 1: Árvore Cronológica Horizontal + Régua de Calendário + Conectores SVG */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  const ROW_HEIGHT = 44;
  const ZOOM_WIDTHS = {
    day: 44,
    week: 28,
    month: 14,
  };

  const STATUS_LABELS = {
    not_started: "Não Iniciado",
    ongoing: "Em Andamento",
    finished: "Concluído",
  };

  let lastRangeStart = null;
  let lastDayWidth = 28;
  let savedScrollLeft = null;
  let savedScrollTop = null;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function computeTimelineBounds(rows) {
    const today = CB.dateUtils.todayISO();
    let minDate = today;
    let maxDate = today;

    for (const r of rows) {
      if (r.task.start_date) minDate = CB.dateUtils.minISO(minDate, r.task.start_date);
      if (r.task.end_date) maxDate = CB.dateUtils.maxISO(maxDate, r.task.end_date);
    }

    // Margem confortável antes e depois para visualização no calendário
    return {
      rangeStart: CB.dateUtils.addDays(minDate, -7),
      rangeEnd: CB.dateUtils.addDays(maxDate, 14),
    };
  }

  function groupMonths(days) {
    const groups = [];
    for (const d of days) {
      const last = groups[groups.length - 1];
      if (!last || last.monthKey !== d.monthKey) {
        groups.push({ monthKey: d.monthKey, label: d.monthLabel, count: 1 });
      } else {
        last.count++;
      }
    }
    return groups;
  }

  function render(container) {
    const prevScroll = container.querySelector(".timeline-scroll");
    if (prevScroll) {
      savedScrollLeft = prevScroll.scrollLeft;
      savedScrollTop = prevScroll.scrollTop;
    }

    const state = CB.store.getState();
    const dayWidth = ZOOM_WIDTHS[state.zoom] || 28;
    lastDayWidth = dayWidth;

    const rows = CB.treeUtils.buildVisibleTreeRows(state.tasks, {
      projectId: state.filters.projectId,
      status: state.filters.status,
      search: state.filters.search,
      projectOrder: CB.store.getProjectOrderMap(),
    });

    if (rows.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>Nenhuma tarefa encontrada</h3>
          <p>Ajuste os filtros acima ou clique em <strong>"+ Nova Tarefa"</strong> para começar sua árvore cronológica.</p>
        </div>
      `;
      return;
    }

    const { rangeStart, rangeEnd } = computeTimelineBounds(rows);
    lastRangeStart = rangeStart;

    const days = CB.dateUtils.getDaysRange(rangeStart, rangeEnd);
    const months = groupMonths(days);
    const totalTimelineWidth = days.length * dayWidth;
    const today = CB.dateUtils.todayISO();
    const todayIndex = CB.dateUtils.diffDays(rangeStart, today);
    const todayX = (todayIndex + 0.5) * dayWidth;

    // Cabeçalho da régua de meses e dias
    const monthsHtml = months
      .map(
        (m) =>
          `<div class="ruler-month-cell" style="width:${m.count * dayWidth}px">${escapeHtml(m.label)}</div>`
      )
      .join("");

    const daysHtml = days
      .map((d) => {
        const cls = ["ruler-day-cell"];
        if (d.isWeekend) cls.push("is-weekend");
        if (d.isToday) cls.push("is-today");

        let label = "";
        if (state.zoom === "day") {
          label = `<span>${d.weekdayShort.slice(0, 1)}</span><strong>${d.dayNum}</strong>`;
        } else if (state.zoom === "week") {
          label = `<span>${d.dayNum}</span>`;
        } else {
          // Zoom mês: exibe dias principais para não poluir
          label = d.dayNum === 1 || d.dayNum % 5 === 0 ? `<span>${d.dayNum}</span>` : "";
        }

        return `<div class="${cls.join(" ")}" style="width:${dayWidth}px" title="${CB.dateUtils.formatFullBR(d.iso)}">${label}</div>`;
      })
      .join("");

    // Colunas de fundo da grade
    const bgColsHtml = days
      .map((d) => {
        const cls = ["lane-day-col"];
        if (d.isWeekend) cls.push("is-weekend");
        if (d.isToday) cls.push("is-today");
        return `<div class="${cls.join(" ")}" style="width:${dayWidth}px"></div>`;
      })
      .join("");

    // Calcula coordenadas de cada barra para desenhar linhas SVG pai -> filho
    const barCoords = [];
    const rowsHtml = rows
      .map((row, idx) => {
        const t = row.task;
        const proj = CB.store.getProjectById(t.project_id);
        const projColor = proj ? proj.color : "#3b82f6";
        const projName = proj ? proj.name : "Projeto";
        const todoStats = CB.store.getTodoStats(t.id);

        const startOffset = CB.dateUtils.diffDays(rangeStart, t.start_date);
        const durationDays = Math.max(1, CB.dateUtils.diffDays(t.start_date, t.end_date) + 1);
        const barLeft = startOffset * dayWidth;
        const barWidth = Math.max(dayWidth - 2, durationDays * dayWidth - 2);

        barCoords[idx] = {
          left: barLeft,
          width: barWidth,
          centerY: idx * ROW_HEIGHT + ROW_HEIGHT / 2,
          bottomY: idx * ROW_HEIGHT + ROW_HEIGHT - 7,
        };

        const indentPx = 10 + row.depth * 18;
        const toggleHtml = row.hasChildren
          ? `<button class="tree-toggle-btn" data-toggle-id="${escapeHtml(t.id)}" type="button" title="${
              row.isCollapsed ? "Expandir subtarefas" : "Recolher subtarefas"
            }">${row.isCollapsed ? "▸" : "▾"}</button>`
          : `<span class="tree-toggle-spacer">•</span>`;

        const todoText = todoStats.total > 0 ? `☑ ${todoStats.done}/${todoStats.total}` : "";
        const isNarrow = barWidth < 110;

        const tooltip = [
          `${t.title} (${projName})`,
          `Status: ${STATUS_LABELS[t.status] || t.status}`,
          `Período: ${CB.dateUtils.formatFullBR(t.start_date)} até ${CB.dateUtils.formatFullBR(t.end_date)} (${durationDays}d)`,
          t.labels ? `Etiquetas: ${t.labels.replace(/\|/g, ", ")}` : "",
          todoStats.total > 0 ? `Checklist: ${todoStats.done}/${todoStats.total} concluídos` : "",
        ]
          .filter(Boolean)
          .join("\n");

        return `
          <div class="tree-timeline-row">
            <div class="tree-cell" style="padding-left:${indentPx}px">
              ${toggleHtml}
              <span class="project-dot" style="background:${escapeHtml(projColor)}" title="${escapeHtml(projName)}"></span>
              <span class="tree-node-title ${row.hasChildren ? "is-parent" : ""}" data-open-task="${escapeHtml(t.id)}" title="${escapeHtml(tooltip)}">
                ${escapeHtml(t.title)}
              </span>
              <div class="tree-row-actions">
                <button class="tree-add-sub-btn" data-add-child="${escapeHtml(t.id)}" type="button" title="Adicionar subtarefa dentro desta">+ Sub</button>
              </div>
            </div>

            <div class="timeline-lane" style="width:${totalTimelineWidth}px">
              <div class="lane-grid-bg">${bgColsHtml}</div>
              <div
                class="timeline-bar status-${escapeHtml(t.status)}"
                data-open-task="${escapeHtml(t.id)}"
                style="left:${barLeft}px; width:${barWidth}px; border-left-color:${escapeHtml(projColor)}"
                title="${escapeHtml(tooltip)}"
              >
                <span class="timeline-bar-text">${isNarrow ? "" : escapeHtml(t.title)}</span>
                ${todoText && !isNarrow ? `<span class="timeline-bar-todo">${todoText}</span>` : ""}
                ${
                  isNarrow
                    ? `<span class="timeline-bar-outside-label">${escapeHtml(t.title)}${
                        todoText ? ` (${todoText})` : ""
                      }</span>`
                    : ""
                }
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    // Monta caminhos SVG conectando pai -> filhos na linha do tempo
    const svgHeight = rows.length * ROW_HEIGHT;
    const paths = [];
    rows.forEach((row, idx) => {
      if (row.parentRowIndex === null || row.parentRowIndex === undefined) return;
      const pCoord = barCoords[row.parentRowIndex];
      const cCoord = barCoords[idx];
      if (!pCoord || !cCoord) return;

      const startX = pCoord.left + Math.min(18, pCoord.width / 3);
      const startY = pCoord.bottomY;
      const endX = cCoord.left;
      const endY = cCoord.centerY;

      if (endX >= startX + 8) {
        const midX = startX;
        paths.push(
          `<path class="tree-connector-path" d="M ${startX} ${startY} L ${midX} ${endY} L ${endX} ${endY}" />`
        );
      } else {
        // Caso o filho comece antes do pai na linha do tempo
        const elbowX = Math.max(4, endX - 10);
        paths.push(
          `<path class="tree-connector-path" d="M ${startX} ${startY} L ${startX} ${startY + 6} L ${elbowX} ${startY + 6} L ${elbowX} ${endY} L ${endX} ${endY}" />`
        );
      }
    });

    container.innerHTML = `
      <div class="timeline-shell">
        <div class="timeline-legend">
          <div class="legend-items">
            <span class="legend-item"><span class="legend-swatch status-not_started"></span> Não Iniciado</span>
            <span class="legend-item"><span class="legend-swatch status-ongoing"></span> Em Andamento</span>
            <span class="legend-item"><span class="legend-swatch status-finished"></span> Concluído</span>
          </div>
          <span>Dica: clique em qualquer barra ou título para editar datas, etiquetas e to-do list.</span>
        </div>

        <div class="timeline-scroll">
          <div class="timeline-canvas" style="width: calc(var(--tree-pane-width) + ${totalTimelineWidth}px)">
            <div class="timeline-header-row">
              <div class="tree-header-cell">
                <span>Árvore de Tarefas</span>
                <span>(${rows.length})</span>
              </div>
              <div class="ruler-container" style="width:${totalTimelineWidth}px">
                <div class="ruler-months">${monthsHtml}</div>
                <div class="ruler-days">${daysHtml}</div>
              </div>
            </div>

            <div class="timeline-body">
              <svg class="timeline-svg-layer" width="${totalTimelineWidth}" height="${svgHeight}">
                ${paths.join("")}
              </svg>

              ${
                todayIndex >= 0 && todayIndex <= days.length
                  ? `<div class="today-marker" style="left: calc(var(--tree-pane-width) + ${todayX}px)">
                       <span class="today-marker-tag">Hoje</span>
                     </div>`
                  : ""
              }

              ${rowsHtml}
            </div>
          </div>
        </div>
      </div>
    `;

    // Eventos de clique (abrir modal, expandir/recolher, criar subtarefa)
    container.querySelectorAll("[data-toggle-id]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        CB.store.toggleTaskCollapsed(btn.dataset.toggleId);
      });
    });

    container.querySelectorAll("[data-open-task]").forEach((el) => {
      el.addEventListener("click", () => {
        CB.taskModal.openEdit(el.dataset.openTask);
      });
    });

    container.querySelectorAll("[data-add-child]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const parentTask = CB.store.getTaskById(btn.dataset.addChild);
        if (parentTask) {
          CB.taskModal.openNew({
            project_id: parentTask.project_id,
            parent_id: parentTask.id,
            start_date: parentTask.start_date,
            end_date: parentTask.end_date,
          });
        }
      });
    });

    const scrollEl = container.querySelector(".timeline-scroll");
    if (scrollEl) {
      if (savedScrollLeft !== null) {
        scrollEl.scrollLeft = savedScrollLeft;
        scrollEl.scrollTop = savedScrollTop || 0;
      } else {
        scrollToToday(container, false);
      }
    }
  }

  function scrollToToday(container, smooth = true) {
    const scrollEl = container.querySelector(".timeline-scroll");
    if (!scrollEl || !lastRangeStart) return;
    const todayIndex = CB.dateUtils.diffDays(lastRangeStart, CB.dateUtils.todayISO());
    const targetX = Math.max(0, todayIndex * lastDayWidth - scrollEl.clientWidth * 0.25);
    scrollEl.scrollTo({ left: targetX, behavior: smooth ? "smooth" : "auto" });
  }

  CB.timelineTreeView = {
    render,
    scrollToToday,
  };
})(window);