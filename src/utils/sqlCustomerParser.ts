export interface ParsedTableDataset {
  tableName: string;
  columns: string[];
  rows: string[][];
}

export type CustomerTargetField =
  | 'ignore'
  | 'name'
  | 'lastName'
  | 'dni'
  | 'phone'
  | 'email'
  | 'address'
  | 'notes'
  | 'creditLimit'
  | 'currentAccountBalance';

export const TARGET_FIELD_LABELS: Record<CustomerTargetField, string> = {
  ignore: 'Ignorar columna',
  name: 'Nombre (o Nombre completo)',
  lastName: 'Apellido (se suma al Nombre)',
  dni: 'DNI / CUIT / Documento',
  phone: 'Teléfono / WhatsApp',
  email: 'Email / Correo',
  address: 'Dirección / Domicilio',
  notes: 'Notas / Observaciones',
  creditLimit: 'Límite de Crédito',
  currentAccountBalance: 'Saldo Deudor Cta. Cte.',
};

const stripQuotes = (raw: string): string => {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('`') && trimmed.endsWith('`')) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
};

const cleanTableName = (raw: string): string => {
  const parts = raw.split('.').map((p) => stripQuotes(p));
  return parts[parts.length - 1] || 'clientes';
};

// Parse comma-separated SQL column list inside (...)
const parseColumnList = (rawCols: string): string[] => {
  return rawCols
    .split(',')
    .map((c) => stripQuotes(c))
    .filter(Boolean);
};

// Parse VALUES (...), (...) tuples safely without executing SQL
const parseValuesSection = (valuesText: string): string[][] => {
  const rows: string[][] = [];
  let i = 0;
  const len = valuesText.length;

  while (i < len) {
    // Find start of tuple '('
    while (i < len && valuesText[i] !== '(') {
      i++;
    }
    if (i >= len) break;
    i++; // skip '('

    const currentRow: string[] = [];
    let currentToken = '';
    let inString = false;
    let quoteChar = "'";
    let tokenWasQuoted = false;

    while (i < len) {
      const ch = valuesText[i];

      if (inString) {
        if (ch === '\\' && i + 1 < len) {
          const next = valuesText[i + 1];
          if (next === 'n') currentToken += '\n';
          else if (next === 'r') currentToken += '\r';
          else if (next === 't') currentToken += '\t';
          else currentToken += next;
          i += 2;
          continue;
        }
        // SQL standard doubled quote '' or ""
        if (ch === quoteChar && valuesText[i + 1] === quoteChar) {
          currentToken += quoteChar;
          i += 2;
          continue;
        }
        if (ch === quoteChar) {
          inString = false;
          i++;
          continue;
        }
        currentToken += ch;
        i++;
        continue;
      }

      if (ch === "'" || ch === '"') {
        inString = true;
        quoteChar = ch;
        tokenWasQuoted = true;
        i++;
        continue;
      }

      if (ch === ',') {
        const trimmed = currentToken.trim();
        currentRow.push(!tokenWasQuoted && /^null$/i.test(trimmed) ? '' : trimmed);
        currentToken = '';
        tokenWasQuoted = false;
        i++;
        continue;
      }

      if (ch === ')') {
        const trimmed = currentToken.trim();
        currentRow.push(!tokenWasQuoted && /^null$/i.test(trimmed) ? '' : trimmed);
        rows.push(currentRow);
        i++;
        break;
      }

      currentToken += ch;
      i++;
    }
  }

  return rows;
};

// Extract CREATE TABLE column names so INSERT INTO table VALUES (...) without column list still gets column headers
const extractCreateTableSchemas = (sqlText: string): Map<string, string[]> => {
  const map = new Map<string, string[]>();
  const createRegex =
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([^\s(]+)\s*\(([\s\S]*?)\)\s*(?:ENGINE|;|WITHOUT|STRICT|$)/gi;

  let match: RegExpExecArray | null;
  while ((match = createRegex.exec(sqlText)) !== null) {
    const tableName = cleanTableName(match[1]).toLowerCase();
    const body = match[2];
    const cols: string[] = [];

    // Split top-level lines/commas outside parentheses
    let depth = 0;
    let current = '';
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        cols.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) cols.push(current.trim());

    const colNames: string[] = [];
    for (const def of cols) {
      if (/^(PRIMARY|KEY|UNIQUE|INDEX|CONSTRAINT|FOREIGN|CHECK)\b/i.test(def)) continue;
      const firstToken = def.split(/\s+/)[0];
      if (firstToken) colNames.push(stripQuotes(firstToken));
    }
    if (colNames.length > 0) {
      map.set(tableName, colNames);
    }
  }
  return map;
};

