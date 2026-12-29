"use client";

import { EmptyStateIcon } from "@/components/empty-state-icon";
import { HelpTooltip } from "@/components/help-tooltip";

type EmptyStateProps = {
  title: string;
  description: string;
  inset?: boolean;
};

export function EmptyState({ title, description, inset = false }: EmptyStateProps) {
  return (
    <div className={inset ? "empty-state inset" : "empty-state"}>
      <EmptyStateIcon />
      <div className="empty-state-heading">
        <h3>{title}</h3>
        <HelpTooltip label="More information" description={description} />
      </div>
    </div>
  );
}
