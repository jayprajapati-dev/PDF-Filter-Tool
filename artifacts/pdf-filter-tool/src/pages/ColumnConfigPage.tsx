import { useState } from "react";
import { Funnel, Eye, EyeOff, Pencil, ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ColumnConfig, ColumnRole } from "@/lib/filterEngine";

interface ColumnConfigPageProps {
  headers: string[];
  previewRows: string[][];
  columns: ColumnConfig[];
  onChange: (columns: ColumnConfig[]) => void;
  onContinue: () => void;
  onBack: () => void;
  fileName: string;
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