// Parse SQL dump (INSERT INTO / COPY FROM stdin) or CSV/TSV
export const parseSqlOrCsvCustomers = (rawText: string): ParsedTableDataset[] => {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (!text) return [];

  // Strip SQL -- and /* */ comments outside strings roughly for cleaner statement splitting
  const cleanedSql = text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/^\s*--.*$/gm, '');

  const tableSchemas = extractCreateTableSchemas(cleanedSql);
  const datasetsMap = new Map<string, ParsedTableDataset>();

  // 1. Try SQL INSERT statements
  // Split by semicolon outside single-quoted strings
  const statements: string[] = [];
  let currentStmt = '';
  let inSingleQuote = false;
  for (let i = 0; i < cleanedSql.length; i++) {
    const ch = cleanedSql[i];
    if (ch === '\\' && inSingleQuote && i + 1 < cleanedSql.length) {
      currentStmt += ch + cleanedSql[i + 1];
      i++;
      continue;
    }
    if (ch === "'") {
      if (inSingleQuote && cleanedSql[i + 1] === "'") {
        currentStmt += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
    }
    if (ch === ';' && !inSingleQuote) {
      if (currentStmt.trim()) statements.push(currentStmt.trim());
      currentStmt = '';
    } else {
      currentStmt += ch;
    }
  }
  if (currentStmt.trim()) statements.push(currentStmt.trim());

  const insertRegex =
    /^INSERT\s+(?:IGNORE\s+)?(?:INTO\s+)?([^\s(]+)\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]+)$/i;

  for (const stmt of statements) {
    const match = insertRegex.exec(stmt);
    if (!match) continue;

    const tableName = cleanTableName(match[1]);
    const explicitCols = match[2] ? parseColumnList(match[2]) : null;
    const parsedRows = parseValuesSection(match[3]);
    if (parsedRows.length === 0) continue;

    const existing = datasetsMap.get(tableName);
    const colCount = Math.max(
      explicitCols?.length || 0,
      ...parsedRows.map((r) => r.length)
    );
    const schemaCols = tableSchemas.get(tableName.toLowerCase());
    const columns =
      explicitCols && explicitCols.length > 0
        ? explicitCols
        : schemaCols && schemaCols.length >= colCount
        ? schemaCols.slice(0, colCount)
        : Array.from({ length: colCount }, (_, idx) => `Columna ${idx + 1}`);

    if (!existing) {
      datasetsMap.set(tableName, {
        tableName,
        columns,
        rows: parsedRows,
      });
    } else {
      existing.rows.push(...parsedRows);
    }
  }

  // 2. Also check PostgreSQL COPY table (cols) FROM stdin; ... \.
  const copyRegex =
    /COPY\s+([^\s(]+)\s*(?:\(([^)]+)\))?\s*FROM\s+stdin\s*;([\s\S]*?)\n\\\./gi;
  let copyMatch: RegExpExecArray | null;
  while ((copyMatch = copyRegex.exec(text)) !== null) {
    const tableName = cleanTableName(copyMatch[1]);
    const cols = copyMatch[2] ? parseColumnList(copyMatch[2]) : [];
    const lines = copyMatch[3]
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
    const parsedRows = lines.map((line) =>
      line.split('\t').map((cell) => (cell === '\\N' ? '' : cell))
    );
    if (parsedRows.length > 0) {
      const colCount = Math.max(cols.length, ...parsedRows.map((r) => r.length));
      datasetsMap.set(tableName, {
        tableName,
        columns:
          cols.length > 0
            ? cols
            : Array.from({ length: colCount }, (_, idx) => `Columna ${idx + 1}`),
        rows: parsedRows,
      });
    }
  }

  if (datasetsMap.size > 0) {
    return Array.from(datasetsMap.values());
  }

  // 3. Fallback: CSV / TSV exported from SQL tools
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length >= 2) {
    const firstLine = lines[0];
    const sep =
      (firstLine.match(/;/g)?.length || 0) >= (firstLine.match(/,/g)?.length || 0)
        ? firstLine.includes('\t') && !firstLine.includes(';')
          ? '\t'
          : ';'
        : ',';

    const parseDelimitedLine = (line: string): string[] => {
      const result: string[] = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQ = !inQ;
          }
        } else if (ch === sep && !inQ) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      result.push(cur.trim());
      return result;
    };

    const headers = parseDelimitedLine(lines[0]).map((h, idx) => h || `Columna ${idx + 1}`);
    const rows = lines.slice(1).map(parseDelimitedLine);
    return [
      {
        tableName: 'clientes_csv',
        columns: headers,
        rows,
      },
    ];
  }

  return [];
};

