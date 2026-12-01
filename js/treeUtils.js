/* Utilitários de lista encadeada e montagem da árvore cronológica pai-filho */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  /* Ordena uma lista encadeada via ponteiro (ex: next_id ou next_project_id) com proteção contra ciclos */
  function orderLinkedList(items, nextKey = "next_id") {
    if (!items || items.length === 0) return [];

    const byId = new Map();
    const pointedTo = new Set();

    for (const item of items) {
      byId.set(item.id, item);
    }

    for (const item of items) {
      const nextId = item[nextKey];
      if (nextId && byId.has(nextId) && nextId !== item.id) {
        pointedTo.add(nextId);
      }
    }

    const heads = items.filter((item) => !pointedTo.has(item.id));
    const visited = new Set();
    const ordered = [];

    function walkFrom(startItem) {
      let current = startItem;
      while (current && !visited.has(current.id)) {
        visited.add(current.id);
        ordered.push(current);
        const nextId = current[nextKey];
        current = nextId ? byId.get(nextId) : null;
      }
    }

    for (const head of heads) {
      walkFrom(head);
    }

    // Garante que nós em ciclos isolados não desapareçam
    for (const item of items) {
      if (!visited.has(item.id)) {
        walkFrom(item);
      }
    }

    return ordered;
  }

  /* Retorna todos os IDs descendentes de uma tarefa (evita ciclos ao escolher Tarefa Pai) */
  function getDescendantIds(tasks, rootId) {
    const descendants = new Set();
    const childrenByParent = new Map();

    for (const t of tasks) {
      const pid = t.parent_id || null;
      if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
      childrenByParent.get(pid).push(t.id);
    }

    const stack = [...(childrenByParent.get(rootId) || [])];
    while (stack.length > 0) {
      const id = stack.pop();
      if (descendants.has(id)) continue;
      descendants.add(id);
      const kids = childrenByParent.get(id) || [];
      for (const k of kids) stack.push(k);
    }

    return descendants;
  }

  /* Constrói a árvore cronológica respeitando filtros e retornando linhas planas visíveis */
  function buildVisibleTreeRows(allTasks, options = {}) {
    const {
      projectId = "all",
      status = "all",
      search = "",
      projectOrder = new Map(),
    } = options;

    const searchNorm = (search || "").trim().toLowerCase();
    const hasFilter = status !== "all" || searchNorm.length > 0;

    // 1. Filtra por projeto primeiro (cada projeto tem sua própria árvore)
    const scopedTasks =
      projectId === "all"
        ? allTasks
        : allTasks.filter((t) => t.project_id === projectId);

    const byId = new Map(scopedTasks.map((t) => [t.id, t]));

    // 2. Verifica quais tarefas atendem ao filtro de status e busca
    function matchesFilter(task) {
      if (status !== "all" && task.status !== status) return false;
      if (searchNorm) {
        const inTitle = (task.title || "").toLowerCase().includes(searchNorm);
        const inLabels = (task.labels || "").toLowerCase().includes(searchNorm);
        if (!inTitle && !inLabels) return false;
      }
      return true;
    }

    const includedIds = new Set();
    if (!hasFilter) {
      for (const t of scopedTasks) includedIds.add(t.id);
    } else {
      // Inclui tarefas correspondentes e seus ancestrais para manter o contexto da árvore
      for (const t of scopedTasks) {
        if (matchesFilter(t)) {
          let curr = t;
          const guard = new Set();
          while (curr && !guard.has(curr.id)) {
            guard.add(curr.id);
            includedIds.add(curr.id);
            curr = curr.parent_id ? byId.get(curr.parent_id) : null;
          }
        }
      }
    }

    const activeTasks = scopedTasks.filter((t) => includedIds.has(t.id));
    const activeById = new Map(activeTasks.map((t) => [t.id, t]));

    // 3. Agrupa filhos por parent_id (evitando referências inválidas ou ciclos)
    const childrenMap = new Map();
    const roots = [];

    for (const t of activeTasks) {
      const validParent =
        t.parent_id &&
        t.parent_id !== t.id &&
        activeById.has(t.parent_id) &&
        t.project_id === activeById.get(t.parent_id).project_id;

      if (validParent) {
        if (!childrenMap.has(t.parent_id)) childrenMap.set(t.parent_id, []);
        childrenMap.get(t.parent_id).push(t);
      } else {
        roots.push(t);
      }
    }

    // 4. Ordena cada nível: cronologicamente por start_date e depois por next_id
    function sortSiblings(list, isRootLevel) {
      const linked = orderLinkedList(list, "next_id");
      const linkIndex = new Map(linked.map((item, idx) => [item.id, idx]));

      return [...list].sort((a, b) => {
        if (isRootLevel && projectId === "all") {
          const pa = projectOrder.get(a.project_id) ?? 9999;
          const pb = projectOrder.get(b.project_id) ?? 9999;
          // Se quiser misturar projetos cronologicamente, comente as 2 linhas abaixo;
          // mantendo desempate cronológico principal:
          if (a.start_date !== b.start_date) {
            return (a.start_date || "").localeCompare(b.start_date || "");
          }
          if (pa !== pb) return pa - pb;
        }
        if (a.start_date !== b.start_date) {
          return (a.start_date || "").localeCompare(b.start_date || "");
        }
        return (linkIndex.get(a.id) ?? 0) - (linkIndex.get(b.id) ?? 0);
      });
    }

    const rows = [];
    const visited = new Set();

    function traverse(task, depth, parentRowIndex) {
      if (visited.has(task.id)) return;
      visited.add(task.id);

      const rawChildren = childrenMap.get(task.id) || [];
      const sortedChildren = sortSiblings(rawChildren, false);
      const hasChildren = sortedChildren.length > 0;
      const isCollapsed = !hasFilter && Boolean(task.collapsed);

      const currentIndex = rows.length;
      rows.push({
        task,
        depth,
        hasChildren,
        isCollapsed,
        parentRowIndex,
        isDirectMatch: !hasFilter || matchesFilter(task),
      });

      if (hasChildren && !isCollapsed) {
        for (const child of sortedChildren) {
          traverse(child, depth + 1, currentIndex);
        }
      }
    }

    const sortedRoots = sortSiblings(roots, true);
    for (const root of sortedRoots) {
      traverse(root, 0, null);
    }

    return rows;
  }

  CB.treeUtils = {
    orderLinkedList,
    getDescendantIds,
    buildVisibleTreeRows,
  };
})(window);