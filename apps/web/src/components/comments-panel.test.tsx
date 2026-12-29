import { createElement } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ReactMarkdown from "react-markdown";

import { CommentsPanel } from "@/components/comments-panel";
import type { CommentGroup, PaperRecord } from "@/lib/types";

vi.mock("react-markdown", { spy: true });

const commentsFixture: CommentGroup[] = [
  {
    paperNumber: 42,
    paperId: "paper42",
    paperTitle: "A Careful Study of Reviewer Discussion Dynamics",
    forumUrl: "https://openreview.net/forum?id=paper42",
    items: [
      {
        noteId: "comment1",
        paperNumber: 42,
        paperId: "paper42",
        type: "Official Comment",
        role: "Reviewer",
        date: "2026-05-01",
        content: "Please clarify the evaluation setup.",
        link: "https://openreview.net/forum?id=paper42&noteId=comment1",
        children: [
          {
            noteId: "comment2",
            paperNumber: 42,
            paperId: "paper42",
            type: "Author Response",
            role: "Author",
            date: "2026-05-02",
            content: "We added the missing baseline detail.",
            link: "https://openreview.net/forum?id=paper42&noteId=comment2",
            children: []
          }
        ]
      }
    ]
  },
  {
    paperNumber: 88,
    paperId: "paper88",
    paperTitle: "Improving Meta-review Readiness Signals",
    forumUrl: "https://openreview.net/forum?id=paper88",
    items: [
      {
        noteId: "comment3",
        paperNumber: 88,
        paperId: "paper88",
        type: "Confidential Comment",
        role: "Area Chair",
        date: "2026-05-03",
        content: "Needs SAC attention.",
        link: "https://openreview.net/forum?id=paper88&noteId=comment3",
        children: []
      }
    ]
  }
];

const papersFixture: PaperRecord[] = [
  {
    paperNumber: 42,
    paperId: "paper42",
    paperTitle: "A Careful Study of Reviewer Discussion Dynamics",
    paperType: "Long",
    areaChair: "~Area_Chair1",
    completedReviews: 3,
    expectedReviews: 3,
    readyForRebuttal: true,
    authorResponseReady: true,
    acChecklistReady: true,
    resubmission: false,
    preprint: false,
    hasConfidential: false,
    issueReport: false,
    reviewerConfidence: { average: 3.5, values: [3.5, 3.5, 3.5] },
    soundnessScore: { average: 3.2, values: [3, 3.5, 3] },
    excitementScore: { average: 3, values: [3, 3, 3] },
    overallAssessment: { average: 3, values: [3.5, 2.5, 3] },
    metaReviewScore: null,
    metaReviewText: "",
    responseToMetaReview: "",
    forumUrl: "https://openreview.net/forum?id=paper42"
  }
];

function commentMetric(label: string) {
  const summary = screen.getByLabelText("Comments summary");
  const card = within(summary).getByText(label).closest<HTMLElement>(".paper-metric")!;
  return within(card).getByRole("definition");
}

