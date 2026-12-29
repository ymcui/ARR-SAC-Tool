import {
  ArrowPathIcon,
  ClipboardDocumentCheckIcon,
  ClockIcon,
  DocumentCheckIcon,
  FlagIcon,
  LockClosedIcon,
  NewspaperIcon,
  PencilSquareIcon
} from "@heroicons/react/24/outline";

import type { SummaryMetric } from "@/components/summary-panel";
import type { PaperRecord } from "@/lib/types";

export function commitmentPaperMetrics(papers: PaperRecord[]): SummaryMetric[] {
  const total = papers.length;
  return [
    {
      label: "Resubmissions", icon: <ArrowPathIcon />, tone: "blue",
      value: papers.filter((paper) => paper.resubmission).length, total
    },
    {
      label: "Issue reports", icon: <FlagIcon />, tone: "rose",
      value: papers.filter((paper) => paper.issueReport).length, total,
      help: "Papers with at least one review issue report in the linked ARR forum. Each paper counts once."
    },
    {
      label: "Confidential", icon: <LockClosedIcon />, tone: "teal",
      value: papers.filter((paper) => paper.hasConfidential).length, total,
      help: "Papers with at least one confidential comment in the linked ARR forum. Each paper counts once."
    },
    {
      label: "Preprints", icon: <NewspaperIcon />, tone: "violet",
      value: papers.filter((paper) => paper.preprint).length, total
    }
  ];
}

export function arrPaperMetrics(papers: PaperRecord[]): SummaryMetric[] {
  let ready = 0;
  let missingReviews = 0;
  let affectedPapers = 0;
  let checklists = 0;
  let metaReviews = 0;

  for (const paper of papers) {
    if (paper.readyForRebuttal) ready++;
    if (paper.acChecklistReady) checklists++;
    if (paper.metaReviewScore != null) metaReviews++;

    // ARR readiness requires three reviews, even when more reviewers are assigned.
    if (paper.completedReviews < 3) {
      missingReviews += 3 - paper.completedReviews;
      affectedPapers++;
    }
  }

  const total = papers.length;
  return [
    {
      label: "Ready for rebuttal", icon: <DocumentCheckIcon />, tone: "blue", value: ready, total,
      help: "A paper needs at least 3 submitted reviews. At 3/4, it is ready for rebuttal even if the fourth review is pending."
    },
    {
      label: "Missing reviews", icon: <ClockIcon />, tone: "amber", value: missingReviews,
      detail: affectedPapers ? `across ${affectedPapers} ${affectedPapers === 1 ? "paper" : "papers"}` : undefined,
      help: "Counts only the reviews needed to reach 3 per paper. For example, 3/4 adds 0 and 2/4 adds 1."
    },
    { label: "AC checklists", icon: <ClipboardDocumentCheckIcon />, tone: "teal", value: checklists, total },
    { label: "Meta-reviews", icon: <PencilSquareIcon />, tone: "violet", value: metaReviews, total }
  ];
}
