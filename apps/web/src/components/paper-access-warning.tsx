import { ChevronDownIcon, ExclamationTriangleIcon, XMarkIcon } from "@heroicons/react/20/solid";

import type { PaperAccessIssue } from "@/lib/types";

type PaperAccessWarningProps = {
  issues: PaperAccessIssue[];
  expanded: boolean;
  onToggle: () => void;
  onDismiss: () => void;
};

function issueDescription(reason: string) {
  if (reason === "unavailable_arr_submission") {
    return "OpenReview did not return this submission";
  }

  if (reason === "invalid_paper_link") {
    return "Missing or invalid Paper Link";
  }

  return "Linked paper not visible to this account";
}

export function PaperAccessWarning({ issues, expanded, onToggle, onDismiss }: PaperAccessWarningProps) {
  const paperLabel = issues.length === 1 ? "paper" : "papers";
  const missingSubmissions = issues.some((issue) => issue.reason === "unavailable_arr_submission");

  return (
    <section
      aria-labelledby="paper-access-warning-title"
      className="paper-access-warning"
      role="alert"
    >
      <div className="paper-access-warning-bar">
        <ExclamationTriangleIcon aria-hidden="true" className="paper-access-warning-icon" />
        <h2 id="paper-access-warning-title">
          {issues.length} assigned {paperLabel} could not be loaded
        </h2>
        <button
          aria-controls="paper-access-warning-details"
          aria-expanded={expanded}
          autoFocus={expanded}
          className="paper-access-warning-toggle"
          onClick={onToggle}
          type="button"
        >
          {expanded ? "Hide details" : "Details"}
          <ChevronDownIcon aria-hidden="true" />
        </button>
        <button
          aria-label="Dismiss access warning"
          className="paper-access-warning-dismiss"
          onClick={onDismiss}
          title="Dismiss access warning"
          type="button"
        >
          <XMarkIcon aria-hidden="true" />
        </button>
      </div>

      <div hidden={!expanded} id="paper-access-warning-details">
        <p>
          {missingSubmissions
            ? "Use Load / Refresh to try again. If papers are still missing, ask Program Chairs to check your assignments and read permissions."
            : "All other accessible papers are shown. Ask Program Chairs to check the Paper Links and your OpenReview read permissions."}
        </p>
        <ul className="paper-access-warning-list">
          {issues.map((issue) => (
            <li className="paper-access-warning-item" key={`${issue.paperNumber}-${issue.reason}`}>
              <strong>Paper {issue.paperNumber}</strong>
              <span>{issueDescription(issue.reason)}</span>
              {issue.commitmentUrl ? (
                <div className="paper-access-warning-actions">
                  <a href={issue.commitmentUrl} rel="noreferrer" target="_blank">
                    Open commitment
                  </a>
                  {issue.forumUrl ? (
                    <a href={issue.forumUrl} rel="noreferrer" target="_blank">
                      Check linked paper
                    </a>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
