import { createElement } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { RecommendationPanel } from "@/components/recommendation-panel";
import type { PaperRecord } from "@/lib/types";

const papersFixture: PaperRecord[] = [
  {
    paperNumber: 42,
    paperId: "paper42",
    paperTitle: "A Careful Study of Reviewer Discussion Dynamics",
    paperType: "Long",
    areaChair: "~Area_ChairB",
    completedReviews: 3,
    expectedReviews: 3,
    readyForRebuttal: true,
    authorResponseReady: true,
    acChecklistReady: true,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    recommendationPosted: true,
    recommendation: "Possible Findings",
    recommendationConfidence: 3,
    presentationForm: "Poster",
    bestPaperRecommended: false,
    reviewerConfidence: { average: 4, values: [4] },
    soundnessScore: { average: 4, values: [4] },
    excitementScore: { average: 3, values: [3] },
    overallAssessment: { average: 3.7, values: [4, 3.5] },
    metaReviewScore: 4,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=commitment-42"
  },
  {
    paperNumber: 88,
    paperId: "paper88",
    paperTitle: "Flexible Presentation Planning",
    paperType: "Short",
    areaChair: "~Area_ChairA",
    completedReviews: 3,
    expectedReviews: 3,
    readyForRebuttal: true,
    authorResponseReady: true,
    acChecklistReady: true,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    recommendationPosted: true,
    recommendation: "Accept",
    recommendationConfidence: 4,
    presentationForm: "Either",
    bestPaperRecommended: true,
    reviewerConfidence: { average: 3, values: [3] },
    soundnessScore: { average: 3, values: [3] },
    excitementScore: { average: 3, values: [3] },
    overallAssessment: { average: 4.2, values: [4, 4.5] },
    metaReviewScore: 3.5,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=commitment-88"
  },
  {
    paperNumber: 107,
    paperId: "paper107",
    paperTitle: "Awaiting an SAC Recommendation",
    paperType: "Long",
    areaChair: "~Area_ChairC",
    completedReviews: 3,
    expectedReviews: 3,
    readyForRebuttal: true,
    authorResponseReady: true,
    acChecklistReady: true,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    recommendationPosted: false,
    recommendation: "",
    recommendationConfidence: null,
    presentationForm: "",
    bestPaperRecommended: null,
    reviewerConfidence: { average: 3, values: [3] },
    soundnessScore: { average: 3, values: [3] },
    excitementScore: { average: 3, values: [3] },
    overallAssessment: { average: null, values: [] },
    metaReviewScore: null,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=commitment-107"
  }
];

function paperOrder() {
  return screen
    .getAllByRole("link", { name: /open paper \d+ in openreview/i })
    .map((link) => Number(link.textContent));
}

function recommendationMetric(label: string) {
  const summary = screen.getByLabelText("Recommendation summary");
  const card = within(summary).getByText(label).closest<HTMLElement>(".paper-metric")!;
  return within(card).getByRole("definition");
}

