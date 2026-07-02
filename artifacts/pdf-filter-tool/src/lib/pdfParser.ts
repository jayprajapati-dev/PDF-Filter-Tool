import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface ParsedTable {
  headers: string[];
  rows: string[][];
  pageCount: number;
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
 * Determine column boundaries using adaptive gap-based clustering across a
 * representative sample of table rows, then keep only clusters with enough
 * support (so stray text like page numbers/footers doesn't create spurious
 * columns). This is far more robust to varying column widths across pages
 * than a fixed-tolerance clustering pass.
 */
function detectColumnAnchors(lines: Line[]): number[] {
  const xs = lines.flatMap((line) => line.items.map((i) => i.x));
  if (xs.length === 0) return [];

  const sorted = [...xs].sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    gaps.push(sorted[i]! - sorted[i - 1]!);
  }
  const positiveGaps = gaps.filter((g) => g > 0.5);
  const avgGap = positiveGaps.length
    ? positiveGaps.reduce((a, b) => a + b, 0) / positiveGaps.length
    : 12;
  const gapThreshold = Math.max(avgGap * 1.4, 9);

  const rawClusters: number[][] = [];
  let current: number[] = [sorted[0]!];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i]! - sorted[i - 1]! > gapThreshold) {
      rawClusters.push(current);
      current = [sorted[i]!];
    } else {
      current.push(sorted[i]!);
    }
  }
  rawClusters.push(current);

  const minSupport = Math.max(2, Math.floor(lines.length * 0.12));
  return rawClusters
    .filter((c) => c.length >= minSupport)
    .map((c) => c.reduce((a, b) => a + b, 0) / c.length)
    .sort((a, b) => a - b);
}

function assignToNearestAnchor(value: number, anchors: number[]): number {
  let bestIndex = 0;
  let bestDist = Infinity;
  anchors.forEach((anchor, i) => {
    const dist = Math.abs(value - anchor);
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = i;
    }
  });
  return bestIndex;
}

function buildGridRow(line: Line, anchors: number[]): GridRow {
  const cells = new Array(anchors.length).fill("");
  for (const item of [...line.items].sort((a, b) => a.x - b.x)) {
    const colIndex = assignToNearestAnchor(item.x, anchors);
    cells[colIndex] = cells[colIndex] ? `${cells[colIndex]} ${item.str}`.trim() : item.str.trim();
  }
  const occupied = cells.filter((c: string) => c.trim().length > 0).length;
  return { page: line.page, y: line.y, cells, occupied };
}

function looksLikeHeaderText(cells: string[]): boolean {
  const nonEmpty = cells.filter((c) => c.trim().length > 0);
  if (nonEmpty.length === 0) return false;
  return nonEmpty.every((c) => c.trim().length <= 24 && !/\d{3,}/.test(c));
}

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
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

  for (let pageNum = 1; pageNum <= pagesToScan; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1 });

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

  onProgress("detecting-tables", 60);
  onProgress("detecting-columns", 68);

  const anchors = detectColumnAnchors(multiItemLines);

  if (anchors.length < 2) {
    throw new PdfParseError("no-table", "Table format detect nahi hua is PDF mein.");
  }

  const gridRows = multiItemLines
    .map((line) => buildGridRow(line, anchors))
    .filter((row) => row.occupied >= 2);

  if (gridRows.length < 2) {
    throw new PdfParseError("no-table", "Table format detect nahi hua is PDF mein.");
  }

  onProgress("detecting-columns", 76);

  // --- Header detection: scan only the first few rows so we never mistake a
  // fully-populated data row deep in the table for the header. Merge
  // subsequent short, non-numeric lines into it (wrapped multi-line headers).
  const headWindow = gridRows.slice(0, Math.min(5, gridRows.length));
  let headerIndex = headWindow.findIndex((row) => row.occupied >= anchors.length * 0.5);
  if (headerIndex === -1) headerIndex = 0;

  const headerCells = [...gridRows[headerIndex]!.cells];
  let consumedThrough = headerIndex;

  for (let i = headerIndex + 1; i < Math.min(headerIndex + 3, gridRows.length); i++) {
    const candidate = gridRows[i]!;
    const samePage = candidate.page === gridRows[headerIndex]!.page;
    if (samePage && looksLikeHeaderText(candidate.cells)) {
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

  // --- Merge wrapped multi-line cells (e.g. a long institute name that
  // spilled onto a second line) back into the row above it, instead of
  // letting them shift into the wrong column or create a phantom row.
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

  // --- Validation: every row should have the same column count as the
  // header (guaranteed by construction since all rows share `anchors.length`
  // cells), but rows that are almost entirely empty are noise (stray footer
  // text etc.) and should be dropped rather than shown as broken data.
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
  };
}
