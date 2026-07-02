import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface ColumnBoundaryDebug {
  headerItems: Array<{ str: string; x: number }>;
  anchors: number[];
  pageWidth: number;
}

export interface ParsedTable {
  headers: string[];
  rows: string[][];
  pageCount: number;
  debugBoundaries?: ColumnBoundaryDebug;
}

export type PdfParseErrorCode = "no-text" | "no-table" | "corrupt" | "password";

export class PdfParseError extends Error {
  code: PdfParseErrorCode;
  constructor(code: PdfParseErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "PdfParseError";
  }
}

export type ParseStep = "reading" | "detecting-tables" | "detecting-columns" | "done";

interface TextItem {
  str: string;
  x: number;
  y: number;
  width: number;
}

interface Line {
  page: number;
  y: number;
  items: TextItem[];
}

interface GridRow {
  page: number;
  y: number;
  cells: string[];
  occupied: number;
}

const Y_TOLERANCE = 3;

function groupItemsIntoLines(items: TextItem[], page: number): Line[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Line[] = [];
  let current: TextItem[] = [];
  let currentY: number | null = null;

  for (const item of sorted) {
    if (currentY === null || Math.abs(item.y - currentY) <= Y_TOLERANCE) {
      current.push(item);
      currentY = currentY === null ? item.y : currentY;
    } else {
      if (current.length > 0 && currentY !== null) lines.push({ page, y: currentY, items: current });
      current = [item];
      currentY = item.y;
    }
  }
  if (current.length > 0 && currentY !== null) lines.push({ page, y: currentY, items: current });
  return lines;
}

/**
 * Derive column anchors directly from a header line's text items.
 *
 * The header row in a well-formed PDF table has one text item per column,
 * each positioned at that column's left edge. We use these x-coordinates
 * directly as anchors — no adaptive clustering needed, which eliminates
 * the "too wide / too narrow threshold" problem entirely.
 *
 * Items within 6 px of each other are considered the same column (multi-glyph
 * rendering of one word) and are averaged together.
 */
function anchorsFromItems(items: TextItem[]): number[] {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const anchors: number[] = [];
  const groups: number[][] = [];

  for (const item of sorted) {
    const lastGroup = groups[groups.length - 1];
    if (!lastGroup || item.x - lastGroup[lastGroup.length - 1]! > 6) {
      groups.push([item.x]);
    } else {
      lastGroup.push(item.x);
    }
  }

  for (const group of groups) {
    anchors.push(group.reduce((a, b) => a + b, 0) / group.length);
  }

  return anchors;
}

/**
 * Assign a text item at position x to a column using zone boundaries.
 *
 * The zone boundary between column i and i+1 is the midpoint between their
 * anchors. This is more geometrically correct than "nearest anchor" because
 * it correctly handles wide vs narrow columns without requiring any tuning.
 */
function assignToColumn(x: number, anchors: number[]): number {
  for (let i = 0; i < anchors.length - 1; i++) {
    const boundary = (anchors[i]! + anchors[i + 1]!) / 2;
    if (x < boundary) return i;
  }
  return anchors.length - 1;
}

function buildGridRow(line: Line, anchors: number[]): GridRow {
  const cells = new Array<string>(anchors.length).fill("");
  for (const item of [...line.items].sort((a, b) => a.x - b.x)) {
    const colIndex = assignToColumn(item.x, anchors);
    cells[colIndex] = cells[colIndex] ? `${cells[colIndex]} ${item.str}`.trim() : item.str.trim();
  }
  const occupied = cells.filter((c: string) => c.trim().length > 0).length;
  return { page: line.page, y: line.y, cells, occupied };
}

function looksLikeHeaderItems(items: TextItem[]): boolean {
  if (items.length === 0) return false;
  return items.every((item) => {
    const s = item.str.trim();
    return s.length > 0 && s.length <= 30 && !/\d{4,}/.test(s);
  });
}

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Find the header line from page-1 lines.
 *
 * Strategy:
 *  1. Look only at page 1 lines with ≥ 2 items.
 *  2. Walk down from the top; the first line where every item looks like
 *     a column label (short, no big numbers) is the header.
 *  3. If the very next line is also header-like AND close in y (wrapped
 *     two-line header), merge it in so we capture all column anchors.
 *
 * Returns the merged set of TextItems for the header.
 */
