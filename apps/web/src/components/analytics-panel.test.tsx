import { createElement } from "react";
import { render, screen, within } from "@testing-library/react";

import AnalyticsPanel from "@/components/analytics-panel";
import type { AnalyticsInfo, PaperRecord, VenueStage } from "@/lib/types";

const analyticsFixture: AnalyticsInfo = {
  overallAssessmentHistogram: [
    { label: "1.0-1.5", center: 1.25, count: 0 },
    { label: "3.0-3.5", center: 3.25, count: 2 }
  ],
  metaReviewDistribution: [
    { score: 1, count: 0 },
    { score: 3, count: 1 }
  ],
  pairedScatter: []
};

const papersFixture: PaperRecord[] = [
  {
    paperNumber: 1,
    paperId: "paper1",
    paperTitle: "A Long Paper",
    paperType: "Long",
    areaChair: "~Area_Chair1",
    completedReviews: 0,
    expectedReviews: 3,
    readyForRebuttal: false,
    authorResponseReady: false,
    acChecklistReady: false,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    recommendationPosted: true,
    recommendation: "Possible Findings",
    presentationForm: "Poster",
    reviewerConfidence: { average: null, values: [] },
    soundnessScore: { average: null, values: [] },
    excitementScore: { average: null, values: [] },
    overallAssessment: { average: null, values: [] },
    metaReviewScore: null,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper1"
  },
  {
    paperNumber: 2,
    paperId: "paper2",
    paperTitle: "A Second Long Paper",
    paperType: "Long",
    areaChair: "~Area_Chair1",
    completedReviews: 2,
    expectedReviews: 3,
    readyForRebuttal: false,
    authorResponseReady: false,
    acChecklistReady: false,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    recommendationPosted: true,
    recommendation: "Possible Findings",
    presentationForm: "Either",
    reviewerConfidence: { average: 3, values: [3] },
    soundnessScore: { average: 3, values: [3] },
    excitementScore: { average: 3, values: [3] },
    overallAssessment: { average: 3, values: [3] },
    metaReviewScore: 3.5,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper2"
  },
  {
    paperNumber: 3,
    paperId: "paper3",
    paperTitle: "A Short Paper",
    paperType: "Short",
    areaChair: "~Area_Chair2",
    completedReviews: 3,
    expectedReviews: 3,
    readyForRebuttal: true,
    authorResponseReady: false,
    acChecklistReady: false,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    recommendationPosted: true,
    recommendation: "Accept",
    presentationForm: "Poster",
    reviewerConfidence: { average: 4, values: [4] },
    soundnessScore: { average: 4, values: [4] },
    excitementScore: { average: 4, values: [4] },
    overallAssessment: { average: 4, values: [4] },
    metaReviewScore: 3,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper3"
  }
];

function renderAnalytics(
  analytics = analyticsFixture,
  papers = papersFixture,
  venueStage: VenueStage = "Commitment Stage"
) {
  return render(createElement(AnalyticsPanel, { analytics, papers, venueStage }));
}

