import { type IndicatorConfig } from "@0xsignal/shared";
import { cn } from "cn";
import { Surface } from "@/components/surface/surface";
import { IndicatorFormula } from "./formula";

interface IndicatorInsightsPanelProps {
  indicator: IndicatorConfig;
  className?: string;
}

const hasText = (value: string | null | undefined): value is string =>
  value !== null && value !== undefined && value !== "";

export function IndicatorInsightsPanel({ indicator, className }: IndicatorInsightsPanelProps) {
  const { usage } = indicator;
  const tips = usage.tips ?? [];
  const pitfalls = usage.pitfalls ?? [];

  return (
    <div className={cn("flex flex-col h-full overflow-hidden", className)}>
      <div className="p-panel flex flex-col gap-field">
        <h3 className="flex items-center gap-field type-body font-semibold text-foreground">
          {indicator.name}
        </h3>
        <p className="type-label text-muted-foreground leading-relaxed">{indicator.description}</p>
      </div>

      <div className="flex-1 overflow-y-auto p-panel overscroll-none">
        <div className="grid gap-stack">
          {hasText(usage.formula) ? (
            <div className="flex flex-col gap-field">
              <p className="type-label font-semibold text-muted-foreground">Mathematical Engine</p>
              <IndicatorFormula value={usage.formula} />
            </div>
          ) : null}

          {hasText(usage.mathematicalWeaknesses) ? (
            <div className="flex flex-col gap-field">
              <p className="type-label font-semibold text-muted-foreground">
                Structural Weaknesses
              </p>
              <p className="type-body leading-relaxed">{usage.mathematicalWeaknesses}</p>
            </div>
          ) : null}

          {hasText(usage.regimePerformance) ? (
            <div className="flex flex-col gap-field">
              <p className="type-label font-semibold text-muted-foreground">Regime Robustness</p>
              <p className="type-body leading-relaxed">{usage.regimePerformance}</p>
            </div>
          ) : null}

          {tips.length > 0 ? (
            <div className="flex flex-col gap-field">
              <p className="type-label font-semibold text-muted-foreground">Pro Tips</p>
              <ul className="flex flex-col gap-field">
                {tips.map((tip) => (
                  <li
                    key={tip}
                    className="type-body leading-relaxed text-muted-foreground flex gap-1"
                  >
                    <span className="text-foreground/40">•</span> {tip}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {pitfalls.length > 0 ? (
            <div className="flex flex-col gap-field">
              <p className="type-label font-semibold text-muted-foreground">Execution Pitfalls</p>
              <ul className="flex flex-col gap-field">
                {pitfalls.map((pitfall) => (
                  <li
                    key={pitfall}
                    className="type-body leading-relaxed text-muted-foreground flex gap-1"
                  >
                    <span className="text-foreground/40">•</span> {pitfall}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {hasText(usage.comparisons) || hasText(usage.upgrades) ? (
            <div className="space-y-section">
              {hasText(usage.comparisons) ? (
                <div className="flex flex-col gap-field">
                  <p className="type-label font-semibold text-muted-foreground">
                    Institutional Comparison
                  </p>
                  <p className="type-body text-muted-foreground italic leading-relaxed">
                    {usage.comparisons}
                  </p>
                </div>
              ) : null}
              {hasText(usage.upgrades) ? (
                <div className="flex flex-col gap-field">
                  <p className="type-label font-semibold text-muted-foreground">
                    Architectural Upgrades
                  </p>
                  <p className="type-body text-muted-foreground leading-relaxed">
                    {usage.upgrades}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          {hasText(indicator.implementationNotesForDev) ? (
            <Surface
              surfaceRole="well"
              radius="panel"
              className="rounded-(--r-inner) p-panel [--r-outer:var(--radius-overlay)] [--inset:calc(var(--space-2)_+_var(--panel-pad))] [--r-inner:max(calc(var(--r-outer)_-_var(--inset)),var(--r-rect))]"
            >
              <p className="type-label font-semibold text-muted-foreground mb-label">
                Implementation Spec
              </p>
              <p className="type-label text-muted-foreground leading-tight">
                {indicator.implementationNotesForDev}
              </p>
            </Surface>
          ) : null}
        </div>
      </div>
    </div>
  );
}
