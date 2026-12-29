import { createElement } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { ACDashboardPanel } from "@/components/ac-dashboard-panel";
import type { AreaChairRecord, PaperRecord } from "@/lib/types";

let writeTextMock: ReturnType<typeof vi.fn>;

function mockClipboard() {
  writeTextMock = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: writeTextMock
    }
  });
}

const areaChairsFixture: AreaChairRecord[] = [
  {
    areaChair: "~Area_ChairReady",
    areaChairName: "Ready Chair",
    areaChairEmail: "ready@example.com",
    totalCompletedReviews: 6,
    totalExpectedReviews: 6,
    papersReady: 2,
    numPapers: 2,
    allReviewsReady: true,
    metaReviewsDone: 2,
    acChecklistDone: 2,
    allMetaReviewsReady: true
  },
  {
    areaChair: "~Area_ChairPending",
    areaChairName: "Pending Chair",
    areaChairEmail: "pending@example.com",
    totalCompletedReviews: 4,
    totalExpectedReviews: 6,
    papersReady: 1,
    numPapers: 2,
    allReviewsReady: false,
    metaReviewsDone: 1,
    acChecklistDone: 1,
    allMetaReviewsReady: false
  }
];

const papersFixture: PaperRecord[] = [
  {
    paperNumber: 101,
    paperId: "paper101",
    paperTitle: "A Fully Reviewed Paper",
    paperType: "Long",
    areaChair: "~Area_ChairReady",
    completedReviews: 3,
    expectedReviews: 3,
    readyForRebuttal: true,
    authorResponseReady: true,
    acChecklistReady: true,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    reviewerConfidence: { average: 4, values: [4, 4, 4] },
    soundnessScore: { average: 4, values: [4, 4, 4] },
    excitementScore: { average: 4, values: [4, 4, 4] },
    overallAssessment: { average: 4, values: [4, 4, 4] },
    metaReviewScore: 4,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper101"
  },
  {
    paperNumber: 201,
    paperId: "paper201",
    paperTitle: "A Paper Missing Reviews",
    paperType: "Long",
    areaChair: "~Area_ChairPending",
    completedReviews: 1,
    expectedReviews: 3,
    readyForRebuttal: false,
    authorResponseReady: false,
    acChecklistReady: false,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    reviewerConfidence: { average: 3, values: [3] },
    soundnessScore: { average: 3, values: [3] },
    excitementScore: { average: 2, values: [2] },
    overallAssessment: { average: 2.5, values: [2.5] },
    metaReviewScore: null,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper201"
  },
  {
    paperNumber: 202,
    paperId: "paper202",
    paperTitle: "A Ready Paper Awaiting Meta-review",
    paperType: "Short",
    areaChair: "~Area_ChairPending",
    completedReviews: 3,
    expectedReviews: 3,
    readyForRebuttal: true,
    authorResponseReady: true,
    acChecklistReady: true,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    reviewerConfidence: { average: 4, values: [4, 4, 4] },
    soundnessScore: { average: 3.5, values: [3, 4, 3.5] },
    excitementScore: { average: 3.5, values: [3, 4, 3.5] },
    overallAssessment: { average: 3.7, values: [3.5, 3.8, 3.8] },
    metaReviewScore: 3.5,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper202"
  }
];

function acMetricValue(label: string) {
  const summary = screen.getByLabelText("AC dashboard summary");
  const card = within(summary).getByText(label).closest<HTMLElement>(".paper-metric")!;
  return within(card).getByRole("definition");
}