describe("CommentsPanel", () => {
  it("uses an explicit API comment total for the title pill", () => {
    render(createElement(CommentsPanel, { comments: commentsFixture, totalComments: 19 }));

    expect(screen.getByLabelText("19 comments")).toHaveTextContent("19");
    expect(screen.queryByLabelText("3 comments")).not.toBeInTheDocument();
    expect(commentMetric("Papers with posts")).toHaveTextContent(/^2$/);
  });

  it("renders an empty state when there are no comments", () => {
    render(createElement(CommentsPanel, { comments: [] }));
    expect(screen.getByLabelText("0 comments")).toHaveTextContent("0");
    expect(within(screen.getByLabelText("Type")).getByRole("option", { name: "All types (0)" })).toBeInTheDocument();
    expect(screen.getByText(/no comments need attention/i)).toBeInTheDocument();
  });

  it("shows exact post counts beside every comment type filter", () => {
    render(createElement(CommentsPanel, { comments: commentsFixture }));

    const typeFilter = screen.getByLabelText("Type");
    expect(within(typeFilter).getByRole("option", { name: "All types (3)" })).toHaveValue("all");
    expect(within(typeFilter).getByRole("option", { name: "Author Response (1)" })).toHaveValue("Author Response");
    expect(within(typeFilter).getByRole("option", { name: "Confidential Comment (1)" })).toHaveValue("Confidential Comment");
    expect(within(typeFilter).getByRole("option", { name: "Official Comment (1)" })).toHaveValue("Official Comment");
  });

  it("counts nested posts and keeps the venue summary when filtering by type", async () => {
    const user = userEvent.setup();
    const comments = structuredClone(commentsFixture);
    const root = comments[0].items[0];
    root.type = "Review Issue";
    root.children[0].type = "Author-Editor Confidential";
    root.children.push({ ...root.children[0], noteId: "pc", type: "Program Chairs" });
    const papers = [42, 88, 107].map((paperNumber) => ({
      ...papersFixture[0],
      paperNumber,
      paperId: `paper${paperNumber}`
    }));
    render(<CommentsPanel comments={comments} papers={papers} />);

    expect(commentMetric("Papers with posts")).toHaveTextContent(/^2\s*\/\s*3$/);
    expect(commentMetric("Review issues")).toHaveTextContent(/^1\s*\/\s*4$/);
    expect(commentMetric("Confidential")).toHaveTextContent(/^2\s*\/\s*4$/);
    expect(commentMetric("Program chairs")).toHaveTextContent(/^1\s*\/\s*4$/);

    await user.selectOptions(screen.getByLabelText("Type"), "Confidential Comment");
    expect(screen.queryByRole("button", { name: /paper 42/i })).not.toBeInTheDocument();
    expect(commentMetric("Papers with posts")).toHaveTextContent(/^2\s*\/\s*3$/);
    expect(commentMetric("Confidential")).toHaveTextContent(/^2\s*\/\s*4$/);
    expect(commentMetric("Program chairs")).toHaveTextContent(/^1\s*\/\s*4$/);
  });

  it("collapses paper comment groups by default and shows post counts", async () => {
    render(createElement(CommentsPanel, { comments: commentsFixture }));
    const user = userEvent.setup();

    expect(screen.getByLabelText("3 comments")).toHaveTextContent("3");
    expect(
      screen.getByRole("button", { name: /paper 42 a careful study of reviewer discussion dynamics 2 posts/i })
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Official Comment: 1")).toBeInTheDocument();
    expect(screen.getByText("Author Response: 1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /paper 88 improving meta-review readiness signals 1 post/i })
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Confidential Comment: 1")).toBeInTheDocument();
    expect(screen.getAllByLabelText("Comment type breakdown")[0].parentElement).toHaveClass(
      "paper-thread-eyebrow"
    );
    expect(screen.queryByText("paper42")).not.toBeInTheDocument();
    expect(screen.queryByText("Please clarify the evaluation setup.")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /paper 42 a careful study of reviewer discussion dynamics 2 posts/i })
    );

    expect(
      screen.getByRole("button", { name: /paper 42 a careful study of reviewer discussion dynamics 2 posts/i })
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Please clarify the evaluation setup.")).toBeInTheDocument();
    expect(screen.getByText("We added the missing baseline detail.")).toBeInTheDocument();
    expect(screen.getByText("Open forum")).toBeInTheDocument();
    const [comment] = commentsFixture[0].items;
    const links = screen.getAllByRole("link", { name: "View on OpenReview" });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([comment.link, comment.children[0].link]);
    expect(links[0].closest(".thread-meta")).toHaveTextContent(comment.date);
    expect(links[1].closest(".thread-meta")).toHaveTextContent(comment.children[0].date);
    expect(screen.queryByText("View on OpenReview")).not.toBeInTheDocument();
    expect(screen.queryByText("Needs SAC attention.")).not.toBeInTheDocument();
  });

  it("opens the paper forum from the expanded header without toggling the thread", async () => {
    render(<CommentsPanel comments={commentsFixture} />);
    const user = userEvent.setup();
    const toggle = screen.getByRole("button", { name: /paper 42/i });
    expect(screen.queryByRole("link", { name: "Open forum" })).not.toBeInTheDocument();

    await user.click(toggle);
    const forum = screen.getByRole("link", { name: "Open forum" });
    expect(toggle.closest(".paper-thread-header")).toContainElement(forum);
    expect(toggle).not.toContainElement(forum);
    expect(forum).toHaveAttribute("href", commentsFixture[0].forumUrl);
    expect(forum).toHaveAttribute("target", "_blank");
    expect(forum).toHaveAttribute("rel", "noreferrer");
    await user.tab();
    expect(forum).toHaveFocus();
    await user.click(forum);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await user.click(toggle);
    expect(forum).not.toBeInTheDocument();
  });

  it("shows overall score context beside the paper number when paper data is available", () => {
    render(createElement(CommentsPanel, { comments: commentsFixture, papers: papersFixture }));

    expect(screen.getByText("Paper 42")).toBeInTheDocument();
    expect(screen.getByText("Overall 3.0 (3.5 / 2.5 / 3.0)")).toBeInTheDocument();
  });

  it("shows Program Chair comments as a filterable type", async () => {
    const user = userEvent.setup();
    render(
      createElement(CommentsPanel, {
        comments: [
          {
            paperNumber: 10145,
            paperId: "paper10145",
            paperTitle: "GPTZero Result Scope",
            forumUrl: "https://openreview.net/forum?id=paper10145",
            items: [
              {
                noteId: "pc-comment",
                paperNumber: 10145,
                paperId: "paper10145",
                type: "Program Chairs",
                role: "Program Chair",
                date: "2026-07-04",
                content: "GPTZero result requires SAC attention.",
                link: "https://openreview.net/forum?id=paper10145&noteId=pc-comment",
                children: []
              }
            ]
          }
        ]
      })
    );

    expect(screen.getByText("Program Chairs: 1")).toBeInTheDocument();
    expect(
      within(screen.getByLabelText("Type")).getByRole("option", { name: "Program Chairs (1)" })
    ).toHaveValue("Program Chairs");
    await user.selectOptions(screen.getByLabelText("Type"), "Program Chairs");
    await user.click(screen.getByRole("button", { name: /paper 10145 gptzero result scope 1 post/i }));

    expect(screen.getByText("GPTZero result requires SAC attention.")).toBeInTheDocument();
  });

  it("only parses changed Markdown when an expanded thread refreshes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<CommentsPanel comments={commentsFixture} />);
    await user.click(screen.getByRole("button", { name: /paper 42/i }));
    expect(screen.getByText("We added the missing baseline detail.")).toBeVisible();
    vi.mocked(ReactMarkdown).mockClear();

    const updated = structuredClone(commentsFixture);
    updated[0].items[0].children[0].content = "~~Old baseline~~ replaced.";
    rerender(<CommentsPanel comments={updated} />);

    expect(screen.getByText("Old baseline").tagName).toBe("DEL");
    expect(screen.getByText("Please clarify the evaluation setup.")).toBeVisible();
    expect(ReactMarkdown).toHaveBeenCalledTimes(1);
  });

  it("does not load images embedded in OpenReview-authored Markdown", async () => {
    const user = userEvent.setup();
    const comments = structuredClone(commentsFixture);
    comments[0].items[0].content = "Text before ![tracking](http://127.0.0.1:9000/pixel) text after";
    render(createElement(CommentsPanel, { comments }));

    await user.click(
      screen.getByRole("button", { name: /paper 42 a careful study of reviewer discussion dynamics 2 posts/i })
    );

    expect(screen.getByText(/text before/i)).toBeInTheDocument();
    expect(document.querySelector("img")).not.toBeInTheDocument();
  });

  it("resets a type filter that is unavailable after the data changes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(createElement(CommentsPanel, { comments: commentsFixture }));
    await user.selectOptions(screen.getByLabelText("Type"), "Confidential Comment");

    rerender(createElement(CommentsPanel, { comments: [commentsFixture[0]] }));

    await waitFor(() => expect(screen.getByLabelText("Type")).toHaveValue("all"));
  });
});
