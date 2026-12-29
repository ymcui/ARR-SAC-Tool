"use client";

import { useId, useState } from "react";

export function HelpTooltip({ label, description }: { label: string; description: string }) {
  const tooltipId = useId();
  const [help, setHelp] = useState<"preview" | "pinned" | null>(null);

  function preview() {
    setHelp((current) => current ?? "preview");
  }

  return (
    <>
      <button
        aria-describedby={tooltipId}
        aria-label={label}
        className="help-trigger"
        onBlur={() => setHelp(null)}
        onClick={(event) => {
          event.currentTarget.focus();
          setHelp((current) => (current === "pinned" ? null : "pinned"));
        }}
        onFocus={preview}
        onKeyDown={(event) => {
          if (event.key === "Escape") setHelp(null);
        }}
        onMouseEnter={preview}
        onMouseLeave={(event) => {
          if (document.activeElement !== event.currentTarget) setHelp(null);
        }}
        type="button"
      >
        ?
      </button>
      <span className="help-tooltip" hidden={!help} id={tooltipId} role="tooltip">
        {description}
      </span>
    </>
  );
}