describe("RecommendationPanel", () => {
  it("distinguishes an empty venue from an unmatched search and keeps pending papers", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<RecommendationPanel papers={[]} />);
    expect(screen.getByRole("heading", { name: "No papers available for recommendation." })).toBeVisible();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(recommendationMetric("Posted")).toHaveTextContent(/^0\s*\/\s*0$/);

    rerender(<RecommendationPanel papers={[papersFixture[2]]} />);
    expect(paperOrder()).toEqual([107]);
    expect(recommendationMetric("Pending")).toHaveTextContent(/^1$/);
    expect(recommendationMetric("Presentation forms")).toHaveTextContent(/^0\s*\/\s*0$/);
    const search = screen.getByLabelText("Search recommendations");
    await user.type(search, "unmatched");
    expect(await screen.findByRole("heading", { name: "No recommendations match the current search." })).toBeVisible();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(recommendationMetric("Pending")).toHaveTextContent(/^0$/);
    await user.clear(search);
    expect(paperOrder()).toEqual([107]);
  });

  it("renders the requested SAC recommendation fields as venue-provided text", () => {
    render(createElement(RecommendationPanel, { papers: papersFixture }));

    const table = screen.getByRole("table", { name: "SAC recommendations" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => (header.textContent || "").replace(/[↕↑↓]/g, "").trim())
    ).toEqual([
      "Paper",
      "Type",
      "Meta",
      "Overall",
      "Confidence",
      "Recommendation",
      "Presentation Form",
      "Best Paper"
    ]);
    expect(within(table).getByText("Possible Findings")).toBeInTheDocument();
    expect(within(table).getByText("Poster")).toBeInTheDocument();
    expect(within(table).getByText("Either")).toBeInTheDocument();
    expect(
      within(table).getByRole("img", { name: "Best paper recommendation: Yes" })
    ).toBeInTheDocument();
    expect(
      within(table).getByRole("img", { name: "Best paper recommendation: No" })
    ).toBeInTheDocument();
    expect(within(table).queryByText("Not posted")).not.toBeInTheDocument();
    expect(within(table).queryByText("Not specified")).not.toBeInTheDocument();
    expect(within(table).getAllByText("N/A").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByRole("link", { name: "Open paper 42 in OpenReview" })).toHaveAttribute(
      "href",
      "https://openreview.net/forum?id=commitment-42"
    );
  });

  it("filters recommendation text and updates all four summary cards", async () => {
    render(createElement(RecommendationPanel, { papers: papersFixture }));
    const user = userEvent.setup();

    expect(recommendationMetric("Posted")).toHaveTextContent(/^2\s*\/\s*3$/);
    expect(recommendationMetric("Pending")).toHaveTextContent(/^1$/);
    expect(recommendationMetric("Presentation forms")).toHaveTextContent(/^2\s*\/\s*2$/);
    expect(recommendationMetric("Best paper picks")).toHaveTextContent(/^1$/);
    await user.type(screen.getByLabelText("Search recommendations"), "possible findings");

    expect(paperOrder()).toEqual([42]);
    expect(recommendationMetric("Posted")).toHaveTextContent(/^1\s*\/\s*1$/);
    expect(recommendationMetric("Pending")).toHaveTextContent(/^0$/);
    expect(recommendationMetric("Presentation forms")).toHaveTextContent(/^1\s*\/\s*1$/);
    expect(recommendationMetric("Best paper picks")).toHaveTextContent(/^0$/);
  });

  it("counts forms and best paper picks only on posted recommendations", () => {
    const papers = [
      { ...papersFixture[0], recommendation: "", presentationForm: " " },
      { ...papersFixture[1], recommendationPosted: false },
      { ...papersFixture[2], presentationForm: "Poster", bestPaperRecommended: true }
    ];
    render(<RecommendationPanel papers={papers} />);

    expect(recommendationMetric("Posted")).toHaveTextContent(/^2\s*\/\s*3$/);
    expect(recommendationMetric("Presentation forms")).toHaveTextContent(/^1\s*\/\s*2$/);
    expect(recommendationMetric("Best paper picks")).toHaveTextContent(/^1$/);
  });

  it("sorts numeric recommendation fields and keeps missing values last", async () => {
    render(createElement(RecommendationPanel, { papers: papersFixture }));
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Confidence" }));
    expect(paperOrder()).toEqual([88, 42, 107]);

    await user.click(screen.getByRole("button", { name: "Confidence" }));
    expect(paperOrder()).toEqual([42, 88, 107]);
  });

  it("sorts best-paper recommendations with missing values last", async () => {
    render(createElement(RecommendationPanel, { papers: papersFixture }));
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "Best Paper" }));
    expect(paperOrder()).toEqual([88, 42, 107]);

    await user.click(screen.getByRole("button", { name: "Best Paper" }));
    expect(paperOrder()).toEqual([42, 88, 107]);
  });
});
