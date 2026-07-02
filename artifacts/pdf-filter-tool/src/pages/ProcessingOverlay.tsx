import { CheckCircle2, Loader2, AlertTriangle, FileWarning, Lock, TableProperties } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PdfParseErrorCode } from "@/lib/pdfParser";

export interface ProcessingState {
  step: "reading" | "detecting-tables" | "detecting-columns" | "done";
  percent: number;
}

export interface ProcessingErrorState {
  code: PdfParseErrorCode;
  message: string;
}

const STEP_LABELS: Record<ProcessingState["step"], string> = {
  reading: "PDF padh rahe hain...",
  "detecting-tables": "Tables dhoondh rahe hain...",
  "detecting-columns": "Columns detect kar rahe hain...",
  done: "Taiyar!",
};

interface ProcessingOverlayProps {
  processing: ProcessingState | null;
  error: ProcessingErrorState | null;
  largeFileWarning: boolean;
  onRetry: () => void;
  onManualFallback: () => void;
  onDismiss: () => void;
}

export default function ProcessingOverlay({
  processing,
  error,
  largeFileWarning,
  onRetry,
  onManualFallback,
  onDismiss,
}: ProcessingOverlayProps) {
  if (!processing && !error) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="mx-4 w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-xl">
        {error ? (
          <ErrorContent
            error={error}
            onRetry={onRetry}
            onManualFallback={onManualFallback}
            onDismiss={onDismiss}
          />
        ) : (
          <ProcessingContent processing={processing!} largeFileWarning={largeFileWarning} />
        )}
      </div>
    </div>
  );
}

function ProcessingContent({
  processing,
  largeFileWarning,
}: {
  processing: ProcessingState;
  largeFileWarning: boolean;
}) {
  return (
    <div className="text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        {processing.step === "done" ? (
          <CheckCircle2 className="h-6 w-6" />
        ) : (
          <Loader2 className="h-6 w-6 animate-spin" />
        )}
      </div>
      <p className="mt-4 text-sm font-medium" aria-live="polite">
        {STEP_LABELS[processing.step]}
      </p>
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all duration-300 ease-out"
          style={{ width: `${processing.percent}%` }}
        />
      </div>
      {largeFileWarning && (
        <p className="mt-4 text-xs text-muted-foreground">
          Bada file hai, thoda time lag sakta hai...
        </p>
      )}
    </div>
  );
}

function ErrorContent({
  error,
  onRetry,
  onManualFallback,
  onDismiss,
}: {
  error: ProcessingErrorState;
  onRetry: () => void;
  onManualFallback: () => void;
  onDismiss: () => void;
}) {
  const icons: Record<PdfParseErrorCode, React.ReactNode> = {
    "no-text": <FileWarning className="h-6 w-6" />,
    "no-table": <TableProperties className="h-6 w-6" />,
    corrupt: <AlertTriangle className="h-6 w-6" />,
    password: <Lock className="h-6 w-6" />,
  };

  return (
    <div className="text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        {icons[error.code]}
      </div>
      <p className="mt-4 text-sm font-medium" role="alert">
        {error.message}
      </p>
      <div className="mt-6 flex flex-col gap-2">
        {error.code === "no-table" && (
          <Button onClick={onManualFallback} data-testid="button-manual-fallback">
            Manually columns select karein
          </Button>
        )}
        {error.code !== "password" && (
          <Button variant="outline" onClick={onRetry} data-testid="button-retry">
            Phir bhi try karein
          </Button>
        )}
        {error.code === "password" && (
          <Button variant="outline" onClick={onRetry} data-testid="button-retry">
            Alag file try karein
          </Button>
        )}
        <Button variant="ghost" onClick={onDismiss} data-testid="button-dismiss-error">
          Wapas jaayein
        </Button>
      </div>
    </div>
  );
}
