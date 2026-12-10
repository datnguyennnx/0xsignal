import { Loader2 } from "lucide-react";
import { cn } from "cn";

interface PageLoaderProps {
  variant?: "page" | "fullscreen";
}

export function PageLoader({ variant = "page" }: PageLoaderProps) {
  return (
    <output
      aria-busy="true"
      aria-label="Loading"
      className={cn(
        "flex flex-col items-center justify-center gap-2",
        variant === "fullscreen" ? "min-h-dvh" : "flex-1 min-h-full py-10",
      )}
    >
      <Loader2 aria-hidden="true" className="size-icon animate-spin motion-reduce:animate-none" />
      <span className="type-control text-muted-foreground">Loading…</span>
    </output>
  );
}