describe("AnalyticsPanel", () => {
  it("shows paper stats before secondary analytics", () => {
    renderAnalytics();

    const paperStatsHeading = screen.getByRole("heading", { name: "Paper Stats" });
    const recommendationHeading = screen.getByRole("heading", { name: "SAC Recommendation" });
    const analyticsHeading = screen.getByRole("heading", { name: "Analytics" });

    expect(paperStatsHeading.compareDocumentPosition(recommendationHeading)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(recommendationHeading.compareDocumentPosition(analyticsHeading)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(screen.getByText("Paper type mix")).toBeInTheDocument();
    expect(screen.getByText("Completed reviews per paper")).toBeInTheDocument();
    expect(screen.getByText("Recommendation distribution")).toBeInTheDocument();
    const paperTypeBreakdown = screen.getByLabelText("Paper type breakdown");
    const recommendationBreakdown = screen.getByLabelText("Recommendation breakdown");
    expect(within(paperTypeBreakdown).getByText("2 (67%)")).toBeInTheDocument();
    expect(within(paperTypeBreakdown).getByText("1 (33%)")).toBeInTheDocument();
    expect(within(recommendationBreakdown).getByText("Possible Findings")).toBeInTheDocument();
    expect(within(recommendationBreakdown).getByText("2 (67%)")).toBeInTheDocument();
    expect(within(recommendationBreakdown).getByText("Accept")).toBeInTheDocument();
    expect(within(recommendationBreakdown).getByText("1 (33%)")).toBeInTheDocument();
    expect(
      [...recommendationBreakdown.querySelectorAll(".paper-stats-legend-item")].map(
        (item) => item.querySelectorAll("span")[1]?.textContent
      )
    ).toEqual(["Accept", "Possible Findings"]);
    expect(screen.getByText("Presentation form distribution")).toBeInTheDocument();
    const presentationFormBreakdown = screen.getByLabelText("Presentation form breakdown");
    expect(within(presentationFormBreakdown).getByText("Poster")).toBeInTheDocument();
    expect(within(presentationFormBreakdown).getByText("2 (67%)")).toBeInTheDocument();
    expect(within(presentationFormBreakdown).getByText("Either")).toBeInTheDocument();
    expect(within(presentationFormBreakdown).getByText("1 (33%)")).toBeInTheDocument();
    const recommendationRelationshipHeading = screen.getByText(
      "Recommendation by meta-review and overall assessment"
    );
    const recommendationRelationshipSurface = recommendationRelationshipHeading.closest(
      ".chart-surface"
    );
    expect(recommendationRelationshipSurface).toHaveClass("recommendation-relationship-surface");
    expect(recommendationRelationshipSurface?.querySelector(".chart-frame")).toHaveClass("tall");
    const recommendationRelationshipSeries = within(
      recommendationRelationshipSurface as HTMLElement
    ).getByLabelText(
      "Recommendation relationship series"
    );
    expect(within(recommendationRelationshipSeries).getByText("Accept")).toBeInTheDocument();
    expect(
      within(recommendationRelationshipSeries).getByText("Possible Findings")
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("SAC recommendation placeholder")).not.toBeInTheDocument();
    const scoreDistributionHeading = screen.getByText("Overall and reviewer score distributions");
    const individualOverallHeading = screen.getByText("Individual overall scores");
    const scoreStatisticsHeading = screen.getByRole("heading", { name: "Score statistics" });
    const metaReviewHeading = screen.getByText("Meta-review and confidence score distribution");
    const scatterHeading = screen.getByText("Meta-review score vs overall assessment");

    expect(scoreDistributionHeading).toBeInTheDocument();
    expect(individualOverallHeading).toBeInTheDocument();
    expect(scoreStatisticsHeading.closest(".score-statistics-surface")).toBeInTheDocument();
    expect(scoreStatisticsHeading.compareDocumentPosition(scoreDistributionHeading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(scoreDistributionHeading.compareDocumentPosition(individualOverallHeading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(individualOverallHeading.compareDocumentPosition(metaReviewHeading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(metaReviewHeading.compareDocumentPosition(scatterHeading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(screen.getByLabelText("Score series")).getByText("Overall")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Score series")).getByText("Excitement")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Score series")).getByText("Soundness")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Score series")).getByText("Confidence")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Individual overall score series")).getByText("Reviews")).toBeInTheDocument();
    expect(screen.queryByText("At a glance")).not.toBeInTheDocument();
    expect(screen.queryByText(/Calculated from each paper/)).not.toBeInTheDocument();
    expect(metaReviewHeading).toBeInTheDocument();
    expect(within(screen.getByLabelText("Meta-review series")).getByText("Meta-review")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Meta-review series")).queryByText("Confidence")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Paired score series")).not.toBeInTheDocument();
    expect(screen.getByText("0 reviews: 1 paper (33%)")).toBeInTheDocument();
  });

  it("shows min, max, average, and median for the four reviewer score series", () => {
    renderAnalytics();

    const overallTable = screen.getByRole("table", { name: "Overall and excitement score statistics" });
    const reviewerTable = screen.getByRole("table", { name: "Soundness and confidence score statistics" });
    const overallRow = within(overallTable).getByRole("row", { name: /Overall/ });
    const excitementRow = within(overallTable).getByRole("row", { name: /Excitement/ });
    const soundnessRow = within(reviewerTable).getByRole("row", { name: /Soundness/ });
    const confidenceRow = within(reviewerTable).getByRole("row", { name: /Confidence/ });

    expect(within(overallTable).getByRole("columnheader", { name: "Min" })).toBeInTheDocument();
    expect(within(overallTable).getByRole("columnheader", { name: "Max" })).toBeInTheDocument();
    expect(within(overallTable).getByRole("columnheader", { name: "Average" })).toBeInTheDocument();
    expect(within(overallTable).getByRole("columnheader", { name: "Median" })).toBeInTheDocument();
    expect(within(overallRow).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "3.00",
      "4.00",
      "3.50",
      "3.50"
    ]);
    expect(within(excitementRow).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "3.00",
      "4.00",
      "3.50",
      "3.50"
    ]);
    expect(within(soundnessRow).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "3.00",
      "4.00",
      "3.50",
      "3.50"
    ]);
    expect(within(confidenceRow).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "3.00",
      "4.00",
      "3.50",
      "3.50"
    ]);
  });

  it("shows unavailable statistics when a score series has no values", () => {
    renderAnalytics(analyticsFixture, [papersFixture[0]]);

    const overallTable = screen.getByRole("table", { name: "Overall and excitement score statistics" });
    const overallRow = within(overallTable).getByRole("row", { name: /Overall/ });

    expect(within(overallRow).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "—",
      "—",
      "—",
      "—"
    ]);
    expect(screen.getByText("No paired recommendation scores yet.")).toBeInTheDocument();
  });

  it("shows four matching empty score panels when all histogram counts are zero", () => {
    renderAnalytics({
      overallAssessmentHistogram: analyticsFixture.overallAssessmentHistogram.map((bin) => ({ ...bin, count: 0 })),
      metaReviewDistribution: [],
      pairedScatter: []
    }, []);

    for (const title of [
      "Overall and reviewer score distributions",
      "Individual overall scores",
      "Meta-review and confidence score distribution",
      "Meta-review score vs overall assessment"
    ]) {
      const panel = screen.getByRole("heading", { name: title }).closest<HTMLElement>(".chart-surface")!;
      expect(panel.querySelector(".empty-state.inset .empty-state-icon")).toBeInTheDocument();
      expect(panel.querySelector(".chart-frame, .score-series-legend")).not.toBeInTheDocument();
      expect(within(panel).getByRole("button", { name: "More information" })).toHaveAccessibleDescription();
    }
    expect(screen.queryByText(/^0 reviews:/)).not.toBeInTheDocument();
  });

  it("keeps the review count for an unscored paper without drawing score distributions", () => {
    renderAnalytics({ ...analyticsFixture, overallAssessmentHistogram: [] }, [papersFixture[0]]);

    expect(screen.getByText("0 reviews: 1 paper (100%)")).toBeInTheDocument();
    expect(screen.getByText("No reviewer scores yet.")).toBeInTheDocument();
    expect(screen.getByText("No individual overall scores yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Score series")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Individual overall score series")).not.toBeInTheDocument();
  });

  it("plots available reviewer scores independently of individual overall scores", () => {
    renderAnalytics({ ...analyticsFixture, overallAssessmentHistogram: [] }, [
      { ...papersFixture[0], completedReviews: 1, reviewerConfidence: { average: 4, values: [4] } }
    ]);

    expect(screen.getByLabelText("Score series")).toHaveTextContent(/^Confidence$/);
    expect(screen.queryByText("No reviewer scores yet.")).not.toBeInTheDocument();
    expect(screen.getByText("No individual overall scores yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Individual overall score series")).not.toBeInTheDocument();
  });

  it("shows meta-review confidence only when meta-review confidence scores are available", () => {
    const papersWithMetaReviewConfidence = papersFixture.map((paper) =>
      paper.paperNumber === 3 ? { ...paper, metaReviewConfidence: { average: 4, values: [4] } } : paper
    );

    renderAnalytics(analyticsFixture, papersWithMetaReviewConfidence);

    expect(within(screen.getByLabelText("Meta-review series")).getByText("Confidence")).toBeInTheDocument();
  });

  it("shows an empty state and hides the legend when no meta-review scores are available", () => {
    const analyticsWithoutMetaReviews: AnalyticsInfo = {
      ...analyticsFixture,
      metaReviewDistribution: analyticsFixture.metaReviewDistribution.map((point) => ({ ...point, count: 0 }))
    };

    renderAnalytics(analyticsWithoutMetaReviews);

    expect(screen.getByText("No meta-review scores yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Meta-review series")).not.toBeInTheDocument();
  });

  it("shows the paired score legend only when paired score data is available", () => {
    const analyticsWithPairedScores: AnalyticsInfo = {
      ...analyticsFixture,
      pairedScatter: [
        {
          paperNumber: 3,
          paperLabel: "Paper 3",
          areaChair: "~Area_Chair2",
          overallAssessment: 4,
          metaReviewScore: 3
        }
      ]
    };

    renderAnalytics(analyticsWithPairedScores);

    expect(within(screen.getByLabelText("Paired score series")).getByText("Paired scores")).toBeInTheDocument();
  });

  it("shows an empty recommendation state when no SAC recommendations are posted", () => {
    const papersWithoutRecommendations = papersFixture.map((paper) => ({
      ...paper,
      recommendationPosted: false,
      recommendation: ""
    }));

    renderAnalytics(analyticsFixture, papersWithoutRecommendations);

    expect(screen.getByText("No SAC recommendations yet.")).toBeInTheDocument();
    expect(screen.getByText("No paired recommendation scores yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Recommendation breakdown")).not.toBeInTheDocument();
  });

  it("shows an empty presentation-form state when no forms are posted", () => {
    const papersWithoutPresentationForms = papersFixture.map((paper) => ({
      ...paper,
      presentationForm: ""
    }));

    renderAnalytics(analyticsFixture, papersWithoutPresentationForms);

    expect(screen.getByText("No presentation forms yet.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Presentation form breakdown")).not.toBeInTheDocument();
  });

  it("uses paired Main and Findings colors with a light grey Reject", () => {
    const recommendations = [
      ["Definitely Main Conference", "#315fd6"],
      ["Main Conference or Findings", "#75a7f0"],
      ["Definitely Findings", "#d94f70"],
      ["Possible Findings", "#e58a1f"],
      ["Reject", "#9aa8bd"]
    ] as const;
    renderAnalytics(
      analyticsFixture,
      recommendations.map(([recommendation], index) => ({
        ...papersFixture[2],
        paperNumber: 100 + index,
        paperId: `color-paper-${index}`,
        paperTitle: `Color paper ${index}`,
        recommendation
      }))
    );

    const breakdown = screen.getByLabelText("Recommendation breakdown");
    for (const [recommendation, color] of recommendations) {
      const swatch = within(breakdown)
        .getByText(recommendation)
        .closest(".paper-stats-legend-item")
        ?.querySelector(".paper-stats-swatch");
      expect(swatch).toHaveStyle({ background: color });
    }
    expect(
      [
        ...screen
          .getByLabelText("Recommendation relationship series")
          .querySelectorAll(".recommendation-series-symbol")
      ].map((symbol) => symbol.getAttribute("data-shape"))
    ).toEqual(["circle", "diamond", "square", "triangle", "cross"]);
  });

  it("keeps recommendation severity order independent of category counts", () => {
    const recommendationCounts = [
      ["Definitely Main Conference", 5],
      ["Main Conference or Findings", 4],
      ["Definitely Findings", 3],
      ["Possible Findings", 2],
      ["Reject", 1]
    ] as const;
    let paperNumber = 200;
    const papers = recommendationCounts.flatMap(([recommendation, count]) =>
      Array.from({ length: count }, () => {
        paperNumber += 1;
        return {
          ...papersFixture[2],
          paperNumber,
          paperId: `order-paper-${paperNumber}`,
          paperTitle: `Order paper ${paperNumber}`,
          recommendation
        };
      })
    );

    renderAnalytics(analyticsFixture, papers);

    const breakdown = screen.getByLabelText("Recommendation breakdown");
    expect(
      [...breakdown.querySelectorAll(".paper-stats-legend-item")].map(
        (item) => item.querySelectorAll("span")[1]?.textContent
      )
    ).toEqual(recommendationCounts.map(([recommendation]) => recommendation));
  });

  it("keeps SAC recommendation analytics out of ARR venues", () => {
    renderAnalytics(analyticsFixture, papersFixture, "ARR Stage");

    expect(screen.queryByRole("heading", { name: "SAC Recommendation" })).not.toBeInTheDocument();
  });
});
