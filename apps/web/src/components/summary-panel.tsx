import type { CSSProperties, ReactNode } from "react";

import { HelpTooltip } from "@/components/help-tooltip";
import { joinClasses, percent } from "@/lib/format";

export type SummaryMetric = {
  label: string;
  icon: ReactNode;
  tone: "blue" | "amber" | "teal" | "violet" | "rose";
  value: number;
  total?: number;
  unit?: string;
  detail?: string;
  help?: string;
};

type SummaryPanelProps = {
  summaryLabel: string;
  metrics: SummaryMetric[];
  className?: string;
  children: ReactNode;
};

export function SummaryPanel({ summaryLabel, metrics, className, children }: SummaryPanelProps) {
  return (
    <>
      <section aria-label={summaryLabel} className="summary-strip">
        {metrics.map(({ label, icon, tone, value, total, unit, detail, help }) => {
          const progress = total == null ? null : percent(value, total);
          return (
            <div className={joinClasses("paper-metric", tone, total == null && "count")} key={label}>
              <span className="paper-metric-icon" aria-hidden="true">{icon}</span>
              <dl>
                <dt>
                  <span>{label}</span>
                  {help ? <HelpTooltip label={`About ${label}`} description={help} /> : null}
                </dt>
                <dd>
                  {value}
                  {total != null ? <span>/ {total}{unit ? ` ${unit}` : ""}</span> : null}
                  {detail ? <span>{detail}</span> : null}
                </dd>
              </dl>
              {progress !== null ? (
                <span className="paper-metric-ring" style={{ "--progress": `${progress}%` } as CSSProperties}>
                  {total ? `${progress}%` : "—"}
                </span>
              ) : null}
            </div>
          );
        })}
      </section>
      <section className={joinClasses("panel", className)}>{children}</section>
    </>
  );
}
