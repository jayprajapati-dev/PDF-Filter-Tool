export type ColumnRole = "filter" | "show" | "hide";

export interface ColumnConfig {
  key: string;
  originalLabel: string;
  label: string;
  role: ColumnRole;
  uniqueValues: string[];
}

export interface TableRow {
  [key: string]: string;
}

export type SortDirection = "asc" | "desc";

export interface SortState {
  key: string;
  direction: SortDirection;
}

export type FilterValues = Record<string, string[]>;

export function buildColumnConfigs(headers: string[], rows: string[][]): ColumnConfig[] {
  return headers.map((header, i) => {
    const values = rows.map((r) => (r[i] ?? "").trim()).filter((v) => v.length > 0);
    const uniqueValues = Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
    const isRepeating = uniqueValues.length > 0 && uniqueValues.length <= 15 && uniqueValues.length < values.length;
    const role: ColumnRole = isRepeating ? "filter" : "show";
    return {
      key: `col_${i}`,
      originalLabel: header,
      label: header,
      role,
      uniqueValues,
    };
  });
}

export function rowsToObjects(headers: string[], rows: string[][], columns: ColumnConfig[]): TableRow[] {
  return rows.map((row) => {
    const obj: TableRow = {};
    columns.forEach((col, i) => {
      obj[col.key] = (row[i] ?? "").trim();
    });
    return obj;
  });
}

export function applyFilters(
  data: TableRow[],
  filters: FilterValues,
  search: string,
  searchableKeys: string[],
): TableRow[] {
  let result = data;

  for (const [key, selected] of Object.entries(filters)) {
    if (selected.length === 0) continue;
    result = result.filter((row) => selected.includes(row[key] ?? ""));
  }

  if (search.trim()) {
    const q = search.trim().toLowerCase();
    result = result.filter((row) =>
      searchableKeys.some((key) => (row[key] ?? "").toLowerCase().includes(q)),
    );
  }

  return result;
}

export function sortRows(data: TableRow[], sort: SortState | null): TableRow[] {
  if (!sort) return data;
  const { key, direction } = sort;
  const copy = [...data];
  copy.sort((a, b) => {
    const av = a[key] ?? "";
    const bv = b[key] ?? "";
    const aNum = Number(av);
    const bNum = Number(bv);
    let cmp: number;
    if (!Number.isNaN(aNum) && !Number.isNaN(bNum) && av !== "" && bv !== "") {
      cmp = aNum - bNum;
    } else {
      cmp = av.localeCompare(bv);
    }
    return direction === "asc" ? cmp : -cmp;
  });
  return copy;
}

export function rowsToCsv(columns: ColumnConfig[], rows: TableRow[]): string {
  const visibleColumns = columns.filter((c) => c.role !== "hide");
  const escape = (val: string) => {
    if (val.includes(",") || val.includes('"') || val.includes("\n")) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };
  const header = visibleColumns.map((c) => escape(c.label)).join(",");
  const body = rows
    .map((row) => visibleColumns.map((c) => escape(row[c.key] ?? "")).join(","))
    .join("\n");
  return `${header}\n${body}`;
}

export function encodeFilterState(filters: FilterValues, search: string, sort: SortState | null): string {
  const params = new URLSearchParams();
  if (search) params.set("q", search);
  if (sort) params.set("sort", `${sort.key}:${sort.direction}`);
  for (const [key, values] of Object.entries(filters)) {
    if (values.length > 0) params.set(`f_${key}`, values.join("|"));
  }
  return params.toString();
}

export function decodeFilterState(search: string): {
  filters: FilterValues;
  search: string;
  sort: SortState | null;
} {
  const params = new URLSearchParams(search);
  const filters: FilterValues = {};
  let query = "";
  let sort: SortState | null = null;

  params.forEach((value, key) => {
    if (key === "q") {
      query = value;
    } else if (key === "sort") {
      const [sortKey, direction] = value.split(":");
      if (sortKey && (direction === "asc" || direction === "desc")) {
        sort = { key: sortKey, direction };
      }
    } else if (key.startsWith("f_")) {
      filters[key.slice(2)] = value.split("|").filter(Boolean);
    }
  });

  return { filters, search: query, sort };
}
