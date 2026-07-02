import { useMemo, useState, type ReactNode } from "react";
import {
  Funnel,
  X,
  Search,
  Download,
  Share2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileText,
  RotateCcw,
  Check,
  Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/ThemeToggle";
import {
  applyFilters,
  rowsToCsv,
  sortRows,
  type ColumnConfig,
  type FilterValues,
  type SortState,
  type TableRow,
} from "@/lib/filterEngine";

interface ResultsPageProps {
  columns: ColumnConfig[];
  data: TableRow[];
  filters: FilterValues;
  onFiltersChange: (filters: FilterValues) => void;
  search: string;
  onSearchChange: (search: string) => void;
  sort: SortState | null;
  onSortChange: (sort: SortState | null) => void;
  onStartOver: () => void;
  fileName: string;
  copiedLink: boolean;
  onShare: () => void;
}

const SEARCH_THRESHOLD = 9;

function FilterGroup({
  column,
  selectedValues,
  onToggle,
}: {
  column: ColumnConfig;
  selectedValues: string[];
  onToggle: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const showSearch = column.uniqueValues.length > SEARCH_THRESHOLD;

  const visibleValues = showSearch
    ? column.uniqueValues.filter(
        (val) => selectedValues.includes(val) || val.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : column.uniqueValues;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Funnel className="h-3 w-3" />
          {column.label}
        </p>
        {selectedValues.length > 0 && (
          <Badge variant="secondary" className="shrink-0 text-[10px] font-normal">
            {selectedValues.length} selected
          </Badge>
        )}
      </div>

      {showSearch && (
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`${column.label} search karein...`}
            className="h-8 pl-8 text-xs"
            data-testid={`input-filter-search-${column.key}`}
          />
        </div>
      )}

      <div className="mt-2 max-h-52 space-y-1 overflow-y-auto pr-1 scroll-visible">
        {visibleValues.length === 0 ? (
          <p className="px-1.5 py-1 text-xs text-muted-foreground">Koi match nahi mila</p>
        ) : (
          visibleValues.map((val) => {
            const checked = selectedValues.includes(val);
            return (
              <label
                key={val}
                className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm hover-elevate"
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => onToggle(val)}
                  data-testid={`checkbox-filter-${column.key}-${val}`}
                />
                <span className="truncate" title={val}>
                  {val}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function ResultsPage({
  columns,
  data,
  filters,
  onFiltersChange,
  search,
  onSearchChange,
  sort,
  onSortChange,
  onStartOver,
  fileName,
  copiedLink,
  onShare,
}: ResultsPageProps) {
  const filterColumns = columns.filter((c) => c.role === "filter");
  const visibleColumns = columns.filter((c) => c.role !== "hide");
  const searchableKeys = visibleColumns.map((c) => c.key);

  const filteredData = useMemo(
    () => applyFilters(data, filters, search, searchableKeys),
    [data, filters, search, searchableKeys],
  );
  const sortedData = useMemo(() => sortRows(filteredData, sort), [filteredData, sort]);

  const activeFilterChips = filterColumns.flatMap((col) =>
    (filters[col.key] ?? []).map((val) => ({ key: col.key, label: col.label, value: val })),
  );

  const hasActiveFilters = activeFilterChips.length > 0 || search.trim().length > 0;

  const toggleFilterValue = (key: string, value: string) => {
    const current = filters[key] ?? [];
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    onFiltersChange({ ...filters, [key]: next });
  };

  const clearAll = () => {
    onFiltersChange({});
    onSearchChange("");
  };

  const handleSort = (key: string) => {
    if (sort?.key === key) {
      onSortChange(sort.direction === "asc" ? { key, direction: "desc" } : null);
    } else {
      onSortChange({ key, direction: "asc" });
    }
  };

  const handleExport = () => {
    const csv = rowsToCsv(columns, sortedData);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName.replace(/\.pdf$/i, "") || "filtered-data"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const FiltersPanel: ReactNode = (
    <div className="space-y-5">
      {filterColumns.length === 0 && (
        <p className="text-sm text-muted-foreground">Koi filter configure nahi kiya gaya.</p>
      )}
      {filterColumns.map((col) => (
        <FilterGroup
          key={col.key}
          column={col}
          selectedValues={filters[col.key] ?? []}
          onToggle={(value) => toggleFilterValue(col.key, value)}
        />
      ))}
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-background print:bg-white">
      <header className="border-b border-border print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <FileText className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight">{fileName}</p>
              <p className="text-xs text-muted-foreground" data-testid="text-result-count">
                {sortedData.length} results mile
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <Button variant="outline" size="sm" onClick={onStartOver} data-testid="button-start-over">
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Naya PDF
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()} data-testid="button-print">
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print
            </Button>
            <Button variant="outline" size="sm" onClick={onShare} data-testid="button-share">
              {copiedLink ? <Check className="mr-1.5 h-3.5 w-3.5" /> : <Share2 className="mr-1.5 h-3.5 w-3.5" />}
              {copiedLink ? "Link copied" : "Share"}
            </Button>
            <Button size="sm" onClick={handleExport} data-testid="button-export-csv">
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export CSV
            </Button>
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl items-center gap-3 px-6 pb-4">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Sab columns mein search karein..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-9"
              aria-label="Global search"
              data-testid="input-global-search"
            />
          </div>
          <div className="lg:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm" data-testid="button-open-filters">
                  <Funnel className="mr-1.5 h-3.5 w-3.5" />
                  Filters
                  {activeFilterChips.length > 0 && (
                    <Badge className="ml-1.5 h-4 min-w-4 px-1 text-[10px]">
                      {activeFilterChips.length}
                    </Badge>
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto">
                <SheetHeader>
                  <SheetTitle>Filters</SheetTitle>
                </SheetHeader>
                <div className="mt-4">{FiltersPanel}</div>
              </SheetContent>
            </Sheet>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-6 pb-4">
            {activeFilterChips.map((chip) => (
              <Badge
                key={`${chip.key}-${chip.value}`}
                variant="secondary"
                className="gap-1 pr-1 text-xs"
              >
                {chip.label}: {chip.value}
                <button
                  type="button"
                  onClick={() => toggleFilterValue(chip.key, chip.value)}
                  aria-label={`Remove filter ${chip.label}: ${chip.value}`}
                  className="rounded-full hover-elevate"
                  data-testid={`button-remove-chip-${chip.key}-${chip.value}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
            {search.trim() && (
              <Badge variant="secondary" className="gap-1 pr-1 text-xs">
                Search: {search}
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="rounded-full hover-elevate"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )}
            <Button variant="ghost" size="sm" onClick={clearAll} data-testid="button-clear-all-filters">
              Clear all filters
            </Button>
          </div>
        )}
      </header>

      <main className="mx-auto flex max-w-7xl gap-6 px-6 py-6 print:px-0 print:py-0">
        <aside className="hidden w-64 shrink-0 lg:block print:hidden">
          <div className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto rounded-xl border border-border bg-card p-4 scroll-visible">
            {FiltersPanel}
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          {sortedData.length === 0 ? (
            <EmptyState onClear={clearAll} />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border scroll-visible">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    {visibleColumns.map((col) => (
                      <th key={col.key} className="max-w-[260px] px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className="flex max-w-full items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
                          data-testid={`button-sort-${col.key}`}
                          aria-label={`Sort by ${col.label}`}
                          title={col.label}
                        >
                          <span className="truncate">{col.label}</span>
                          {sort?.key === col.key ? (
                            sort.direction === "asc" ? (
                              <ArrowUp className="h-3.5 w-3.5 shrink-0" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 shrink-0 opacity-40" />
                          )}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedData.map((row, i) => (
                    <tr key={i} className="border-t border-border transition-colors hover:bg-muted/30">
                      {visibleColumns.map((col) => (
                        <td
                          key={col.key}
                          className="max-w-[260px] truncate px-3 py-2.5"
                          title={row[col.key] || undefined}
                        >
                          {row[col.key] || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function EmptyState({ onClear }: { onClear: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card py-20 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Search className="h-5 w-5" />
      </div>
      <p className="mt-4 text-sm font-medium">Koi result nahi mila</p>
      <p className="mt-1 text-sm text-muted-foreground">Filters change karein ya clear karein</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={onClear} data-testid="button-empty-clear">
        Clear all filters
      </Button>
    </div>
  );
}