export const pickBestCustomerDatasetIndex = (datasets: ParsedTableDataset[]): number => {
  if (datasets.length <= 1) return 0;
  let bestIdx = 0;
  let bestScore = -1;

  datasets.forEach((ds, idx) => {
    let score = 0;
    const tName = ds.tableName.toLowerCase();
    if (/client|custom|comprador|socios_cli/.test(tName)) score += 20;
    const joinedCols = ds.columns.join(' ').toLowerCase();
    if (/nombre|name|razon/.test(joinedCols)) score += 5;
    if (/dni|cuit|doc/.test(joinedCols)) score += 5;
    if (/tel|phone|cel|whatsapp/.test(joinedCols)) score += 4;
    if (/saldo|balance|deuda/.test(joinedCols)) score += 3;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  return bestIdx;
};

export const autoMapCustomerColumns = (
  columns: string[],
  sampleRows: string[][]
): CustomerTargetField[] => {
  const used = new Set<CustomerTargetField>();

  return columns.map((col, colIdx) => {
    const c = col.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (/^(id|pk|uuid|codigo_interno|user_uid)$/.test(c)) return 'ignore';

    if (!used.has('lastName') && /(apellido|last_?name|surname)/.test(c)) {
      used.add('lastName');
      return 'lastName';
    }
    if (!used.has('name') && /(nombre|razon_?social|cliente|full_?name|^name$)/.test(c)) {
      used.add('name');
      return 'name';
    }
    if (!used.has('dni') && /(dni|documento|cuit|cuil|cedula|rut|nro_?doc|tax_?id)/.test(c)) {
      used.add('dni');
      return 'dni';
    }
    if (!used.has('phone') && /(tel|cel|whatsapp|movil|phone|fono)/.test(c)) {
      used.add('phone');
      return 'phone';
    }
    if (!used.has('email') && /(email|correo|mail)/.test(c)) {
      used.add('email');
      return 'email';
    }
    if (!used.has('address') && /(dir|domicilio|calle|address|localidad|ciudad)/.test(c)) {
      used.add('address');
      return 'address';
    }
    if (!used.has('creditLimit') && /(limite|credit_?limit|tope)/.test(c)) {
      used.add('creditLimit');
      return 'creditLimit';
    }
    if (
      !used.has('currentAccountBalance') &&
      /(saldo|deuda|balance|cta_?cte|adeudado|amount_?due)/.test(c)
    ) {
      used.add('currentAccountBalance');
      return 'currentAccountBalance';
    }
    if (!used.has('notes') && /(nota|obs|coment|detalle|notes)/.test(c)) {
      used.add('notes');
      return 'notes';
    }

    // Positional/value heuristic when column headers are generic (Columna 1, Columna 2...)
    if (c.startsWith('columna ')) {
      const samples = sampleRows
        .slice(0, 5)
        .map((r) => (r[colIdx] || '').trim())
        .filter(Boolean);
      if (samples.some((s) => /@/.test(s)) && !used.has('email')) {
        used.add('email');
        return 'email';
      }
      if (
        samples.some((s) => /[a-zA-ZáéíóúñÁÉÍÓÚÑ]{2,}\s+[a-zA-ZáéíóúñÁÉÍÓÚÑ]{2,}/.test(s)) &&
        !used.has('name')
      ) {
        used.add('name');
        return 'name';
      }
    }

    return 'ignore';
  });
};

export const parseNumericFlexible = (raw: string): number => {
  if (!raw) return 0;
  let cleaned = raw.replace(/[^0-9.,-]/g, '').trim();
  if (!cleaned) return 0;
  // Handle European/Argentine 12.500,50 vs 12500.50
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    cleaned = parts[parts.length - 1].length <= 2 ? cleaned.replace(',', '.') : cleaned.replace(/,/g, '');
  }
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
};
