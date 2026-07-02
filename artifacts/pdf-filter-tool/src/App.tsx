import { useCallback, useEffect, useRef, useState } from "react";
import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import LandingPage from "@/pages/LandingPage";
import ProcessingOverlay, {
  type ProcessingErrorState,
  type ProcessingState,
} from "@/pages/ProcessingOverlay";
import ColumnConfigPage from "@/pages/ColumnConfigPage";
import ResultsPage from "@/pages/ResultsPage";
import { parsePdfToTable, type ParseStep, type ColumnBoundaryDebug } from "@/lib/pdfParser";
import {
  buildColumnConfigs,
  decodeFilterState,
  encodeFilterState,
  rowsToObjects,
  type ColumnConfig,
  type FilterValues,
  type SortState,
  type TableRow,
} from "@/lib/filterEngine";

const queryClient = new QueryClient();

type Stage = "landing" | "config" | "results";

function AppFlow() {
  const [stage, setStage] = useState<Stage>("landing");
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<string[][]>([]);
  const [columns, setColumns] = useState<ColumnConfig[]>([]);
  const [debugBoundaries, setDebugBoundaries] = useState<ColumnBoundaryDebug | null>(null);

  const [processing, setProcessing] = useState<ProcessingState | null>(null);
  const [error, setError] = useState<ProcessingErrorState | null>(null);
  const [largeFileWarning, setLargeFileWarning] = useState(false);

  const [filters, setFilters] = useState<FilterValues>({});
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const pendingFileRef = useRef<File | null>(null);

  const runParse = useCallback(async (file: File) => {
    setError(null);
    setProcessing({ step: "reading", percent: 5 });
    setLargeFileWarning(false);

    try {
      const table = await parsePdfToTable(file, (step: ParseStep, percent: number) => {
        setProcessing({ step, percent });
        if (percent > 20 && step === "reading") {
          // no-op, warning is set from page count check below
        }
      });

      setProcessing({ step: "done", percent: 100 });
      await new Promise((r) => setTimeout(r, 400));

      setFileName(file.name);
      setHeaders(table.headers);
      setRawRows(table.rows);
      const configs = buildColumnConfigs(table.headers, table.rows);
      setColumns(configs);
      setDebugBoundaries(table.debugBoundaries ?? null);
      setProcessing(null);
      setStage("config");
    } catch (err: unknown) {
      setProcessing(null);
      const parseErr = err as { code?: string; message?: string };
      setError({
        code: (parseErr.code as ProcessingErrorState["code"]) ?? "corrupt",
        message: parseErr.message ?? "Kuch galat ho gaya. Dobara try karein.",
      });
    }
  }, []);

  const handleFileSelected = useCallback(
    (file: File) => {
      pendingFileRef.current = file;
      const estimatedPages = Math.ceil(file.size / 3000);
      if (estimatedPages > 50) {
        setLargeFileWarning(true);
      }
      void runParse(file);
    },
    [runParse],
  );

  const handleRetry = useCallback(() => {
    if (pendingFileRef.current) {
      void runParse(pendingFileRef.current);
    } else {
      setError(null);
    }
  }, [runParse]);

  const handleManualFallback = useCallback(() => {
    setError(null);
    const fallbackHeaders = ["Column_1", "Column_2", "Column_3"];
    setFileName(pendingFileRef.current?.name ?? "manual-table");
    setHeaders(fallbackHeaders);
    setRawRows([]);
    setColumns(buildColumnConfigs(fallbackHeaders, []));
    setStage("config");
  }, []);

  const handleDismissError = useCallback(() => {
    setError(null);
    setProcessing(null);
  }, []);

  const handleStartOver = useCallback(() => {
    setStage("landing");
    setFileName("");
    setHeaders([]);
    setRawRows([]);
    setColumns([]);
    setFilters({});
    setSearch("");
    setSort(null);
    pendingFileRef.current = null;
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const handleContinueToResults = useCallback(() => {
    const urlState = decodeFilterState(window.location.search);
    if (Object.keys(urlState.filters).length > 0 || urlState.search || urlState.sort) {
      setFilters(urlState.filters);
      setSearch(urlState.search);
      setSort(urlState.sort);
    }
    setStage("results");
  }, []);

  const handleShare = useCallback(() => {
    const query = encodeFilterState(filters, search, sort);
    const url = `${window.location.origin}${window.location.pathname}${query ? `?${query}` : ""}`;
    navigator.clipboard.writeText(url).catch(() => undefined);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  }, [filters, search, sort]);

  useEffect(() => {
    if (stage !== "results") return;
    const query = encodeFilterState(filters, search, sort);
    const newUrl = `${window.location.pathname}${query ? `?${query}` : ""}`;
    window.history.replaceState(null, "", newUrl);
  }, [stage, filters, search, sort]);

  const tableData: TableRow[] = rowsToObjects(headers, rawRows, columns);

  if (stage === "landing") {
    return (
      <>
        <LandingPage onFileSelected={handleFileSelected} />
        <ProcessingOverlay
          processing={processing}
          error={error}
          largeFileWarning={largeFileWarning}
          onRetry={handleRetry}
          onManualFallback={handleManualFallback}
          onDismiss={handleDismissError}
        />
      </>
    );
  }

  if (stage === "config") {
    return (
      <ColumnConfigPage
        headers={headers}
        previewRows={rawRows}
        columns={columns}
        onChange={setColumns}
        onContinue={handleContinueToResults}
        onBack={handleStartOver}
        fileName={fileName}
        debugBoundaries={debugBoundaries}
      />
    );
  }

  return (
    <ResultsPage
      columns={columns}
      data={tableData}
      filters={filters}
      onFiltersChange={setFilters}
      search={search}
      onSearchChange={setSearch}
      sort={sort}
      onSortChange={setSort}
      onStartOver={handleStartOver}
      fileName={fileName}
      copiedLink={copiedLink}
      onShare={handleShare}
    />
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={AppFlow} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
