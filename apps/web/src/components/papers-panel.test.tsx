import { createElement } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { PapersPanel } from "@/components/papers-panel";
import * as format from "@/lib/format";
import type { PaperRecord, VenueStage, WithdrawnPaperRecord } from "@/lib/types";

const papersFixture: PaperRecord[] = [
  {
    paperNumber: 42,
    paperId: "paper42",
    paperTitle: "A Careful Study of Reviewer Discussion Dynamics",
    paperType: "Long",
    areaChair: "~Area_ChairB",
    completedReviews: 3,
    expectedReviews: 4,
    readyForRebuttal: true,
    authorResponseReady: true,
    acChecklistReady: true,
    resubmission: true,
    preprint: false,
    hasConfidential: true,
    issueReport: false,
    recommendationPosted: true,
    reviewerConfidence: { average: 4, values: [4, 4, 4] },
    soundnessScore: { average: 3.5, values: [3, 4, 3.5] },
    excitementScore: { average: 3.5, values: [3, 4, 3.5] },
    overallAssessment: { average: 4, values: [4, 4, 4] },
    metaReviewScore: 4,
    metaReviewText:
      "Metareview:\nStrong paper with a clear contribution.\n\nSummary Of Suggested Revisions:\nClarify the ablation setup.",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper42"
  },
  {
    paperNumber: 88,
    paperId: "paper88",
    paperTitle: "Improving Meta-review Readiness Signals",
    paperType: "Long",
    areaChair: "~Area_ChairA",
    completedReviews: 2,
    expectedReviews: 3,
    readyForRebuttal: false,
    authorResponseReady: false,
    acChecklistReady: true,
    resubmission: false,
    preprint: true,
    hasConfidential: false,
    issueReport: true,
    recommendationPosted: true,
    reviewerConfidence: { average: 3, values: [3, 3] },
    soundnessScore: { average: 3, values: [3, 3] },
    excitementScore: { average: 2.5, values: [2.5, 2.5] },
    overallAssessment: { average: 3.2, values: [3, 3.4] },
    metaReviewScore: 2.2,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper88"
  },
  {
    paperNumber: 107,
    paperId: "paper107",
    paperTitle: "Compact Methods for Review Calibration",
    paperType: "Short",
    areaChair: "~Area_ChairC",
    completedReviews: 1,
    expectedReviews: 3,
    readyForRebuttal: false,
    authorResponseReady: false,
    acChecklistReady: false,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    recommendationPosted: false,
    reviewerConfidence: { average: 2, values: [2] },
    soundnessScore: { average: 2, values: [2] },
    excitementScore: { average: 2, values: [2] },
    overallAssessment: { average: null, values: [] },
    metaReviewScore: null,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper107"
  }
];

const withdrawnPapersFixture: WithdrawnPaperRecord[] = [
  {
    paperNumber: 64,
    paperId: "paper64",
    paperTitle: "Withdrawn Work on Robust Review Signals",
    paperType: "Long",
    areaChair: "~Area_ChairWithdrawn",
    status: "ACL ARR 2026 March Withdrawn",
    forumUrl: "https://openreview.net/forum?id=paper64"
  }
];

function renderPapersPanel(
  withdrawnPapers: WithdrawnPaperRecord[] = [],
  venueStage: VenueStage = "ARR Stage",
  onExport?: () => void,
  papers: PaperRecord[] = papersFixture
) {
  return render(createElement(PapersPanel, { onExport, papers, venueStage, withdrawnPapers }));
}

function getPaperOrder() {
  return screen
    .getAllByRole("button")
    .filter((button) => /^\d+$/.test((button.textContent || "").trim()))
    .map((button) => Number(button.textContent));
}

function paperMetric(label: string) {
  const summary = screen.getByLabelText("Papers summary");
  const card = within(summary).getByText(label).closest<HTMLElement>(".paper-metric")!;
  return within(card);
}