function findHeaderItems(page1Lines: Line[]): { items: TextItem[]; consumedLines: number } {
  const candidateLines = page1Lines.filter((l) => l.items.length >= 2);

  let headerIndex = -1;
  for (let i = 0; i < candidateLines.length; i++) {
    if (looksLikeHeaderItems(candidateLines[i]!.items)) {
      headerIndex = i;
      break;
    }
  }
  if (headerIndex === -1) headerIndex = 0;

  const primary = candidateLines[headerIndex]!;
  let mergedItems = [...primary.items];
  let consumed = 1;

  const next = candidateLines[headerIndex + 1];
  if (next) {
    const yGap = next.y - primary.y;
    if (yGap < 20 && looksLikeHeaderItems(next.items)) {
      mergedItems = [...mergedItems, ...next.items];
      consumed = 2;
    }
  }

  return { items: mergedItems, consumedLines: consumed };
}

export async function parsePdfToTable(
  file: File,
  onProgress: (step: ParseStep, percent: number) => void,
): Promise<ParsedTable> {
  onProgress("reading", 10);

  const arrayBuffer = await file.arrayBuffer();

  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  } catch (err: unknown) {
    const name = (err as { name?: string })?.name;
    if (name === "PasswordException") {
      throw new PdfParseError("password", "This PDF is password protected.");
    }
    throw new PdfParseError("corrupt", "This PDF file appears to be corrupt or unreadable.");
  }

  const pageCount = pdf.numPages;
  onProgress("reading", 25);

  const allLines: Line[] = [];
  let totalTextLength = 0;
  const pagesToScan = Math.min(pageCount, 60);
  let page1Width = 612;

  for (let pageNum = 1; pageNum <= pagesToScan; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1 });

    if (pageNum === 1) page1Width = viewport.width;

    const rawItems = textContent.items as unknown as Array<{
      str?: string;
      transform?: number[];
      width?: number;
    }>;

    const items: TextItem[] = rawItems
      .filter(
        (item): item is { str: string; transform: number[]; width?: number } =>
          typeof item.str === "string" &&
          item.str.trim().length > 0 &&
          Array.isArray(item.transform),
      )
      .map((item) => {
        const transform = item.transform;
        return {
          str: item.str,
          x: transform[4]!,
          y: viewport.height - transform[5]!,
          width: item.width ?? 0,
        };
      });

    totalTextLength += items.reduce((sum, i) => sum + i.str.length, 0);

    allLines.push(...groupItemsIntoLines(items, pageNum));

    onProgress("reading", 25 + Math.floor((pageNum / pagesToScan) * 15));
  }

  if (totalTextLength < 20) {
    throw new PdfParseError("no-text", "Ye PDF scanned image lag raha hai, text detect nahi hua.");
  }

  onProgress("detecting-tables", 45);

  const multiItemLines = allLines.filter((line) => line.items.length >= 2);

  if (multiItemLines.length < 3) {
    throw new PdfParseError("no-table", "Table format detect nahi hua is PDF mein.");
  }

  onProgress("detecting-columns", 60);

  // --- Derive anchors from header row only (not from all rows) ---
  const page1Lines = allLines.filter((l) => l.page === 1);
  const { items: headerRawItems } = findHeaderItems(page1Lines);
  const anchors = anchorsFromItems(headerRawItems);

  if (anchors.length < 2) {
    throw new PdfParseError("no-table", "Table format detect nahi hua is PDF mein.");
  }

  onProgress("detecting-columns", 70);

  const debugBoundaries: ColumnBoundaryDebug = {
    headerItems: headerRawItems.map((i) => ({ str: i.str, x: i.x })).sort((a, b) => a.x - b.x),
    anchors: [...anchors],
    pageWidth: page1Width,
  };

  // --- Build grid using fixed header-derived anchors for all pages ---
  const gridRows = multiItemLines
    .map((line) => buildGridRow(line, anchors))
    .filter((row) => row.occupied >= 2);

  if (gridRows.length < 2) {
    throw new PdfParseError("no-table", "Table format detect nahi hua is PDF mein.");
  }

  onProgress("detecting-columns", 76);

  // --- Identify header row in the grid ---
  const headWindow = gridRows.slice(0, Math.min(6, gridRows.length));
  let headerIndex = headWindow.findIndex((row) => row.occupied >= Math.ceil(anchors.length * 0.5));
  if (headerIndex === -1) headerIndex = 0;

  const headerCells = [...gridRows[headerIndex]!.cells];
  let consumedThrough = headerIndex;

  for (let i = headerIndex + 1; i < Math.min(headerIndex + 3, gridRows.length); i++) {
    const candidate = gridRows[i]!;
    const samePage = candidate.page === gridRows[headerIndex]!.page;
    if (samePage && candidate.cells.every((c) => !c.trim() || !/\d{4,}/.test(c))) {
      candidate.cells.forEach((cell, ci) => {
        if (cell.trim()) {
          headerCells[ci] = headerCells[ci] ? `${headerCells[ci]} ${cell}`.trim() : cell.trim();
        }
      });
      consumedThrough = i;
    } else {
      break;
    }
  }

  const remainingRows = gridRows.slice(consumedThrough + 1);

  // --- Drop repeated header rows that paginated PDFs print on every page ---
  const headerSignature = normalize(headerCells.join("|"));
  const dedupedRows = remainingRows.filter((row) => normalize(row.cells.join("|")) !== headerSignature);

  onProgress("detecting-columns", 86);

  // --- Merge wrapped multi-line cells into the row above ---
  const yGaps: number[] = [];
  for (let i = 1; i < dedupedRows.length; i++) {
    if (dedupedRows[i]!.page === dedupedRows[i - 1]!.page) {
      const gap = dedupedRows[i]!.y - dedupedRows[i - 1]!.y;
      if (gap > 0) yGaps.push(gap);
    }
  }
  const sortedGaps = [...yGaps].sort((a, b) => a - b);
  const medianGap = sortedGaps[Math.floor(sortedGaps.length / 2)] ?? 20;
  const mergeYThreshold = medianGap * 2.2;

  const occupiedCounts = dedupedRows.map((r) => r.occupied).sort((a, b) => a - b);
  const medianOccupied = occupiedCounts[Math.floor(occupiedCounts.length / 2)] ?? anchors.length;
  const sparseThreshold = Math.max(1, Math.floor(medianOccupied / 2));

  const finalRows: string[][] = [];
  let lastPage: number | null = null;
  let lastY: number | null = null;

  for (const row of dedupedRows) {
    const isSparseContinuation =
      finalRows.length > 0 &&
      lastPage === row.page &&
      row.occupied > 0 &&
      row.occupied <= sparseThreshold &&
      lastY !== null &&
      Math.abs(row.y - lastY) < mergeYThreshold;

    if (isSparseContinuation) {
      const mergedCells = finalRows[finalRows.length - 1]!;
      row.cells.forEach((cell, ci) => {
        if (cell.trim()) {
          mergedCells[ci] = mergedCells[ci] ? `${mergedCells[ci]} ${cell}`.trim() : cell.trim();
        }
      });
      lastPage = row.page;
      lastY = row.y;
      continue;
    }

    finalRows.push([...row.cells]);
    lastPage = row.page;
    lastY = row.y;
  }

  const validatedRows = finalRows.filter(
    (cells) => cells.filter((c) => c.trim().length > 0).length >= 1,
  );

  if (validatedRows.length < 1) {
    throw new PdfParseError("no-table", "Table format detect nahi hua is PDF mein.");
  }

  const headers = headerCells.map((cell, i) => {
    const trimmed = cell.trim();
    if (!trimmed || /^col(umn)?[\s_]?\d+$/i.test(trimmed)) {
      return `Column_${i + 1}`;
    }
    return trimmed;
  });

  onProgress("done", 100);

  return {
    headers,
    rows: validatedRows,
    pageCount,
    debugBoundaries,
  };
}
