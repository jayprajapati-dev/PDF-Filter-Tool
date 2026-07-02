import { useState } from "react";
import { Funnel, Eye, EyeOff, Pencil, ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ColumnConfig, ColumnRole } from "@/lib/filterEngine";
import type { ColumnBoundaryDebug } from "@/lib/pdfParser";

interface ColumnConfigPageProps {
  headers: string[];
  previewRows: string[][];
  columns: ColumnConfig[];
  onChange: (columns: ColumnConfig[]) => void;
  onContinue: () => void;
  onBack: () => void;
  fileName: string;
  debugBoundaries?: ColumnBoundaryDebug | null;
}

/**
 * DEBUG ONLY — shows detected column boundaries as vertical lines overlaid
 * on the raw header text items from the PDF, scaled to fit the strip width.
 * Remove this component (and its usage below) once boundary detection is verified.
 */
function DebugBoundaryStrip({ info }: { info: ColumnBoundaryDebug }) {
  const STRIP_WIDTH = 780;
  const STRIP_HEIGHT = 56;
  const PAD = 16;
  const usableWidth = STRIP_WIDTH - PAD * 2;

  const scaleX = (x: number) => PAD + (x / info.pageWidth) * usableWidth;

  const ZONE_COLORS = ["#3b82f620", "#14b8a620", "#f97316201", "#8b5cf620", "#ec489920"];

  const boundaries: number[] = [];
  for (let i = 0; i < info.anchors.length - 1; i++) {
    boundaries.push((info.anchors[i]! + info.anchors[i + 1]!) / 2);
  }

  const zones: Array<{ x1: number; x2: number; color: string }> = [];
  const leftEdge = scaleX(0);
  const rightEdge = scaleX(info.pageWidth);
  const bScaled = boundaries.map(scaleX);

  for (let i = 0; i <= bScaled.length; i++) {
    zones.push({
      x1: i === 0 ? leftEdge : bScaled[i - 1]!,
      x2: i === bScaled.length ? rightEdge : bScaled[i]!,
      color: ZONE_COLORS[i % ZONE_COLORS.length]!,
    });
  }

  return (
    <div className="mt-3 rounded-lg border border-dashed border-orange-400 bg-orange-50 dark:bg-orange-950/20 p-3">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-orange-600 dark:text-orange-400">
        🔍 Debug — Column Boundary Detection ({info.anchors.length} columns, pageWidth {Math.round(info.pageWidth)}pt)
      </p>
      <div className="overflow-x-auto">
        <svg
          width={STRIP_WIDTH}
          height={STRIP_HEIGHT}
          className="font-mono text-[9px] block"
          style={{ fontFamily: "monospace", fontSize: 9 }}
        >
          {zones.map((z, i) => (
            <rect key={i} x={z.x1} y={0} width={z.x2 - z.x1} height={STRIP_HEIGHT} fill={z.color} />
          ))}

          {info.anchors.map((anchor, i) => (
            <line
              key={i}
              x1={scaleX(anchor)}
              x2={scaleX(anchor)}
              y1={0}
              y2={STRIP_HEIGHT}
              stroke="#0ea5e9"
              strokeWidth={1.5}
              strokeDasharray="3,2"
            />
          ))}

          {boundaries.map((b, i) => (
            <line
              key={i}
              x1={scaleX(b)}
              x2={scaleX(b)}
              y1={0}
              y2={STRIP_HEIGHT}
              stroke="#ef4444"
              strokeWidth={1}
              strokeOpacity={0.6}
            />
          ))}

          {info.headerItems.map((item, i) => (
            <text
              key={i}
              x={scaleX(item.x)}
              y={32}
              fill="#1e293b"
              className="dark:fill-white"
            >
              {item.str.slice(0, 18)}
            </text>
          ))}

          {info.anchors.map((anchor, i) => (
            <text key={i} x={scaleX(anchor) + 2} y={12} fill="#0ea5e9" fontSize={8}>
              {Math.round(anchor)}
            </text>
          ))}
        </svg>
      </div>
      <p className="mt-1 text-[10px] text-orange-600 dark:text-orange-400">
        <span className="inline-block w-3 h-0.5 bg-sky-500 mr-1 align-middle" style={{ display: 'inline-block', width: 12, height: 2, background: '#0ea5e9', marginRight: 4, verticalAlign: 'middle' }} />
        anchor (column start) &nbsp;
        <span className="inline-block w-3 h-0.5 bg-red-500 mr-1 align-middle" style={{ display: 'inline-block', width: 12, height: 2, background: '#ef4444', marginRight: 4, verticalAlign: 'middle' }} />
        zone boundary (midpoint)
      </p>
    </div>
  );
}

