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

const Y_TOLERANCE = 3;
const X_CLUSTER_TOLERANCE = 10;

function clusterPositions(positions: number[], tolerance: number): number[] {
  const sorted = [...positions].sort((a, b) => a - b);
  const clusters: number[] = [];
  for (const pos of sorted) {
    const last = clusters[clusters.length - 1];
    if (last === undefined || pos - last > tolerance) {
      clusters.push(pos);
    }
  }
  return clusters;
}

function assignToCluster(value: number, clusters: number[]): number {
  let bestIndex = 0;
  let bestDist = Infinity;
  clusters.forEach((c, i) => {
    const dist = Math.abs(value - c);
    if (dist < bestDist) {
      bestDist = dist;
      bestIndex = i;
    }
  });
  return bestIndex;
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

  const allLines: TextItem[][] = [];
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

    const sortedItems = [...items].sort((a, b) => a.y - b.y || a.x - b.x);

    let currentLine: TextItem[] = [];
    let currentY: number | null = null;

    for (const item of sortedItems) {
      if (currentY === null || Math.abs(item.y - currentY) <= Y_TOLERANCE) {
        currentLine.push(item);
        currentY = currentY === null ? item.y : currentY;
      } else {
        if (currentLine.length > 0) allLines.push(currentLine);
        currentLine = [item];
        currentY = item.y;
      }
    }
    if (currentLine.length > 0) allLines.push(currentLine);

    onProgress("reading", 25 + Math.floor((pageNum / pagesToScan) * 15));
  }

  if (totalTextLength < 20) {
    throw new PdfParseError(
      "no-text",
      "Ye PDF scanned image lag raha hai, text detect nahi hua.",
    );
  }

  onProgress("detecting-tables", 45);

  const multiItemLines = allLines.filter((line) => line.length >= 2);

  if (multiItemLines.length < 3) {
    throw new PdfParseError(
      "no-table",
      "Table format detect nahi hua is PDF mein.",
    );
  }

  onProgress("detecting-tables", 60);
  onProgress("detecting-columns", 70);

  const allXPositions = multiItemLines.flatMap((line) => line.map((i) => i.x));
  const columnAnchors = clusterPositions(allXPositions, X_CLUSTER_TOLERANCE);

  if (columnAnchors.length < 2) {
    throw new PdfParseError(
      "no-table",
      "Table format detect nahi hua is PDF mein.",
    );
  }

  const grid: string[][] = multiItemLines.map((line) => {
    const row = new Array(columnAnchors.length).fill("");
    for (const item of [...line].sort((a, b) => a.x - b.x)) {
      const colIndex = assignToCluster(item.x, columnAnchors);
      row[colIndex] = row[colIndex] ? `${row[colIndex]} ${item.str}`.trim() : item.str.trim();
    }
    return row;
  });

  onProgress("detecting-columns", 85);

  const populatedRows = grid.filter((row) => row.filter((cell) => cell.trim().length > 0).length >= 2);

  if (populatedRows.length < 2) {
    throw new PdfParseError(
      "no-table",
      "Table format detect nahi hua is PDF mein.",
    );
  }

  const headerRow = populatedRows[0]!;
  const dataRows = populatedRows.slice(1);

  const headers = headerRow.map((cell, i) => {
    const trimmed = cell.trim();
    if (!trimmed || /^col(umn)?[\s_]?\d+$/i.test(trimmed)) {
      return `Column_${i + 1}`;
    }
    return trimmed;
  });

  onProgress("done", 100);

  return {
    headers,
    rows: dataRows,
    pageCount,
  };
}
