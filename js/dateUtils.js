/* Utilitários de datas (YYYY-MM-DD sem desvios de fuso horário, régua e grade mensal) */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  const MONTHS_PT = [
    "janeiro",
    "fevereiro",
    "março",
    "abril",
    "maio",
    "junho",
    "julho",
    "agosto",
    "setembro",
    "outubro",
    "novembro",
    "dezembro",
  ];

  const MONTHS_SHORT_PT = [
    "jan",
    "fev",
    "mar",
    "abr",
    "mai",
    "jun",
    "jul",
    "ago",
    "set",
    "out",
    "nov",
    "dez",
  ];

  const WEEKDAYS_SHORT_PT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function todayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function parseISOParts(isoStr) {
    if (!isoStr || typeof isoStr !== "string") return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoStr.trim());
    if (!match) return null;
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    };
  }

  function toUTCDate(isoStr) {
    const parts = parseISOParts(isoStr);
    if (!parts) return null;
    return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  }

  function utcDateToISO(date) {
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
  }

  function addDays(isoStr, days) {
    const d = toUTCDate(isoStr);
    if (!d) return todayISO();
    d.setUTCDate(d.getUTCDate() + days);
    return utcDateToISO(d);
  }

  function diffDays(startISO, endISO) {
    const d1 = toUTCDate(startISO);
    const d2 = toUTCDate(endISO);
    if (!d1 || !d2) return 0;
    return Math.round((d2.getTime() - d1.getTime()) / 86400000);
  }

  function minISO(a, b) {
    return diffDays(a, b) >= 0 ? a : b;
  }

  function maxISO(a, b) {
    return diffDays(a, b) <= 0 ? a : b;
  }

  function formatShortBR(isoStr) {
    const p = parseISOParts(isoStr);
    if (!p) return "--/--";
    return `${pad2(p.day)}/${pad2(p.month)}`;
  }

  function formatFullBR(isoStr) {
    const p = parseISOParts(isoStr);
    if (!p) return "--/--/----";
    return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
  }

  function getMonthYearLabel(year, monthIndex0) {
    return `${MONTHS_PT[monthIndex0]} ${year}`;
  }

  function getDaysRange(startISO, endISO) {
    const total = diffDays(startISO, endISO);
    const today = todayISO();
    const list = [];

    for (let i = 0; i <= total; i++) {
      const iso = addDays(startISO, i);
      const d = toUTCDate(iso);
      const dow = d.getUTCDay();
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const dayNum = d.getUTCDate();

      list.push({
        iso,
        year: y,
        month: m,
        dayNum,
        monthKey: `${y}-${pad2(m + 1)}`,
        monthLabel: `${MONTHS_SHORT_PT[m]} ${y}`,
        weekdayIndex: dow,
        weekdayShort: WEEKDAYS_SHORT_PT[dow],
        isWeekend: dow === 0 || dow === 6,
        isToday: iso === today,
      });
    }
    return list;
  }

  /* Monta células para calendário mensal começando na Segunda-feira */
  function getMonthCalendarCells(year, monthIndex0) {
    const firstOfMonth = new Date(Date.UTC(year, monthIndex0, 1));
    const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();

    // Converte Domingo=0..Sábado=6 para Segunda=0..Domingo=6
    const firstDowMondayBased = (firstOfMonth.getUTCDay() + 6) % 7;
    const totalCells = Math.ceil((firstDowMondayBased + daysInMonth) / 7) * 7;
    const startGridISO = addDays(utcDateToISO(firstOfMonth), -firstDowMondayBased);
    const today = todayISO();

    const cells = [];
    for (let i = 0; i < totalCells; i++) {
      const iso = addDays(startGridISO, i);
      const d = toUTCDate(iso);
      const dow = d.getUTCDay();
      cells.push({
        iso,
        dayNum: d.getUTCDate(),
        month: d.getUTCMonth(),
        year: d.getUTCFullYear(),
        isCurrentMonth: d.getUTCMonth() === monthIndex0 && d.getUTCFullYear() === year,
        isWeekend: dow === 0 || dow === 6,
        isToday: iso === today,
      });
    }
    return cells;
  }

  CB.dateUtils = {
    todayISO,
    parseISOParts,
    addDays,
    diffDays,
    minISO,
    maxISO,
    formatShortBR,
    formatFullBR,
    getMonthYearLabel,
    getDaysRange,
    getMonthCalendarCells,
  };
})(window);