describe("PapersPanel", () => {
  it("replaces the empty table with the venue empty state and keeps the summary", () => {
    renderPapersPanel([], "ARR Stage", undefined, []);

    expect(screen.getByRole("heading", { name: "No active papers to display." })).toBeVisible();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText(/no papers match/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText("0 papers")).toBeVisible();
    expect(paperMetric("Ready for rebuttal").getByRole("definition")).toHaveTextContent(/0\s*\/\s*0/);
    expect(within(screen.getByLabelText("Papers summary")).getAllByText("—")).toHaveLength(3);
    expect(paperMetric("Missing reviews").getByRole("definition")).toHaveTextContent("0");
  });

  it("keeps withdrawn papers visible when no active papers are available", () => {
    renderPapersPanel(withdrawnPapersFixture, "ARR Stage", undefined, []);

    expect(screen.getByRole("heading", { name: "No active papers to display." })).toBeVisible();
    expect(within(screen.getByRole("table")).getByText(withdrawnPapersFixture[0].paperTitle)).toBeVisible();
  });

  it("keeps export disabled for an empty commitment venue", () => {
    renderPapersPanel([], "Commitment Stage", vi.fn(), []);

    expect(screen.getByRole("heading", { name: "No active papers to display." })).toBeVisible();
    expect(screen.getByRole("button", { name: "Export XLSX" })).toBeDisabled();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("distinguishes an unmatched search and restores rows when cleared", async () => {
    renderPapersPanel();
    const user = userEvent.setup();
    const search = screen.getByLabelText("Search papers");
    await user.type(search, "no-such-paper");

    expect(await screen.findByRole("heading", { name: "No papers match the current search." })).toBeVisible();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByLabelText("3 papers")).toBeVisible();
    expect(paperMetric("AC checklists").getByText("—")).toBeVisible();
    expect(search).toHaveFocus();

    await user.clear(search);
    expect(await screen.findByRole("table")).toBeVisible();
    expect(getPaperOrder()).toEqual([42, 88, 107]);
    expect(screen.queryByText(/no papers match/i)).not.toBeInTheDocument();
  });

  it("uses an explicit API paper total for the title pill", () => {
    render(
      createElement(PapersPanel, {
        papers: papersFixture,
        totalPapers: 17,
        withdrawnPapers: []
      })
    );

    expect(screen.getByLabelText("17 papers")).toHaveTextContent("17");
    expect(screen.queryByLabelText(`${papersFixture.length} papers`)).not.toBeInTheDocument();
  });

  it("uses a simplified control bar and reveals the OpenReview action only in the expanded row", async () => {
    renderPapersPanel();
    const user = userEvent.setup();

    expect(screen.getByLabelText(`${papersFixture.length} papers`)).toHaveTextContent(
      String(papersFixture.length)
    );
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    expect(screen.getByPlaceholderText("Search paper #, AC, or type")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open in OpenReview" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/search papers/i), "paper107");

    expect(screen.getByRole("button", { name: "107" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "42" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "107" }));

    expect(screen.getByText("Compact Methods for Review Calibration")).toBeInTheDocument();
    expect(await screen.findByText("Reviewer score breakdown")).toBeInTheDocument();
    expect(screen.queryByText("Paper status")).not.toBeInTheDocument();
    expect(screen.queryByText("Review readiness")).not.toBeInTheDocument();
    expect(screen.queryByText("paper107")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open in OpenReview" })).toHaveAttribute(
      "href",
      "https://openreview.net/forum?id=paper107"
    );
    const openReviewLink = screen.getByRole("link", { name: "Open in OpenReview" });
    expect(openReviewLink).toHaveAttribute("target", "_blank");
    expect(openReviewLink.querySelector("svg")).toHaveClass("paper-detail-openreview-icon");
    expect(screen.getByRole("textbox", { name: "Meta-review for paper 107" })).toHaveTextContent(
      "No meta-review text is available."
    );
    expect(screen.getByLabelText("Meta-review score N/A")).toBeInTheDocument();
  });

  it("shows a meta-review score even when the review text is unavailable", async () => {
    renderPapersPanel();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "88" }));

    expect(screen.getByLabelText("Meta-review score 2.2")).toHaveTextContent("Score 2.2");
    expect(screen.getByRole("textbox", { name: "Meta-review for paper 88" })).toHaveTextContent(
      "No meta-review text is available."
    );
  });

  it("shows the submitted meta-review text and score in the expanded paper detail", async () => {
    renderPapersPanel();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "42" }));

    const metaReview = screen.getByRole("textbox", { name: "Meta-review for paper 42" });
    expect(metaReview).toHaveAttribute("aria-readonly", "true");
    expect(metaReview).toHaveTextContent("Metareview: Strong paper with a clear contribution.");
    expect(metaReview).toHaveTextContent("Summary Of Suggested Revisions: Clarify the ablation setup.");
    const metaReviewScore = screen.getByLabelText("Meta-review score 4.0");
    expect(metaReviewScore).toHaveTextContent("Score 4.0");
    expect(screen.getByRole("heading", { name: "Meta-review" }).parentElement).toContainElement(
      metaReviewScore
    );
  });

  it("sorts through clickable headers and keeps missing meta/overall values at the end", async () => {
    renderPapersPanel();
    const user = userEvent.setup();

    expect(getPaperOrder()).toEqual([42, 88, 107]);
    expect(screen.getByRole("columnheader", { name: /paper/i })).toHaveAttribute("aria-sort", "ascending");

    await user.click(screen.getByRole("button", { name: "Paper" }));
    expect(getPaperOrder()).toEqual([107, 88, 42]);
    expect(screen.getByRole("columnheader", { name: /paper/i })).toHaveAttribute("aria-sort", "descending");

    await user.click(screen.getByRole("button", { name: "Reviews" }));
    expect(getPaperOrder()).toEqual([42, 88, 107]);
    expect(screen.getByRole("columnheader", { name: /reviews/i })).toHaveAttribute("aria-sort", "descending");

    await user.click(screen.getByRole("button", { name: "Reviews" }));
    expect(getPaperOrder()).toEqual([107, 88, 42]);
    expect(screen.getByRole("columnheader", { name: /reviews/i })).toHaveAttribute("aria-sort", "ascending");

    await user.click(screen.getByRole("button", { name: "Ready" }));
    expect(getPaperOrder()).toEqual([42, 88, 107]);
    expect(screen.getByRole("columnheader", { name: /ready/i })).toHaveAttribute("aria-sort", "descending");

    await user.click(screen.getByRole("button", { name: "Ready" }));
    expect(getPaperOrder()).toEqual([88, 107, 42]);
    expect(screen.getByRole("columnheader", { name: /ready/i })).toHaveAttribute("aria-sort", "ascending");

    await user.click(screen.getByRole("button", { name: "Meta" }));
    expect(getPaperOrder()).toEqual([42, 88, 107]);

    await user.click(screen.getByRole("button", { name: "Overall" }));
    expect(getPaperOrder()).toEqual([42, 88, 107]);
  });

  it("sorts review counts by finished reviews before total assigned reviews", async () => {
    const reviewSortPapers: PaperRecord[] = [
      ...papersFixture,
      {
        ...papersFixture[0],
        paperNumber: 121,
        paperId: "paper121",
        paperTitle: "A Paper With Five Assigned Reviews",
        completedReviews: 3,
        expectedReviews: 5,
        forumUrl: "https://openreview.net/forum?id=paper121"
      }
    ];
    renderPapersPanel([], "ARR Stage", undefined, reviewSortPapers);
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Reviews" }));
    expect(getPaperOrder()).toEqual([121, 42, 88, 107]);

    await user.click(screen.getByRole("button", { name: "Reviews" }));
    expect(getPaperOrder()).toEqual([107, 88, 42, 121]);
  });

  it("renders compact icon status markers in the table", () => {
    renderPapersPanel();

    const table = screen.getByRole("table");
    const statusIcons = within(table).getAllByRole("img");

    expect(statusIcons).toHaveLength(10);
    expect(within(table).getByRole("img", { name: "Ready: Yes" })).toBeInTheDocument();
    expect(within(table).getAllByRole("img", { name: "Ready: No" })).toHaveLength(2);
    expect(within(table).getAllByRole("img", { name: "Responses: No" })).toHaveLength(2);
    expect(within(table).getByRole("img", { name: "Meta-review: No" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /recommendation/i })).not.toBeInTheDocument();
    expect(within(table).queryByText("YES")).not.toBeInTheDocument();
    expect(within(table).queryByText("NO")).not.toBeInTheDocument();
  });

  it("uses commitment-stage columns without changing the ARR table", () => {
    renderPapersPanel([], "Commitment Stage");

    expect(screen.queryByRole("columnheader", { name: /area chair/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /^reviews/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /^ready/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /^responses/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /^checklist/i })).not.toBeInTheDocument();

    expect(screen.getByRole("columnheader", { name: /resubmission/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /pre-print/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /has confidential/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /issue report/i })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /reviewer confidence/i })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /^confidence/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /soundness/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /excitement/i })).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("columnheader")
        .map((header) => (header.textContent || "").replace(/[↕↑↓]/g, "").trim())
    ).toEqual([
      "Paper",
      "Type",
      "Resubmission",
      "Pre-print",
      "Has confidential",
      "Issue report",
      "Soundness",
      "Excitement",
      "Confidence",
      "Overall",
      "Meta"
    ]);
    expect(screen.queryByRole("columnheader", { name: /recommendation/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /recommendation:/i })).not.toBeInTheDocument();
    expect(screen.getAllByText("4.0").length).toBeGreaterThan(0);
    expect(screen.queryByText("4.0 (4.0 / 4.0 / 4.0)")).not.toBeInTheDocument();
  });

  it("left-aligns the ARR Overall heading and summaries with different review counts", () => {
    renderPapersPanel();

    expect(screen.getByRole("columnheader", { name: "Overall" })).toHaveClass("papers-table-column-text");
    for (const summary of ["4.0 (4.0 / 4.0 / 4.0)", "3.2 (3.0 / 3.4)"]) {
      expect(screen.getByRole("cell", { name: summary })).toHaveClass(
        "papers-table-column-text", "papers-table-column-priority"
      );
    }
    expect(screen.getByRole("columnheader", { name: "Meta" })).toHaveClass("papers-table-column-center");
  });

  it("centers commitment status and score columns while emphasizing Meta and Overall", () => {
    const { container } = renderPapersPanel([], "Commitment Stage");
    const centeredColumns = [
      "resubmission",
      "preprint",
      "hasConfidential",
      "issueReport",
      "metaReviewScore",
      "overallAssessment",
      "soundnessScore",
      "excitementScore",
      "reviewerConfidence"
    ];

    for (const column of centeredColumns) {
      expect(container.querySelector(`th[data-column="${column}"]`)).toHaveClass(
        "papers-table-column-center"
      );
      expect(container.querySelector(`td[data-column="${column}"]`)).toHaveClass(
        "papers-table-column-center"
      );
    }

    for (const column of ["metaReviewScore", "overallAssessment"]) {
      expect(container.querySelector(`th[data-column="${column}"]`)).not.toHaveClass(
        "papers-table-column-priority"
      );
      expect(container.querySelector(`td[data-column="${column}"]`)).toHaveClass(
        "papers-table-column-priority"
      );
    }

    expect(container.querySelector('th[data-column="paperNumber"]')).toHaveClass(
      "papers-table-column-text"
    );
    expect(container.querySelector('th[data-column="paperType"]')).toHaveClass(
      "papers-table-column-text"
    );
  });

  it("reveals paper details when clicking any table row cell", async () => {
    renderPapersPanel();
    const user = userEvent.setup();

    await user.click(screen.getByText("~Area_ChairA"));

    expect(await screen.findByText("Reviewer score breakdown")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open in OpenReview" })).toHaveAttribute(
      "href",
      "https://openreview.net/forum?id=paper88"
    );
  });

  it("only reformats changed rows when expanding, sorting, filtering and refreshing papers", async () => {
    const counts = vi.spyOn(format, "formatCountPair");
    const user = userEvent.setup();
    const { rerender } = renderPapersPanel();
    expect(counts).toHaveBeenCalledTimes(3);

    counts.mockClear();
    await user.click(screen.getByRole("button", { name: "42" }));
    expect(screen.getByRole("textbox", { name: "Meta-review for paper 42" })).toBeVisible();
    expect(counts.mock.calls).toEqual([[3, 4]]);

    counts.mockClear();
    await user.click(screen.getByRole("button", { name: "Paper" }));
    await user.type(screen.getByLabelText("Search papers"), "Long");
    expect(getPaperOrder()).toEqual([88, 42]);
    expect(screen.getByRole("button", { name: "42" })).toHaveAttribute("aria-expanded", "true");
    expect(counts).not.toHaveBeenCalled();

    const papers = [{ ...papersFixture[0], completedReviews: 4 }, ...papersFixture.slice(1)];
    rerender(createElement(PapersPanel, { papers, withdrawnPapers: [] }));
    expect(screen.getByRole("cell", { name: "4 / 4" })).toBeVisible();
    expect(counts.mock.calls).toEqual([[4, 4]]);
  });

  it("updates all four ARR cards with the filtered view while keeping the venue total", async () => {
    renderPapersPanel();
    const user = userEvent.setup();
    const search = screen.getByLabelText("Search papers");
    const ready = paperMetric("Ready for rebuttal");
    const missing = paperMetric("Missing reviews");
    const checklists = paperMetric("AC checklists");
    const meta = paperMetric("Meta-reviews");

    expect(ready.getByRole("definition")).toHaveTextContent(/1\s*\/\s*3/);
    expect(ready.getByText("33%")).toBeVisible();
    expect(missing.getByText("3")).toHaveTextContent("across 2 papers");
    expect(missing.queryByText(/%/)).not.toBeInTheDocument();
    expect(checklists.getByText("67%")).toBeVisible();
    expect(meta.getByText("67%")).toBeVisible();

    await user.type(search, "107");
    expect(missing.getByText("2")).toHaveTextContent("across 1 paper");
    expect(checklists.getByText("0%")).toBeVisible();
    expect(meta.getByText("0%")).toBeVisible();
    expect(screen.getByLabelText("3 papers")).toBeVisible();

    await user.clear(search);
    await user.type(search, "42");
    expect(ready.getByRole("definition")).toHaveTextContent(/1\s*\/\s*1/);
    expect(ready.getByText("100%")).toBeVisible();
    expect(missing.getByRole("definition")).toHaveTextContent(/^0$/);
    expect(checklists.getByText("100%")).toBeVisible();
    expect(meta.getByText("100%")).toBeVisible();
  });

  it("explains the three-review threshold and counts only the shortfall for papers at 3/4 and 2/4", async () => {
    const user = userEvent.setup();
    renderPapersPanel([], "ARR Stage", undefined, [
      papersFixture[0],
      { ...papersFixture[1], expectedReviews: 4 }
    ]);

    const summary = within(screen.getByLabelText("Papers summary"));
    expect(summary.getAllByRole("button")).toHaveLength(2);
    const ready = summary.getByRole("button", { name: "About Ready for rebuttal" });
    const missing = summary.getByRole("button", { name: "About Missing reviews" });
    expect(paperMetric("Ready for rebuttal").getByRole("definition")).toHaveTextContent(/1\s*\/\s*2/);
    expect(paperMetric("Missing reviews").getByText("1")).toHaveTextContent("across 1 paper");
    expect(summary.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.hover(ready);
    expect(summary.getByRole("tooltip")).toHaveTextContent(/at least 3 submitted reviews.*3\/4.*ready/i);
    await user.unhover(ready);
    await user.click(missing);
    await user.unhover(missing);
    expect(summary.getByRole("tooltip")).toHaveTextContent(/3\/4 adds 0.*2\/4 adds 1/);
    expect(missing).toHaveAccessibleDescription(/reviews needed to reach 3 per paper/i);
    await user.keyboard("{Escape}");
    expect(summary.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("counts completed checklists and scored meta-reviews independently", () => {
    renderPapersPanel([], "ARR Stage", undefined, [{ ...papersFixture[1], acChecklistReady: false }]);

    expect(paperMetric("AC checklists").getByText("0%")).toBeVisible();
    expect(paperMetric("Meta-reviews").getByText("100%")).toBeVisible();
  });

  it("counts matching commitment papers by flag without mixing in ARR readiness or recommendation metrics", async () => {
    renderPapersPanel([], "Commitment Stage");
    const user = userEvent.setup();
    const summary = within(screen.getByLabelText("Commitment papers summary"));
    const count = (label: string) => summary.getByText(label).closest("dl")!.querySelector("dd");

    for (const label of ["Resubmissions", "Issue reports", "Confidential", "Preprints"]) {
      expect(count(label)).toHaveTextContent(/^1\s*\/\s*3$/);
    }
    await user.type(screen.getByLabelText("Search papers"), "88");
    expect(count("Resubmissions")).toHaveTextContent(/^0\s*\/\s*1$/);
    expect(count("Issue reports")).toHaveTextContent(/^1\s*\/\s*1$/);
    expect(count("Confidential")).toHaveTextContent(/^0\s*\/\s*1$/);
    expect(count("Preprints")).toHaveTextContent(/^1\s*\/\s*1$/);
    await user.type(screen.getByLabelText("Search papers"), "no-match");
    expect(summary.getAllByText("—")).toHaveLength(4);
  });

  it("shows the commitment export action without a recommendation counter", async () => {
    const onExport = vi.fn();
    renderPapersPanel([], "Commitment Stage", onExport);
    const user = userEvent.setup();

    expect(screen.queryByText("Export Papers")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Papers summary")).not.toBeInTheDocument();
    expect(screen.queryByText("Ready for rebuttal")).not.toBeInTheDocument();
    expect(screen.queryByText("Missing reviews")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Recommendation summary")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/search papers/i), "107");

    const exportButton = screen.getByRole("button", { name: "Export XLSX" });
    expect(exportButton.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    await user.click(exportButton);

    expect(onExport).toHaveBeenCalledTimes(1);
  });

  it("shows withdrawn papers in a separate panel below the active workspace", () => {
    renderPapersPanel(withdrawnPapersFixture);

    const [paper] = withdrawnPapersFixture;
    expect(screen.getByText("Withdrawn Papers")).toBeInTheDocument();
    expect(screen.getByText(paper.paperTitle)).toHaveAttribute("title", paper.paperTitle);
    expect(screen.getByText("~Area_ChairWithdrawn")).toBeInTheDocument();
    expect(screen.getByText(paper.status)).toHaveAttribute("title", paper.status);
    const link = screen.getByRole("link", { name: "Open paper thread #64 on OpenReview" });
    expect(link).toHaveAttribute("href", paper.forumUrl);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
    expect(link.querySelector("svg")).toBeInTheDocument();
    expect(link).toHaveTextContent(/^$/);
  });
});