const ROLE_OPTIONS: { value: ColumnRole; label: string; icon: React.ReactNode }[] = [
  { value: "filter", label: "Filter banao", icon: <Funnel className="h-3.5 w-3.5" /> },
  { value: "show", label: "Sirf dikhao", icon: <Eye className="h-3.5 w-3.5" /> },
  { value: "hide", label: "Hide karo", icon: <EyeOff className="h-3.5 w-3.5" /> },
];

export default function ColumnConfigPage({
  headers,
  previewRows,
  columns,
  onChange,
  onContinue,
  onBack,
  fileName,
  debugBoundaries,
}: ColumnConfigPageProps) {
  const [editingKey, setEditingKey] = useState<string | null>(null);

  const updateColumn = (key: string, patch: Partial<ColumnConfig>) => {
    onChange(columns.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  };

  const filterColumns = columns.filter((c) => c.role === "filter");

  return (
    <div className="min-h-screen w-full bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-sm font-semibold">Column Configuration</p>
            <p className="text-xs text-muted-foreground">{fileName}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onBack} data-testid="button-back-to-upload">
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Naya PDF
            </Button>
            <Button size="sm" onClick={onContinue} data-testid="button-continue-to-results">
              Filterable table banao
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <section>
            <h2 className="text-sm font-semibold text-muted-foreground">
              Table Preview ({previewRows.length} rows detected)
            </h2>
            {debugBoundaries && <DebugBoundaryStrip info={debugBoundaries} />}
            <div className="mt-2 overflow-x-auto rounded-xl border border-border scroll-visible">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    {headers.map((h, i) => (
                      <th
                        key={i}
                        className="max-w-[240px] truncate px-4 py-3 font-medium text-muted-foreground"
                        title={h}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.slice(0, 8).map((row, ri) => (
                    <tr key={ri} className="border-t border-border">
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className="max-w-[240px] truncate px-4 py-3"
                          title={cell || undefined}
                        >
                          {cell || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-muted-foreground">
              Har column ke liye configure karein
            </h2>
            <div className="mt-2 space-y-2">
              {columns.map((col) => (
                <div
                  key={col.key}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {editingKey === col.key ? (
                      <Input
                        autoFocus
                        value={col.label}
                        onChange={(e) => updateColumn(col.key, { label: e.target.value })}
                        onBlur={() => setEditingKey(null)}
                        onKeyDown={(e) => e.key === "Enter" && setEditingKey(null)}
                        className="h-8 max-w-[220px]"
                        data-testid={`input-rename-${col.key}`}
                      />
                    ) : (
                      <button
                        type="button"
                        className="group flex items-center gap-1.5 truncate text-left text-sm font-medium hover-elevate rounded-md px-2 py-1 -mx-2"
                        onClick={() => setEditingKey(col.key)}
                        data-testid={`button-rename-${col.key}`}
                        aria-label={`Rename column ${col.label}`}
                      >
                        <span className="truncate">{col.label}</span>
                        <Pencil className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" />
                      </button>
                    )}
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      {col.uniqueValues.length} unique
                    </Badge>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-1 rounded-lg bg-muted p-1">
                    {ROLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateColumn(col.key, { role: opt.value })}
                        className={cn(
                          "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                          col.role === opt.value
                            ? "bg-background text-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                        data-testid={`button-role-${opt.value}-${col.key}`}
                        aria-pressed={col.role === opt.value}
                      >
                        {opt.icon}
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="h-fit rounded-xl border border-border bg-card p-4 lg:sticky lg:top-8">
          <h3 className="text-sm font-semibold">Live Filter Preview</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Final website mein ye filters dikhenge
          </p>
          <div className="mt-4 space-y-3">
            {filterColumns.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Koi filter select nahi kiya — kam se kam ek column "Filter banao" pe set karein.
              </p>
            )}
            {filterColumns.map((col) => (
              <div key={col.key}>
                <label className="flex items-center gap-1.5 text-xs font-medium">
                  <Funnel className="h-3 w-3" />
                  {col.label}
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {col.uniqueValues.slice(0, 6).map((val) => (
                    <Badge key={val} variant="outline" className="text-[10px] font-normal">
                      {val}
                    </Badge>
                  ))}
                  {col.uniqueValues.length > 6 && (
                    <Badge variant="outline" className="text-[10px] font-normal">
                      +{col.uniqueValues.length - 6} more
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </main>
    </div>
  );
}
