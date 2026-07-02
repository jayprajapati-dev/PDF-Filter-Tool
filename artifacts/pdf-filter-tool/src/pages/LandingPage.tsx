import { useCallback, useRef, useState } from "react";
import { Upload, ScanSearch, SlidersHorizontal, ShieldCheck, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/ThemeToggle";

interface LandingPageProps {
  onFileSelected: (file: File) => void;
}

export default function LandingPage({ onFileSelected }: LandingPageProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        return;
      }
      onFileSelected(file);
    },
    [onFileSelected],
  );

  return (
    <div className="min-h-screen w-full bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <FileText className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">PDF Filter Tool</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-24 pt-8 sm:pt-16">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl">
            Apna PDF Table ko Searchable Website Bana do
          </h1>
          <p className="mt-4 text-pretty text-lg text-muted-foreground">
            30 second mein — koi bhi table-wala PDF upload karo, columns automatically detect
            honge, aur ek premium filterable table taiyar ho jayegi.
          </p>
        </div>

        <div
          className={cn(
            "mx-auto mt-10 max-w-2xl rounded-2xl border-2 border-dashed p-10 text-center transition-colors sm:p-14",
            isDragging ? "border-primary bg-primary/5" : "border-border bg-card",
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFile(e.dataTransfer.files[0]);
          }}
          role="button"
          tabIndex={0}
          aria-label="Upload PDF file"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            aria-hidden="true"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Upload className="h-6 w-6" />
          </div>
          <p className="mt-4 text-base font-medium">
            PDF yahan drag-and-drop karo, ya click karke choose karo
          </p>
          <p className="mt-1 text-sm text-muted-foreground">Sirf .pdf files supported</p>
        </div>

        <p className="mx-auto mt-3 max-w-2xl text-center text-xs text-muted-foreground">
          PDF text-based hona chahiye (scanned image nahi). Aapka PDF hamare server pe store
          nahi hota — sab kuch aapke browser mein process hota hai.
        </p>

        <div className="mx-auto mt-20 grid max-w-3xl gap-8 sm:grid-cols-3">
          <Step
            icon={<Upload className="h-5 w-5" />}
            title="Upload"
            desc="Apna PDF table drag-drop karo"
          />
          <Step
            icon={<SlidersHorizontal className="h-5 w-5" />}
            title="Choose Filters"
            desc="Columns ko filter, show ya hide karo"
          />
          <Step
            icon={<ScanSearch className="h-5 w-5" />}
            title="Use"
            desc="Searchable table ready — filter aur share karo"
          />
        </div>

        <div className="mx-auto mt-16 flex max-w-2xl items-center justify-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4" />
          <span>100% browser-based processing — koi upload server pe nahi jaata</span>
        </div>
      </main>
    </div>
  );
}

function Step({ icon, title, desc }: { icon: React.ReactNode; title: string; desc: string }) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-primary">
        {icon}
      </div>
      <h3 className="mt-3 text-sm font-semibold">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
    </div>
  );
}