describe("ACDashboardPanel", () => {
  beforeEach(() => {
    mockClipboard();
  });

  it("shows the empty state instead of table headers when there are no area chairs", () => {
    render(<ACDashboardPanel areaChairs={[]} papers={[]} />);

    expect(screen.getByRole("heading", { name: "No area chairs to display." })).toBeVisible();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByLabelText("0 area chairs")).toBeVisible();
    expect(acMetricValue("Missing meta-reviews")).toHaveTextContent(/^0$/);
    expect(acMetricValue("Ready for rebuttal")).toHaveTextContent(/0\s*\/\s*0/);
    expect(within(screen.getByLabelText("AC dashboard summary")).getAllByText("—")).toHaveLength(3);
    expect(screen.getByRole("button", { name: /copy emails for all/i })).toBeDisabled();
  });

  it("counts fully ready AC groups for progress and individual papers for missing meta-reviews", () => {
    const chairs = [
      { ...areaChairsFixture[0], metaReviewsDone: 1, allMetaReviewsReady: false },
      { ...areaChairsFixture[1], metaReviewsDone: 0, acChecklistDone: 2 }
    ];
    render(<ACDashboardPanel areaChairs={chairs} papers={papersFixture} />);

    expect(acMetricValue("Ready for rebuttal")).toHaveTextContent(/1\s*\/\s*2/);
    expect(acMetricValue("Missing meta-reviews")).toHaveTextContent(/^3(?!\d)/);
    expect(acMetricValue("AC checklists")).toHaveTextContent(/2\s*\/\s*2/);
    expect(acMetricValue("Meta-reviews")).toHaveTextContent(/0\s*\/\s*2/);
  });

  it("uses icon status markers for boolean table values", () => {
    render(createElement(ACDashboardPanel, { areaChairs: areaChairsFixture, papers: papersFixture }));

    const table = screen.getByRole("table");

    expect(screen.getByLabelText(`${areaChairsFixture.length} area chairs`)).toHaveTextContent(
      String(areaChairsFixture.length)
    );
    expect(acMetricValue("Missing meta-reviews")).toHaveTextContent(/^1(?!\d)/);
    expect(acMetricValue("AC checklists")).toHaveTextContent(/1\s*\/\s*2/);
    expect(acMetricValue("Meta-reviews")).toHaveTextContent(/1\s*\/\s*2/);
    expect(within(table).getAllByRole("img")).toHaveLength(4);
    expect(within(table).getByRole("img", { name: "All papers ready: Yes" })).toBeInTheDocument();
    expect(within(table).getByRole("img", { name: "All papers ready: No" })).toBeInTheDocument();
    expect(within(table).getByRole("img", { name: "All meta-reviews ready: Yes" })).toBeInTheDocument();
    expect(within(table).getByRole("img", { name: "All meta-reviews ready: No" })).toBeInTheDocument();
    expect(within(table).queryByText("Yes")).not.toBeInTheDocument();
    expect(within(table).queryByText("No")).not.toBeInTheDocument();
  });

  it("copies all meta-reviewer emails in mail-client friendly format", async () => {
    render(createElement(ACDashboardPanel, { areaChairs: areaChairsFixture, papers: papersFixture }));
    const user = userEvent.setup();
    mockClipboard();

    const copyAllButton = screen.getByRole("button", { name: /copy emails for all 2 meta-reviewers/i });
    expect(screen.getByLabelText("AC dashboard summary")).not.toContainElement(copyAllButton);
    await user.click(copyAllButton);

    expect(writeTextMock).toHaveBeenCalledWith(
      "Ready Chair <ready@example.com>; Pending Chair <pending@example.com>"
    );
    expect(copyAllButton).toHaveTextContent("Copied 2 emails");
  });

  it("switches only the successful copy button's icon and resets after the latest copy", async () => {
    vi.useFakeTimers();
    try {
      render(<ACDashboardPanel areaChairs={areaChairsFixture} papers={papersFixture} />);
      fireEvent.click(screen.getByText("~Area_ChairPending"));
      const all = screen.getByRole("button", { name: /copy emails for all/i });
      const single = screen.getByRole("button", { name: /copy email for pending chair/i });
      const icon = (button: HTMLElement) => button.querySelector("svg path")?.getAttribute("d");
      const copyIcon = icon(all);
      expect(copyIcon).toBeTruthy();
      expect(icon(single)).toBe(copyIcon);

      let finishCopy!: () => void;
      writeTextMock.mockReturnValueOnce(new Promise<void>((resolve) => { finishCopy = resolve; }));
      fireEvent.click(all);
      expect(icon(all)).toBe(copyIcon);
      await act(async () => finishCopy());
      const successIcon = icon(all);
      expect(successIcon).toBeTruthy();
      expect(successIcon).not.toBe(copyIcon);
      expect(icon(single)).toBe(copyIcon);

      await act(async () => { fireEvent.click(single); });
      expect(icon(all)).toBe(copyIcon);
      expect(icon(single)).toBe(successIcon);
      act(() => { vi.advanceTimersByTime(2000); });
      await act(async () => { fireEvent.click(single); });
      act(() => { vi.advanceTimersByTime(2200); });
      expect(icon(single)).toBe(successIcon);
      act(() => { vi.advanceTimersByTime(2000); });
      expect(icon(single)).toBe(copyIcon);
      expect(single).toHaveTextContent("Copy email");
    } finally {
      vi.useRealTimers();
    }
  });

  it("sorts review count pairs by completed reviews before expected reviews", async () => {
    const sortableAreaChairs: AreaChairRecord[] = [
      {
        ...areaChairsFixture[0],
        areaChair: "~Sort_ThreeOfFour",
        totalCompletedReviews: 3,
        totalExpectedReviews: 4
      },
      {
        ...areaChairsFixture[0],
        areaChair: "~Sort_TwoOfFive",
        totalCompletedReviews: 2,
        totalExpectedReviews: 5
      },
      {
        ...areaChairsFixture[0],
        areaChair: "~Sort_TwoOfThree",
        totalCompletedReviews: 2,
        totalExpectedReviews: 3
      }
    ];
    render(createElement(ACDashboardPanel, { areaChairs: sortableAreaChairs, papers: [] }));
    const user = userEvent.setup();

    const areaChairOrder = () => screen.getAllByText(/^~Sort_/).map((node) => node.textContent);

    await user.click(screen.getByRole("button", { name: "Reviews" }));

    expect(screen.getByRole("columnheader", { name: /^Reviews$/i })).toHaveAttribute("aria-sort", "descending");
    expect(areaChairOrder()).toEqual(["~Sort_ThreeOfFour", "~Sort_TwoOfFive", "~Sort_TwoOfThree"]);

    await user.click(screen.getByRole("button", { name: "Reviews" }));

    expect(screen.getByRole("columnheader", { name: /^Reviews$/i })).toHaveAttribute("aria-sort", "ascending");
    expect(areaChairOrder()).toEqual(["~Sort_TwoOfThree", "~Sort_TwoOfFive", "~Sort_ThreeOfFour"]);
  });

  it("keeps full assigned paper titles available on hover, including the paper number fallback", async () => {
    const title = "Learning from Long Documents ".repeat(6).trim();
    const papers = [
      { ...papersFixture[1], paperTitle: title },
      { ...papersFixture[2], paperTitle: " " }
    ];
    render(<ACDashboardPanel areaChairs={areaChairsFixture} papers={papers} />);
    const user = userEvent.setup();
    await user.click(screen.getByText("~Area_ChairPending"));

    expect(screen.getByRole("cell", { name: title })).toHaveAttribute("title", title);
    expect(screen.getByRole("cell", { name: "Paper 202" })).toHaveAttribute("title", "Paper 202");
  });

  it("reveals assigned papers and their stats when clicking a table row", async () => {
    render(createElement(ACDashboardPanel, { areaChairs: areaChairsFixture, papers: papersFixture }));
    const user = userEvent.setup();
    mockClipboard();

    expect(screen.queryByText("A Paper Missing Reviews")).not.toBeInTheDocument();

    await user.click(screen.getByText("~Area_ChairPending"));

    expect(await screen.findByText("A Paper Missing Reviews")).toBeInTheDocument();
    expect(screen.getByText("A Ready Paper Awaiting Meta-review")).toBeInTheDocument();
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Meta-review: No" })).toBeInTheDocument();
    expect(screen.queryByText("Pending")).not.toBeInTheDocument();
    expect(screen.getByText("3.5")).toBeInTheDocument();
    const copyEmailButton = screen.getByRole("button", {
      name: "Copy email for Pending Chair <pending@example.com>"
    });
    await user.click(copyEmailButton);
    expect(writeTextMock).toHaveBeenLastCalledWith("Pending Chair <pending@example.com>");
    expect(copyEmailButton).toHaveTextContent("Copied! Pending Chair <pending@example.com>");
    expect(screen.queryByText("A Fully Reviewed Paper")).not.toBeInTheDocument();
  });
});
