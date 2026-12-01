/* Parser e gerador CSV padrão RFC-4180 (suporta vírgulas, aspas, quebras de linha e UTF-8 BOM) */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  function stripBOM(text) {
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  }

  function detectDelimiter(text) {
    const firstLine = text.split(/\r?\n/)[0] || "";
    if (firstLine.includes(";") && !firstLine.includes(",")) {
      return ";";
    }
    return ",";
  }

  function parseRawRows(text, delimiter) {
    const rows = [];
    let currentRow = [];
    let currentField = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentField += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentField += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          currentRow.push(currentField);
          currentField = "";
        } else if (ch === "\r" && next === "\n") {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = "";
          i++;
        } else if (ch === "\n" || ch === "\r") {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = "";
        } else {
          currentField += ch;
        }
      }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField);
      rows.push(currentRow);
    }

    return rows.filter((row) => !(row.length === 1 && row[0].trim() === ""));
  }

  function parseCSV(rawText) {
    if (!rawText || !rawText.trim()) return [];
    const clean = stripBOM(rawText);
    const delimiter = detectDelimiter(clean);
    const matrix = parseRawRows(clean, delimiter);
    if (matrix.length < 2) return [];

    const headers = matrix[0].map((h) => h.trim());
    const objects = [];

    for (let r = 1; r < matrix.length; r++) {
      const values = matrix[r];
      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        obj[headers[c]] = values[c] !== undefined ? values[c] : "";
      }
      objects.push(obj);
    }
    return objects;
  }

  function escapeCSVValue(value) {
    if (value === null || value === undefined) return "null";
    const str = String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function toCSV(headers, rows) {
    const lines = [headers.join(",")];
    for (const row of rows) {
      const line = headers.map((h) => escapeCSVValue(row[h])).join(",");
      lines.push(line);
    }
    return lines.join("\n") + "\n";
  }

  function parseNullable(val) {
    if (val === null || val === undefined) return null;
    const trimmed = String(val).trim();
    if (trimmed === "" || trimmed.toLowerCase() === "null") return null;
    return trimmed;
  }

  function parseBoolean(val) {
    return String(val).trim().toLowerCase() === "true";
  }

  CB.csvUtils = {
    parseCSV,
    toCSV,
    parseNullable,
    parseBoolean,
  };
})(window);