import { createElement, Profiler } from "react";
import { renderToString } from "react-dom/server";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { DashboardShell } from "@/components/dashboard-shell";
import * as progressPanel from "@/components/load-progress-panel";
import * as format from "@/lib/format";
import type { DashboardResponse, VenueOption } from "@/lib/types";
import { LATEST_VERSION_URL, GITHUB_REPOSITORY_URL, LOCAL_APP_VERSION } from "@/lib/version";

function createResponse(data: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => data
  } as Response;
}

function createFetchMock(...responses: Response[]) {
  const pendingResponses = [...responses];

  return vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    if (String(input) === LATEST_VERSION_URL) {
      return createResponse({ version: "2.1.2" });
    }

    const nextResponse = pendingResponses.shift();
    if (!nextResponse) {
      throw new Error(`Unexpected fetch call: ${String(input)}`);
    }

    return nextResponse;
  });
}

function appFetchCalls(fetchMock: ReturnType<typeof createFetchMock>) {
  return fetchMock.mock.calls.filter(([input]) => String(input) !== LATEST_VERSION_URL);
}

function apiRequestPath(input: RequestInfo | URL | string): string {
  const url = String(input);
  try {
    const parsed = new URL(url, window.location.origin);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

const dashboardFixture: DashboardResponse = {
  viewer: { id: "~Test_SAC1", fullname: "Test SAC" },
  venue: {
    venueId: "aclweb.org/ACL/ARR/2026/March",
    stage: "ARR Stage",
    submissionName: "Submission",
    lastSyncedAt: "2026-04-23T12:00:00.000Z"
  },
  summary: {
    totalPapers: 1,
    readyPapers: 1,
    metaReviewsDone: 1,
    commentsCount: 0,
    alertsCount: 1
  },
  papers: [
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
      reviewerConfidence: { average: 4, values: [4, 4, 4] },
      soundnessScore: { average: 3.5, values: [3, 4, 3.5] },
      excitementScore: { average: 3.5, values: [3, 4, 3.5] },
      overallAssessment: { average: 4, values: [4, 4, 4] },
      metaReviewScore: 4,
      metaReviewText: "",
      responseToMetaReview: "",
      forumUrl: "https://openreview.net/forum?id=paper42"
    }
  ],
  areaChairs: [
    {
      areaChair: "~Area_Chair1",
      areaChairName: "Area Chair One",
      areaChairEmail: "chair1@example.com",
      totalCompletedReviews: 3,
      totalExpectedReviews: 3,
      papersReady: 1,
      numPapers: 1,
      allReviewsReady: true,
      metaReviewsDone: 1,
      acChecklistDone: 1,
      allMetaReviewsReady: true
    }
  ],
  withdrawnPapers: [],
  comments: [],
  alerts: [
    {
      paperNumber: 42,
      paperId: "paper42",
      paperTitle: "A Careful Study of Reviewer Discussion Dynamics",
      forumUrl: "https://openreview.net/forum?id=paper42",
      items: [
        {
          noteId: "delay-alert",
          paperNumber: 42,
          paperId: "paper42",
          type: "Delay Notification",
          role: "Reviewer",
          signerLabel: "Reviewer REii",
          date: "2026-07-03",
          content: "**Notification:** I need four more days.",
          link: "https://openreview.net/forum?id=paper42&noteId=delay-alert",
          children: []
        }
      ]
    }
  ],
  analytics: {
    overallAssessmentHistogram: [],
    metaReviewDistribution: [],
    pairedScatter: []
  }
};

const commitmentDashboardFixture = {
  ...dashboardFixture,
  venue: {
    venueId: "aclweb.org/ACL/2026/Conference",
    stage: "Commitment Stage",
    submissionName: "Commitment",
    lastSyncedAt: "2026-04-23T12:00:00.000Z"
  },
  papers: dashboardFixture.papers.map((paper) => ({
    ...paper,
    recommendationPosted: true,
    recommendation: "Possible Findings",
    recommendationConfidence: 3,
    presentationForm: "Poster"
  })),
  paperAccessIssues: [
    {
      paperNumber: 2922,
      reason: "unavailable_linked_forum",
      commitmentUrl: "https://openreview.net/forum?id=commitment-2922",
      forumUrl: "https://openreview.net/forum?id=linked-paper-2922"
    }
  ],
  areaChairs: []
} satisfies DashboardResponse;

const march: VenueOption = {
  venueId: dashboardFixture.venue.venueId,
  name: "ARR 2026 March",
  role: "SAC",
  stage: "ARR Stage"
};
const acl: VenueOption = {
  venueId: commitmentDashboardFixture.venue.venueId,
  name: "ACL 2026",
  role: "AC",
  stage: "Commitment Stage"
};
const historyKey = `arr-sac-dashboard.recent-venues:${dashboardFixture.viewer.id}`;

function discovery(venues = [march], viewer = dashboardFixture.viewer) {
  return createResponse({ viewer, venues });
}

function restoreViewer() {
  window.sessionStorage.setItem("arr-sac-dashboard.viewer", JSON.stringify(dashboardFixture.viewer));
}

async function openAccountMenu(user: ReturnType<typeof userEvent.setup>) {
  const trigger = await screen.findByRole("button", { name: dashboardFixture.viewer.fullname });
  if (trigger.getAttribute("aria-expanded") !== "true") {
    await user.click(trigger);
  }
  return screen.getByRole("dialog", { name: /account and venue settings/i });
}

async function openManualVenue(user: ReturnType<typeof userEvent.setup>) {
  if (!screen.queryByRole("combobox", { name: "Venue ID" })) {
    await user.click(await screen.findByRole("button", { name: /enter venue id manually/i }));
  }
  return screen.getByRole<HTMLInputElement>("combobox", { name: "Venue ID" });
}

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/openreview email/i), "demo@example.com");
  await user.type(screen.getByLabelText(/password/i), "secret");
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("DashboardShell", () => {
  it("does not render the inline login before client session restoration", () => {
    const markup = renderToString(createElement(DashboardShell));

    expect(markup).not.toContain("login-panel");
    expect(markup).not.toContain("Sign in");
  });

  it.each([
    ["a missing fullname", { id: "~Malformed_Viewer1" }],
    ["a non-string id", { id: 42, fullname: "Malformed Viewer" }],
    ["an empty id", { id: "", fullname: "Malformed Viewer" }],
    ["a null viewer", null]
  ])("discards restored viewer data with %s", async (_description, malformedViewer) => {
    window.sessionStorage.setItem(
      "arr-sac-dashboard.viewer",
      JSON.stringify(malformedViewer)
    );
    vi.stubGlobal("fetch", createFetchMock());

    render(createElement(DashboardShell));

    expect(await screen.findByRole("region", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Malformed Viewer" })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.viewer")).toBeNull();
  });

  it("discards an empty restored viewer value", async () => {
    window.sessionStorage.setItem("arr-sac-dashboard.viewer", "");
    vi.stubGlobal("fetch", createFetchMock());

    render(createElement(DashboardShell));

    expect(await screen.findByRole("region", { name: "Sign in" })).toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.viewer")).toBeNull();
  });

  it("groups venues by stage, pins the last venue within its stage and loads only the selection", async () => {
    const may = { ...march, name: "ARR 2026 May", venueId: "aclweb.org/ACL/ARR/2026/May" };
    window.localStorage.setItem(historyKey, JSON.stringify([march.venueId]));
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery([acl, may, march]),
      createResponse(dashboardFixture),
      createResponse(commitmentDashboardFixture)
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const user = userEvent.setup();

    expect(screen.queryByLabelText("Venue ID")).not.toBeInTheDocument();
    expect(screen.queryByText(march.name)).not.toBeInTheDocument();
    await signIn(user);

    const picker = await screen.findByRole("region", { name: "Choose a venue" });
    const arrPanel = await within(picker).findByRole("region", { name: march.stage });
    const commitmentPanel = within(picker).getByRole("region", { name: acl.stage });
    const choices = within(arrPanel).getAllByRole("button");
    expect(choices).toHaveLength(2);
    expect(choices[0]).toHaveTextContent(march.name);
    expect(choices[0]).toHaveTextContent("Last used");
    expect(choices[0]).toHaveAccessibleDescription(march.stage);
    expect(choices[0]).toHaveTextContent(march.role);
    expect(choices[1]).toHaveTextContent(may.name);
    const conference = within(commitmentPanel).getByRole("button");
    expect(conference).toHaveTextContent(acl.name);
    expect(conference).toHaveAccessibleDescription(acl.stage);
    expect(conference).toHaveTextContent(acl.role);
    expect(within(picker).queryByLabelText("Venue ID")).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Papers" })).not.toBeInTheDocument();
    const sessionCalls = appFetchCalls(fetchMock);
    expect(sessionCalls.map(([input]) => apiRequestPath(input))).toEqual([
      "/api/session/login",
      "/api/session/venues"
    ]);
    expect(JSON.parse(String(sessionCalls[0][1]?.body))).toEqual({
      username: "demo@example.com",
      password: "secret"
    });
    expect(sessionCalls[1][1]?.credentials).toBe("include");
    expect(sessionCalls[1][1]?.method ?? "GET").toBe("GET");

    await user.click(choices[0]);
    expect(await screen.findByRole("tab", { name: "Alerts" })).toBeVisible();
    const menu = await openAccountMenu(user);
    const current = within(menu).getByRole("button", { name: /ARR 2026 March/i });
    expect(current).toBeDisabled();
    expect(current).toHaveAttribute("aria-current", "true");
    await user.click(within(menu).getByRole("button", { name: /ACL 2026/i }));
    expect(await screen.findByRole("tab", { name: "Recommendation" })).toBeVisible();
    expect(screen.queryByRole("tab", { name: "Alerts" })).not.toBeInTheDocument();
    expect(within(screen.getByText(acl.stage)).getByText(acl.name)).toHaveAttribute("title", acl.venueId);

    const calls = appFetchCalls(fetchMock).slice(2).map(([input]) => new URL(String(input), window.location.origin));
    expect(calls.map((url) => url.pathname)).toEqual(["/api/dashboard", "/api/dashboard"]);
    expect(calls.map((url) => url.searchParams.get("venueId"))).toEqual([march.venueId, acl.venueId]);
    expect(calls.map((url) => url.searchParams.get("refresh"))).toEqual(["0", "0"]);
    expect(JSON.parse(window.localStorage.getItem(historyKey) ?? "[]")).toEqual([acl.venueId, march.venueId]);
  });

  it("keeps manual entry after both venue groups and preserves the draft when collapsed", async () => {
    restoreViewer();
    vi.stubGlobal("fetch", createFetchMock(discovery([march, acl])));
    const user = userEvent.setup();
    render(<DashboardShell />);

    const toggle = await screen.findByRole("button", { name: "Enter venue ID manually" });
    for (const venue of [march, acl]) {
      expect(screen.getByRole("region", { name: venue.stage })).toAppearBefore(toggle);
    }
    await user.click(toggle);
    const input = screen.getByRole("combobox", { name: "Venue ID" });
    expect(input).toHaveFocus();
    await user.type(input, "EMNLP/2026");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toBeInTheDocument();
    await user.click(toggle);
    expect(screen.getByRole("combobox", { name: "Venue ID" })).toHaveValue("EMNLP/2026");
  });

  it("shows only the matching stage when all venues are conferences", async () => {
    const emnlp = { ...acl, name: "EMNLP 2026", venueId: "EMNLP/2026/Conference" };
    restoreViewer();
    window.localStorage.setItem(historyKey, JSON.stringify([acl.venueId]));
    vi.stubGlobal("fetch", createFetchMock(discovery([emnlp, acl])));
    render(<DashboardShell />);

    const panel = await screen.findByRole("region", { name: acl.stage });
    expect(screen.queryByRole("region", { name: march.stage })).not.toBeInTheDocument();
    const choices = within(panel).getAllByRole("button");
    expect(choices[0]).toHaveTextContent(acl.name);
    expect(choices[0]).toHaveTextContent("Last used");
    expect(choices[1]).toHaveTextContent(emnlp.name);
  });

  it.each([
    ["no matching venues", discovery([])],
    ["a discovery failure", createResponse({ detail: "OpenReview unavailable." }, false, 503)]
  ])("permits a manual venue after %s without another sign-in", async (_case, response) => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      response,
      createResponse(dashboardFixture)
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const user = userEvent.setup();
    await signIn(user);

    const input = await openManualVenue(user);
    await user.clear(input);
    await user.type(input, ` ${march.venueId} `);
    expect(appFetchCalls(fetchMock)).toHaveLength(2);
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Load venue" }));
    expect(await screen.findByRole("button", { name: "42" })).toBeVisible();
    expect(within(screen.getByText(march.stage)).getByText(march.venueId)).toBeVisible();
    const urls = appFetchCalls(fetchMock).map(([input]) => new URL(String(input), window.location.origin));
    expect(urls.map((url) => url.pathname)).toEqual(["/api/session/login", "/api/session/venues", "/api/dashboard"]);
    expect(urls[2].searchParams.get("venueId")).toBe(march.venueId);
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBe(march.venueId);
  });

  it("shows the venue lookup indicator until the signed-in user's choices arrive", async () => {
    let finishLookup!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { finishLookup = resolve; });
    const fetchMock = createFetchMock(createResponse(dashboardFixture.viewer));
    vi.stubGlobal("fetch", (input: RequestInfo | URL) =>
      apiRequestPath(input) === "/api/session/venues" ? pending : fetchMock(input)
    );
    render(<DashboardShell />);
    await signIn(userEvent.setup());

    const status = await screen.findByText("Finding your venues…");
    expect(status).toHaveRole("status");
    expect(status.querySelector('[aria-hidden="true"] svg')).toBeInTheDocument();
    expect(screen.queryByText("OpenReview workspace")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Choose a venue" })).not.toBeInTheDocument();
    expect(within(screen.getByRole("main")).queryByRole("button")).not.toBeInTheDocument();

    await act(async () => { finishLookup(discovery([march, acl])); });
    const chooser = screen.getByRole("region", { name: "Choose a venue" });
    expect(within(chooser).getByText("OpenReview workspace")).toBeVisible();
    expect(within(chooser).getByRole("button", { name: /ARR 2026 March/i })).toBeVisible();
    expect(status).not.toBeInTheDocument();
  });

  it("retries venue discovery without signing in twice or guessing a venue", async () => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      createResponse({ detail: "OpenReview unavailable." }, false, 503),
      discovery(),
      createResponse(dashboardFixture)
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const user = userEvent.setup();
    await signIn(user);

    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByRole("tab", { name: "Papers" })).not.toBeInTheDocument();
    await user.click(retry);

    expect(await screen.findByRole("button", { name: "42" })).toBeVisible();
    expect(appFetchCalls(fetchMock).map(([input]) => new URL(String(input), window.location.origin).pathname))
      .toEqual(["/api/session/login", "/api/session/venues", "/api/session/venues", "/api/dashboard"]);
  });

  it("clears an expired session during discovery without requesting papers", async () => {
    restoreViewer();
    window.sessionStorage.setItem("arr-sac-dashboard.venue", march.venueId);
    window.sessionStorage.setItem("arr-sac-dashboard.tab", "alerts");
    const fetchMock = createFetchMock(createResponse({}, false, 401));
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);

    expect(await screen.findByRole("region", { name: "Sign in" })).toBeVisible();
    expect(screen.getByText(/session expired/i)).toBeVisible();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.viewer")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBeNull();
    expect(appFetchCalls(fetchMock).map(([input]) => apiRequestPath(input))).toEqual(["/api/session/venues"]);
  });

  it.each(["during", "after"])("does not reopen a venue if discovery completes %s logout", async (timing) => {
    restoreViewer();
    window.sessionStorage.setItem("arr-sac-dashboard.venue", march.venueId);
    window.sessionStorage.setItem("arr-sac-dashboard.tab", "comments");
    let resolveDiscovery!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { resolveDiscovery = resolve; });
    let resolveLogout!: (response: Response) => void;
    const pendingLogout = new Promise<Response>((resolve) => { resolveLogout = resolve; });
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === LATEST_VERSION_URL) return createResponse({ version: LOCAL_APP_VERSION });
      if (apiRequestPath(input) === "/api/session/venues") return pending;
      if (apiRequestPath(input) === "/api/session/logout") return pendingLogout;
      throw new Error(`Unexpected request: ${input}`);
    });
    const logoutCalls = () => fetchMock.mock.calls.filter(([input]) => apiRequestPath(input) === "/api/session/logout");
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const user = userEvent.setup();
    const restoring = await screen.findByText("Restoring your workspace…");
    expect(restoring).toBeVisible();
    expect(screen.getByRole("status")).toBe(restoring);
    expect(restoring.querySelector('[aria-hidden="true"] svg')).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Choose a venue" })).not.toBeInTheDocument();
    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: "Logout" }));
    expect(logoutCalls()).toHaveLength(0);
    expect(restoring).toBeVisible();
    await user.click(screen.getByRole("button", { name: /^confirm logout$/i }));
    expect(logoutCalls()).toHaveLength(1);
    if (timing === "during") {
      await act(async () => { resolveDiscovery(discovery()); });
      expect(screen.queryByRole("tab", { name: "Papers" })).not.toBeInTheDocument();
    }
    await act(async () => { resolveLogout(createResponse({ status: "ok" })); });
    expect(await screen.findByRole("region", { name: "Sign in" })).toBeVisible();
    expect(screen.queryByText("Restoring your workspace…")).not.toBeInTheDocument();

    if (timing === "after") {
      await act(async () => { resolveDiscovery(discovery()); });
    }
    expect(screen.getByRole("region", { name: "Sign in" })).toBeVisible();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.viewer")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBeNull();
    expect(fetchMock.mock.calls.some(([input]) => apiRequestPath(input).startsWith("/api/dashboard?"))).toBe(false);
  });

  it("accepts a restored viewer with an empty fullname and falls back to its profile id", async () => {
    const viewerWithoutFullname = { id: "~Viewer_Without_Name1", fullname: "" };
    window.sessionStorage.setItem(
      "arr-sac-dashboard.viewer",
      JSON.stringify(viewerWithoutFullname)
    );
    vi.stubGlobal("fetch", createFetchMock(discovery([], viewerWithoutFullname)));

    render(createElement(DashboardShell));

    expect(
      await screen.findByRole("button", { name: viewerWithoutFullname.id })
    ).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Sign in" })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.viewer")).toBe(
      JSON.stringify(viewerWithoutFullname)
    );
  });

  it("revalidates a restored session and automatically loads its only venue", async () => {
    restoreViewer();
    window.sessionStorage.setItem("arr-sac-dashboard.venue", march.venueId);
    const fetchMock = createFetchMock(discovery(), createResponse(dashboardFixture));
    vi.stubGlobal("fetch", fetchMock);

    render(<DashboardShell />);

    expect(await screen.findByText("Paper workspace")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "42" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Choose a venue" })).not.toBeInTheDocument();
    const calls = appFetchCalls(fetchMock);
    expect(calls).toHaveLength(2);
    expect(apiRequestPath(calls[0][0])).toBe("/api/session/venues");
    const dashboardUrl = new URL(String(calls[1][0]), window.location.origin);
    expect(dashboardUrl.pathname).toBe("/api/dashboard");
    expect(dashboardUrl.searchParams.get("venueId")).toBe(march.venueId);
    expect(dashboardUrl.searchParams.get("refresh")).toBe("0");
    expect(dashboardUrl.searchParams.get("loadId")).toBeTruthy();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBe(march.venueId);
  });

  it("loads charts on demand, retries a failed import and reuses only the component across venues", async () => {
    restoreViewer();
    const fetchMock = createFetchMock(
      discovery([march, acl]),
      createResponse(dashboardFixture),
      createResponse(commitmentDashboardFixture)
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    const load = vi.fn(() => { throw new Error("Chart download failed"); });
    const retryId = "00000000-0000-4000-8000-000000000001";
    const retryModule = `/src/components/analytics-panel.tsx?retry=${retryId}`;
    vi.doMock("@/components/analytics-panel", load);
    try {
      render(<DashboardShell />);
      await user.click(await screen.findByRole("button", { name: /ARR 2026 March/i }));
      const tab = await screen.findByRole("tab", { name: "Analytics" });
      expect(load).not.toHaveBeenCalled();
      await user.click(tab);
      expect(await screen.findByRole("alert")).toHaveTextContent("Could not load analytics");

      let finish!: () => void;
      const pending = new Promise<void>((resolve) => { finish = resolve; });
      vi.spyOn(window.crypto, "randomUUID").mockReturnValueOnce(retryId);
      vi.doMock(retryModule, async () => {
        await pending;
        return { default: ({ venueStage }: { venueStage: string }) => <p>{venueStage} charts</p> };
      });
      await user.click(screen.getByRole("button", { name: "Retry" }));
      expect(screen.getByText("Preparing analytics...")).toBeVisible();
      finish();
      expect(await screen.findByText("ARR Stage charts")).toBeVisible();
      expect(load).toHaveBeenCalledTimes(1);
      const menu = await openAccountMenu(user);
      await user.click(within(menu).getByRole("button", { name: /ACL 2026/i }));
      await screen.findByRole("tab", { name: "Recommendation" });
      fireEvent.click(screen.getByRole("tab", { name: "Analytics" }));
      expect(screen.getByText("Commitment Stage charts")).toBeVisible();
      expect(appFetchCalls(fetchMock)).toHaveLength(3);
    } finally {
      vi.doUnmock("@/components/analytics-panel");
      vi.doUnmock(retryModule);
    }
  });

  it("restores the last successful venue and tab on reload, then refreshes in place", async () => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery([march, acl]),
      createResponse(commitmentDashboardFixture),
      discovery([march, acl]),
      createResponse(commitmentDashboardFixture),
      createResponse(commitmentDashboardFixture),
      createResponse(dashboardFixture)
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    const page = render(<DashboardShell />);
    await signIn(user);
    await user.click(await screen.findByRole("button", { name: /ACL 2026/i }));
    await user.click(await screen.findByRole("tab", { name: "Recommendation" }));
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBe("recommendation");
    page.unmount();

    render(<DashboardShell />);
    expect(await screen.findByRole("tab", { name: "Recommendation", selected: true })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Choose a venue" })).not.toBeInTheDocument();
    expect(screen.getByRole("banner")).toHaveTextContent(acl.name);
    const calls = appFetchCalls(fetchMock);
    expect(calls).toHaveLength(5);
    expect(apiRequestPath(calls[3][0])).toBe("/api/session/venues");
    expect(apiRequestPath(calls[4][0])).toContain(`venueId=${encodeURIComponent(acl.venueId)}&refresh=0`);

    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: "Load / Refresh" }));
    expect(apiRequestPath(appFetchCalls(fetchMock)[5][0])).toContain("refresh=1");
    expect(screen.getByRole("tab", { name: "Recommendation", selected: true })).toBeVisible();
    const menu = await openAccountMenu(user);
    await user.click(within(menu).getByRole("button", { name: /ARR 2026 March/i }));
    expect(await screen.findByRole("tab", { name: "Papers", selected: true })).toBeVisible();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBe("papers");
  });

  it.each([
    ["a removed venue with just one other choice", discovery([march])],
    ["a different user with access to the same venue", discovery([acl], { id: "~Other1", fullname: "Other User" })]
  ])("returns to selection instead of restoring for %s", async (_case, response) => {
    restoreViewer();
    window.sessionStorage.setItem("arr-sac-dashboard.venue", acl.venueId);
    window.sessionStorage.setItem("arr-sac-dashboard.tab", "recommendation");
    const fetchMock = createFetchMock(response);
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const picker = await screen.findByRole("region", { name: "Choose a venue" });
    expect(await within(picker).findByRole("button", { name: /2026/ })).toBeVisible();
    expect(appFetchCalls(fetchMock).map(([input]) => apiRequestPath(input))).toEqual(["/api/session/venues"]);
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBeNull();
  });

  it("checks direct assignments again for an unlisted manual venue and clears a rejected restore", async () => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery([]),
      createResponse(commitmentDashboardFixture),
      discovery([march]),
      createResponse(commitmentDashboardFixture),
      discovery([]),
      createResponse({ detail: "Venue access denied." }, false, 400),
      createResponse({ detail: "Still denied." }, false, 400)
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    const page = render(<DashboardShell />);
    await signIn(user);
    await user.type(await openManualVenue(user), acl.venueId);
    await user.click(screen.getByRole("button", { name: "Load venue" }));
    await user.click(await screen.findByRole("tab", { name: "Comments" }));
    page.unmount();

    const restored = render(<DashboardShell />);
    expect(await screen.findByRole("tab", { name: "Comments", selected: true })).toBeVisible();
    expect(apiRequestPath(appFetchCalls(fetchMock)[4][0])).toContain(
      `venueId=${encodeURIComponent(acl.venueId)}&refresh=1`
    );
    restored.unmount();

    render(<DashboardShell />);
    expect(await screen.findByText("Venue access denied.")).toBeVisible();
    expect(screen.getByRole("region", { name: "Choose a venue" })).toBeVisible();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.manual-venue")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBeNull();

    expect(await openManualVenue(user)).toHaveValue(acl.venueId);
    await user.click(screen.getByRole("button", { name: "Load venue" }));
    expect(await screen.findByText("Still denied.")).toBeVisible();
    expect(apiRequestPath(appFetchCalls(fetchMock)[7][0])).toContain(
      `venueId=${encodeURIComponent(acl.venueId)}&refresh=1`
    );
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("keeps a saved workspace through a failed lookup and checks its tab against the loaded stage", async () => {
    restoreViewer();
    window.sessionStorage.setItem("arr-sac-dashboard.venue", march.venueId);
    window.sessionStorage.setItem("arr-sac-dashboard.tab", "recommendation");
    const fetchMock = createFetchMock(
      createResponse({ detail: "Lookup failed." }, false, 502),
      discovery([acl, march]),
      createResponse(dashboardFixture)
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<DashboardShell />);
    expect(await screen.findByText("Lookup failed.")).toBeVisible();
    expect(appFetchCalls(fetchMock)).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("tab", { name: "Papers", selected: true })).toBeVisible();
    expect(screen.getByRole("banner")).toHaveTextContent(march.name);
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBe("papers");
  });

  it.each([429, 503, "offline"] as const)("retries the saved venue and tab on reload after a transient dashboard failure (%s)", async (failure) => {
    restoreViewer();
    window.sessionStorage.setItem("arr-sac-dashboard.venue", acl.venueId);
    window.sessionStorage.setItem("arr-sac-dashboard.tab", "recommendation");
    const manual = failure === 429;
    if (manual) window.sessionStorage.setItem("arr-sac-dashboard.manual-venue", acl.venueId);
    const loads: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      if (String(input) === LATEST_VERSION_URL) return createResponse({ version: LOCAL_APP_VERSION });
      const path = apiRequestPath(input);
      if (path === "/api/session/venues") return discovery(manual ? [march] : [march, acl]);
      if (path.startsWith("/api/dashboard/progress?")) throw new TypeError("Failed to fetch");
      if (path.startsWith("/api/dashboard?")) {
        loads.push(path);
        if (loads.length > 1) return createResponse(commitmentDashboardFixture);
        if (failure === "offline") throw new TypeError("Failed to fetch");
        return createResponse({ detail: "Temporarily unavailable." }, false, failure);
      }
      throw new Error(`Unexpected request: ${input}`);
    });

    const page = render(<DashboardShell />);
    const chooser = await screen.findByRole("region", { name: "Choose a venue" });
    expect(within(chooser).getByRole("alert")).toBeVisible();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBe(acl.venueId);
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBe("recommendation");
    expect(window.sessionStorage.getItem("arr-sac-dashboard.manual-venue")).toBe(manual ? acl.venueId : null);
    expect(loads).toHaveLength(1);
    page.unmount();

    render(<DashboardShell />);
    expect(await screen.findByRole("tab", { name: "Recommendation", selected: true })).toBeVisible();
    expect(loads).toHaveLength(2);
    expect(loads[1]).toContain(`venueId=${encodeURIComponent(acl.venueId)}&refresh=${manual ? 1 : 0}`);
  });

  it("does not auto-open an account's recent venues in a tab without a saved workspace", async () => {
    restoreViewer();
    window.localStorage.setItem(historyKey, JSON.stringify([acl.venueId]));
    const fetchMock = createFetchMock(discovery([acl, march]), createResponse(commitmentDashboardFixture));
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const user = userEvent.setup();

    const picker = await screen.findByRole("region", { name: "Choose a venue" });
    const button = await within(picker).findByRole("button", { name: /ACL 2026/i });
    expect(screen.queryByRole("region", { name: "Sign in" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Papers" })).not.toBeInTheDocument();
    expect(appFetchCalls(fetchMock).map(([input]) => apiRequestPath(input))).toEqual(["/api/session/venues"]);

    await user.click(button);
    expect(await screen.findByRole("tab", { name: "Recommendation" })).toBeVisible();
    expect(appFetchCalls(fetchMock)).toHaveLength(2);
    expect(new URL(String(appFetchCalls(fetchMock)[1][0]), window.location.origin).searchParams.get("venueId"))
      .toBe(acl.venueId);
  });

  it("signs in, discovers a single venue, then opens it automatically", async () => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery(),
      createResponse(dashboardFixture),
      createResponse(dashboardFixture)
    );

    vi.stubGlobal("fetch", fetchMock);

    render(createElement(DashboardShell));

    const user = userEvent.setup();
    expect(screen.getByRole("link", { name: /open ymcui\/arr-sac-tool on github/i })).toHaveAttribute(
      "href",
      GITHUB_REPOSITORY_URL
    );
    expect(screen.getByText(`v${LOCAL_APP_VERSION}`)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Venue ID")).not.toBeInTheDocument();
    expect(screen.queryByText("Commitment Stage")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const loadStatus = screen.getByRole("status");
    expect(loadStatus).toBeEmptyDOMElement();

    await signIn(user);

    const accountTrigger = await screen.findByRole("button", { name: "Test SAC" });
    expect(accountTrigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(accountTrigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Sign in" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: /account and venue settings/i })).not.toBeInTheDocument();

    expect(await screen.findByRole("tab", { name: "Papers" })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "Alerts" })).toBeInTheDocument();
    expect(await screen.findByText("Paper workspace")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();
    expect(accountTrigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByLabelText("Venue ID")).not.toBeInTheDocument();
    const stagePill = screen.getByText("ARR Stage");
    expect(within(stagePill).getByText(march.name)).toHaveAttribute("title", march.venueId);
    expect(screen.queryByText(/^Last sync:/i)).not.toBeInTheDocument();
    expect(screen.queryByText("paper42")).not.toBeInTheDocument();
    expect(screen.queryByText("Load a venue.")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/batch summary/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Loaded 1 papers for this SAC batch.")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBe(loadStatus);
    expect(loadStatus).toHaveTextContent(
      "Venue loading complete. Loaded 1 papers for this SAC batch."
    );

    const calls = appFetchCalls(fetchMock).map(([input]) => new URL(String(input), window.location.origin));
    expect(calls.map((url) => url.pathname)).toEqual(["/api/session/login", "/api/session/venues", "/api/dashboard"]);
    expect(calls[2].searchParams.get("venueId")).toBe(march.venueId);
    expect(calls[2].searchParams.get("refresh")).toBe("0");
    expect(JSON.parse(window.localStorage.getItem(historyKey) ?? "[]")).toEqual([march.venueId]);
    await user.click(accountTrigger);
    expect(accountTrigger).toHaveAttribute("aria-expanded", "true");
    const menu = await screen.findByRole("dialog", { name: /account and venue settings/i });
    expect(within(menu).getByText(/^Last sync:/i)).toHaveTextContent(
      format.formatLastSync(dashboardFixture.venue.lastSyncedAt)
    );
    expect(screen.queryByLabelText("Venue ID")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /enter venue id manually/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /^logout$/i })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /load \/ refresh/i })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: /load \/ refresh/i }));
    await waitFor(() => {
      expect(appFetchCalls(fetchMock)).toHaveLength(4);
    });
    expect(String(appFetchCalls(fetchMock)[3][0])).toContain("refresh=1");
  });

  it("does not announce completion before the loaded workspace commits", async () => {
    restoreViewer();
    window.sessionStorage.setItem("arr-sac-dashboard.venue", dashboardFixture.venue.venueId);
    let currentLoadId: string | null = null;
    let resolveDashboard!: (response: Response) => void;
    const dashboardResponse = new Promise<Response>((resolve) => {
      resolveDashboard = resolve;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
      const url = String(input);
      if (url === LATEST_VERSION_URL) {
        return createResponse({ version: "2.1.2" });
      }
      if (apiRequestPath(url) === "/api/session/venues") {
        return discovery();
      }
      if (apiRequestPath(url).startsWith("/api/dashboard/progress")) {
        return createResponse({
          venueId: dashboardFixture.venue.venueId,
          loadId: currentLoadId,
          phase: "papers",
          message: "Scanning papers...",
          current: 0,
          total: 1,
          done: false,
          error: null
        });
      }
      if (apiRequestPath(url).startsWith("/api/dashboard?")) {
        currentLoadId = new URL(url, "http://localhost").searchParams.get("loadId");
        return dashboardResponse;
      }
      throw new Error(`Unexpected fetch call: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const commits: Array<{ announcement: string; hasWorkspace: boolean }> = [];
    const host = document.createElement("div");
    document.body.appendChild(host);
    const view = render(
      createElement(
        Profiler,
        {
          id: "dashboard-shell",
          onRender: () => {
            commits.push({
              announcement:
                host.querySelector<HTMLElement>('[role="status"]')?.textContent?.trim() ?? "",
              hasWorkspace: host.textContent?.includes("Paper workspace") ?? false
            });
          }
        },
        createElement(DashboardShell)
      ),
      { container: host }
    );

    try {
      expect(
        await screen.findByRole("progressbar", { name: "Venue load progress" })
      ).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Choose a venue" })).not.toBeInTheDocument();
      commits.length = 0;

      await act(async () => {
        resolveDashboard(createResponse(dashboardFixture));
      });
      expect(await screen.findByText("Paper workspace")).toBeInTheDocument();

      expect(
        commits.some(
          ({ announcement, hasWorkspace }) =>
            announcement.includes("Venue loading complete") && !hasWorkspace
        )
      ).toBe(false);
      expect(
        commits.some(
          ({ announcement, hasWorkspace }) =>
            announcement.includes("Venue loading complete") && hasWorkspace
        )
      ).toBe(true);
    } finally {
      view.unmount();
      host.remove();
    }
  });

  it("passes API summary totals through to paper and comment title pills", async () => {
    const summaryTotalsDashboard: DashboardResponse = {
      ...dashboardFixture,
      summary: {
        ...dashboardFixture.summary,
        totalPapers: 17,
        commentsCount: 19
      }
    };
    vi.stubGlobal(
      "fetch",
      createFetchMock(
        createResponse(summaryTotalsDashboard.viewer),
        discovery(),
        createResponse(summaryTotalsDashboard)
      )
    );
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);

    expect(await screen.findByLabelText("17 papers")).toHaveTextContent("17");
    expect(screen.queryByLabelText("1 papers")).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Comments" }));

    expect(screen.getByLabelText("19 comments")).toHaveTextContent("19");
    expect(screen.queryByLabelText("0 comments")).not.toBeInTheDocument();
  });

  it("keeps login, venue discovery, dashboard and logout requests on the page origin", async () => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery(),
      createResponse(dashboardFixture),
      createResponse({ status: "ok" })
    );

    vi.stubGlobal("fetch", fetchMock);

    render(createElement(DashboardShell));

    const user = userEvent.setup();
    await signIn(user);

    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();
    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: "Logout" }));
    await user.click(screen.getByRole("button", { name: "Confirm logout" }));
    expect(await screen.findByRole("region", { name: "Sign in" })).toBeVisible();

    const requests = appFetchCalls(fetchMock);
    expect(requests[0][0]).toBe("/api/session/login");
    expect(requests[1][0]).toBe("/api/session/venues");
    expect(requests[2][0]).toMatch(/^\/api\/dashboard\?/);
    expect(requests[2][0]).toContain("refresh=0");
    expect(requests[3][0]).toBe("/api/session/logout");
    for (const [, init] of requests) {
      expect(init).toMatchObject({
        mode: "same-origin",
        referrerPolicy: "same-origin",
        credentials: "include",
        cache: "no-store"
      });
    }
  });

  it("restores the session independently of the anonymous version check", async () => {
    restoreViewer();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (input === "/api/version/latest") return createResponse({ version: null });
      if (input === "/api/session/venues") return discovery();
      if (String(input).startsWith("/api/dashboard?")) return createResponse(dashboardFixture);
      throw new Error(`Unexpected fetch call: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/version/latest", { cache: "no-store", credentials: "omit" });
    expect(screen.queryByText(/update available/i)).not.toBeInTheDocument();
  });

  it("recovers a refresh when the long dashboard request disconnects after the backend finishes", async () => {
    const refreshedDashboardFixture: DashboardResponse = {
      ...dashboardFixture,
      venue: {
        ...dashboardFixture.venue,
        lastSyncedAt: "2026-04-24T12:00:00.000Z"
      },
      papers: [
        {
          ...dashboardFixture.papers[0],
          paperNumber: 77,
          paperId: "paper77",
          paperTitle: "Recovered Refresh Paper",
          forumUrl: "https://openreview.net/forum?id=paper77"
        }
      ]
    };
    let cachedDashboardCalls = 0;
    let currentRefreshLoadId: string | null = null;
    let recoveryProgressCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === LATEST_VERSION_URL) {
        return createResponse({ version: "2.1.2" });
      }

      if (apiRequestPath(url) === "/api/session/login") {
        return createResponse(dashboardFixture.viewer);
      }
      if (apiRequestPath(url) === "/api/session/venues") {
        return discovery();
      }

      if (apiRequestPath(url).startsWith("/api/dashboard/progress")) {
        recoveryProgressCalls += 1;
        if (recoveryProgressCalls === 1) {
          return createResponse({
            venueId: dashboardFixture.venue.venueId,
            loadId: "previous-load",
            phase: "ready",
            message: "Loaded stale workspace.",
            current: 1,
            total: 1,
            done: true,
            error: null
          });
        }

        return createResponse({
          venueId: dashboardFixture.venue.venueId,
          loadId: currentRefreshLoadId,
          phase: "ready",
          message: "Loaded refreshed workspace.",
          current: 1,
          total: 1,
          done: true,
          error: null
        });
      }

      if (apiRequestPath(url).startsWith("/api/dashboard?") && url.includes("refresh=0")) {
        cachedDashboardCalls += 1;
        return createResponse(cachedDashboardCalls === 1 ? dashboardFixture : refreshedDashboardFixture);
      }

      if (apiRequestPath(url).startsWith("/api/dashboard?") && url.includes("refresh=1")) {
        currentRefreshLoadId = new URL(url, "http://localhost").searchParams.get("loadId");
        throw new TypeError("The string did not match the expected pattern.");
      }

      throw new Error(`Unexpected fetch call: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    render(createElement(DashboardShell));

    const user = userEvent.setup();
    await signIn(user);

    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();

    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: /load \/ refresh/i }));

    expect(await screen.findByRole("button", { name: "77" }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByText("The string did not match the expected pattern.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "42" })).not.toBeInTheDocument();

    const requestUrls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(requestUrls.some((url) => url.includes("refresh=1"))).toBe(true);
    expect(requestUrls.some((url) => apiRequestPath(url).startsWith("/api/dashboard/progress"))).toBe(true);
    expect(recoveryProgressCalls).toBeGreaterThanOrEqual(2);
    expect(
      requestUrls.filter((url) => apiRequestPath(url).startsWith("/api/dashboard?") && url.includes("refresh=0"))
    ).toHaveLength(2);
  });

  it("recovers an initial load when the long dashboard request disconnects after the backend finishes", async () => {
    let currentLoadId: string | null = null;
    let cachedDashboardCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === LATEST_VERSION_URL) {
        return createResponse({ version: "2.1.2" });
      }

      if (apiRequestPath(url) === "/api/session/login") {
        return createResponse(dashboardFixture.viewer);
      }
      if (apiRequestPath(url) === "/api/session/venues") {
        return discovery();
      }

      if (apiRequestPath(url).startsWith("/api/dashboard/progress")) {
        return createResponse({
          venueId: dashboardFixture.venue.venueId,
          loadId: currentLoadId,
          phase: "ready",
          message: "Loaded workspace.",
          current: 1,
          total: 1,
          done: true,
          error: null
        });
      }

      if (apiRequestPath(url).startsWith("/api/dashboard?") && url.includes("refresh=0")) {
        cachedDashboardCalls += 1;
        currentLoadId = new URL(url, "http://localhost").searchParams.get("loadId");
        if (cachedDashboardCalls === 1) {
          throw new TypeError("The string did not match the expected pattern.");
        }
        return createResponse(dashboardFixture);
      }

      throw new Error(`Unexpected fetch call: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    render(createElement(DashboardShell));

    const user = userEvent.setup();
    await signIn(user);

    expect(await screen.findByRole("button", { name: "42" }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByText("The string did not match the expected pattern.")).not.toBeInTheDocument();

    const requestUrls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(requestUrls.some((url) => apiRequestPath(url).startsWith("/api/dashboard/progress"))).toBe(true);
    expect(
      requestUrls.filter((url) => apiRequestPath(url).startsWith("/api/dashboard?") && url.includes("refresh=0"))
    ).toHaveLength(2);
  });

  it("recovers an initial load after a proxy 5xx response with a non-JSON body", async () => {
    let currentLoadId: string | null = null;
    let dashboardCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === LATEST_VERSION_URL) {
        return createResponse({ version: "2.1.2" });
      }
      if (apiRequestPath(url) === "/api/session/login") {
        return createResponse(dashboardFixture.viewer);
      }
      if (apiRequestPath(url) === "/api/session/venues") {
        return discovery();
      }
      if (apiRequestPath(url).startsWith("/api/dashboard/progress")) {
        return createResponse({
          venueId: dashboardFixture.venue.venueId,
          loadId: currentLoadId,
          phase: "ready",
          message: "Loaded workspace.",
          current: 1,
          total: 1,
          done: true,
          error: null
        });
      }
      if (apiRequestPath(url).startsWith("/api/dashboard?")) {
        dashboardCalls += 1;
        currentLoadId = new URL(url, "http://localhost").searchParams.get("loadId");
        return dashboardCalls === 1
          ? createResponse("<html>Bad gateway</html>", false, 502)
          : createResponse(dashboardFixture);
      }
      throw new Error(`Unexpected fetch call: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);

    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();
    expect(dashboardCalls).toBe(2);
  });

  it("reopens login when the progress endpoint reports an expired session", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
        const url = String(input);
        if (url === LATEST_VERSION_URL) {
          return createResponse({ version: "2.1.2" });
        }
        if (apiRequestPath(url) === "/api/session/login") {
          return createResponse(dashboardFixture.viewer);
        }
        if (apiRequestPath(url) === "/api/session/venues") {
          return discovery();
        }
        if (apiRequestPath(url).startsWith("/api/dashboard/progress")) {
          return createResponse({}, false, 401);
        }
        if (apiRequestPath(url).startsWith("/api/dashboard?")) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener(
              "abort",
              () => reject(new DOMException("The operation was aborted.", "AbortError")),
              { once: true }
            );
          });
        }
        throw new Error(`Unexpected fetch call: ${url}`);
      }
    );
    vi.stubGlobal("fetch", fetchMock);
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);

    expect(
      await screen.findByRole("region", { name: "Sign in" }, { timeout: 2500 })
    ).toBeInTheDocument();
    expect(screen.getByText(/your openreview session expired/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^logout$/i })).not.toBeInTheDocument();
  });

  it("updates refresh progress without redrawing unchanged papers or identical progress", async () => {
    const scores = vi.spyOn(format, "formatScore");
    const progress = vi.spyOn(progressPanel, "LoadProgressPanel");
    const fetchMock = createFetchMock(createResponse(dashboardFixture.viewer), discovery(), createResponse(dashboardFixture));
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const user = userEvent.setup();
    await signIn(user);
    await openAccountMenu(user);
    expect(scores).toHaveBeenCalled();
    scores.mockClear();

    let loadId: string | null = null;
    let finish!: (response: Response) => void;
    const refresh = new Promise<Response>((resolve) => { finish = resolve; });
    let current = 1;
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(String(input), window.location.origin);
      if (url.pathname === "/api/dashboard") {
        loadId = url.searchParams.get("loadId");
        return refresh;
      }
      return createResponse({
        venueId: dashboardFixture.venue.venueId, loadId, phase: "papers",
        message: "Scanning papers...", current, total: 3, done: false, error: null
      });
    });

    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole("button", { name: "Load / Refresh" }));
      const poll = () => act(async () => { await vi.advanceTimersByTimeAsync(1000); });
      await poll();
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
      progress.mockClear();
      await poll();
      expect(progress).not.toHaveBeenCalled();
      current = 2;
      await poll();
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "2");
      expect(scores).not.toHaveBeenCalled();

      const paper = { ...dashboardFixture.papers[0], paperNumber: 77 };
      await act(async () => { finish(createResponse({ ...dashboardFixture, papers: [paper] })); });
      expect(screen.getByRole("button", { name: "77" })).toBeVisible();
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores a delayed progress response after the matching dashboard load completes", async () => {
    let currentLoadId: string | null = null;
    let resolveDashboard!: (response: Response) => void;
    let resolveProgress!: (response: Response) => void;
    const dashboardResponse = new Promise<Response>((resolve) => {
      resolveDashboard = resolve;
    });
    const progressResponse = new Promise<Response>((resolve) => {
      resolveProgress = resolve;
    });
    const fetchMock = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
      const url = String(input);
      if (url === LATEST_VERSION_URL) {
        return createResponse({ version: "2.1.2" });
      }
      if (apiRequestPath(url) === "/api/session/login") {
        return createResponse(dashboardFixture.viewer);
      }
      if (apiRequestPath(url) === "/api/session/venues") {
        return discovery();
      }
      if (apiRequestPath(url).startsWith("/api/dashboard/progress")) {
        return progressResponse;
      }
      if (apiRequestPath(url).startsWith("/api/dashboard?")) {
        currentLoadId = new URL(url, "http://localhost").searchParams.get("loadId");
        return dashboardResponse;
      }
      throw new Error(`Unexpected fetch call: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);

    await waitFor(
      () => {
        expect(
          fetchMock.mock.calls.some(([input]) =>
            apiRequestPath(input).startsWith("/api/dashboard/progress")
          )
        ).toBe(true);
      },
      { timeout: 2500 }
    );

    await act(async () => {
      resolveDashboard(createResponse(dashboardFixture));
    });
    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();

    await act(async () => {
      resolveProgress(
        createResponse({
          venueId: dashboardFixture.venue.venueId,
          loadId: currentLoadId,
          phase: "papers",
          message: "Delayed stale progress.",
          current: 0,
          total: 1,
          done: false,
          error: null
        })
      );
    });

    expect(screen.queryByText("Delayed stale progress.")).not.toBeInTheDocument();
  });

  it("bounds login requests and reports a useful timeout", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
          const url = String(input);
          if (url === LATEST_VERSION_URL) {
            return createResponse({ version: "2.1.2" });
          }
          if (apiRequestPath(url) === "/api/session/login") {
            return new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener(
                "abort",
                () => reject(new DOMException("The operation was aborted.", "AbortError")),
                { once: true }
              );
            });
          }
          throw new Error(`Unexpected fetch call: ${url}`);
        }
      );
      vi.stubGlobal("fetch", fetchMock);
      render(createElement(DashboardShell));

      fireEvent.change(screen.getByLabelText(/openreview email/i), {
        target: { value: "demo@example.com" }
      });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "secret" } });
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(195000);
      });

      expect(screen.getByText(/login timed out/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("aborts stalled login response bodies", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn<typeof fetch>(
        async (input) => {
          const url = String(input);
          if (url === LATEST_VERSION_URL) {
            return createResponse({ version: "2.1.2" });
          }
          if (apiRequestPath(url) === "/api/session/login") {
            return new Response(new ReadableStream());
          }
          throw new Error(`Unexpected fetch call: ${url}`);
        }
      );
      vi.stubGlobal("fetch", fetchMock);
      render(createElement(DashboardShell));

      fireEvent.change(screen.getByLabelText(/openreview email/i), {
        target: { value: "demo@example.com" }
      });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "secret" } });
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });

      const loginCall = fetchMock.mock.calls.find(([input]) => apiRequestPath(input) === "/api/session/login");
      const loginSignal = loginCall?.[1]?.signal ?? null;
      expect(loginSignal).not.toBeNull();
      expect(loginSignal?.aborted).toBe(true);
      expect(screen.getByText(/server response did not finish in time/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("bounds stalled progress response bodies and aborts the poll", async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
          const url = String(input);
          if (url === LATEST_VERSION_URL) {
            return createResponse({ version: "2.1.2" });
          }
          if (apiRequestPath(url) === "/api/session/login") {
            return createResponse(dashboardFixture.viewer);
          }
          if (apiRequestPath(url) === "/api/session/venues") {
            return discovery();
          }
          if (apiRequestPath(url).startsWith("/api/dashboard/progress")) {
            return new Promise<Response>((resolve) => {
              window.setTimeout(() => resolve(new Response(new ReadableStream())), 3000);
            });
          }
          if (apiRequestPath(url).startsWith("/api/dashboard?")) {
            return new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener(
                "abort",
                () => reject(new DOMException("The operation was aborted.", "AbortError")),
                { once: true }
              );
            });
          }
          throw new Error(`Unexpected fetch call: ${url}`);
        }
      );
      vi.stubGlobal("fetch", fetchMock);
      render(createElement(DashboardShell));

      fireEvent.change(screen.getByLabelText(/openreview email/i), {
        target: { value: "demo@example.com" }
      });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: "secret" } });
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      const progressRegion = screen.getByRole("region", { name: "Venue loading progress" });
      expect(progressRegion).toHaveTextContent("Venue");
      expect(progressRegion).toHaveTextContent("Working");
      expect(progressRegion).toHaveTextContent("Starting venue load...");
      expect(screen.getByRole("status")).toHaveTextContent("Venue loading phase: Venue.");
      expect(screen.getByRole("progressbar", { name: "Venue load progress" })).not.toHaveAttribute(
        "aria-valuenow"
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
        await vi.advanceTimersByTimeAsync(4000);
      });

      const progressCalls = fetchMock.mock.calls.filter(([input]) =>
        apiRequestPath(input).startsWith("/api/dashboard/progress")
      );
      expect(progressCalls).toHaveLength(1);
      const progressSignal = progressCalls[0][1]?.signal ?? null;
      expect(progressSignal).not.toBeNull();
      expect(progressSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows actionable guidance when a disconnected dashboard load cannot be recovered", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === LATEST_VERSION_URL) {
        return createResponse({ version: "2.1.2" });
      }

      if (apiRequestPath(url) === "/api/session/login") {
        return createResponse(dashboardFixture.viewer);
      }
      if (apiRequestPath(url) === "/api/session/venues") {
        return discovery();
      }

      if (apiRequestPath(url).startsWith("/api/dashboard/progress")) {
        throw new TypeError("The string did not match the expected pattern.");
      }

      if (apiRequestPath(url).startsWith("/api/dashboard?") && url.includes("refresh=0")) {
        throw new TypeError("The string did not match the expected pattern.");
      }

      throw new Error(`Unexpected fetch call: ${url}`);
    });

    vi.stubGlobal("fetch", fetchMock);

    render(createElement(DashboardShell));

    const user = userEvent.setup();
    await signIn(user);

    expect(
      await screen.findByText(/the dashboard connection was interrupted before data could be loaded/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/refresh this page and sign in again if prompted/i)).toBeInTheDocument();
  });

  it("offers recent valid venue IDs as soft dropdown suggestions", async () => {
    restoreViewer();
    window.localStorage.setItem("arr-sac-dashboard.recent-venues:~Other1", JSON.stringify(["Other/2026/Conference"]));
    window.localStorage.setItem("arr-sac-dashboard.recent-venues", JSON.stringify(["Shared/2026/Conference"]));
    window.localStorage.setItem(
      historyKey,
      JSON.stringify(["aclweb.org/ACL/2026/Conference", "aclweb.org/ACL/ARR/2026/March"])
    );
    vi.stubGlobal("fetch", createFetchMock(discovery([])));

    render(createElement(DashboardShell));
    const user = userEvent.setup();

    const input = await openManualVenue(user);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await user.click(input);
    await user.clear(input);

    expect(await screen.findByRole("listbox")).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.getByRole("option", { name: "aclweb.org/ACL/2026/Conference" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "aclweb.org/ACL/ARR/2026/March" })).toBeInTheDocument();
  });

  it("filters recent venues using the current venue draft", async () => {
    restoreViewer();
    window.localStorage.setItem(
      historyKey,
      JSON.stringify(["aclweb.org/ACL/2026/Conference", "aclweb.org/ACL/ARR/2026/March"])
    );
    vi.stubGlobal("fetch", createFetchMock(discovery([])));

    render(createElement(DashboardShell));
    const user = userEvent.setup();
    const input = await openManualVenue(user);

    await user.click(input);
    await user.clear(input);
    await user.type(input, "Conference");
    expect(screen.queryByRole("option", { name: "aclweb.org/ACL/ARR/2026/March" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "aclweb.org/ACL/2026/Conference" }));

    expect(input).toHaveValue("aclweb.org/ACL/2026/Conference");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("selects recent venues from the keyboard without moving focus out of the input", async () => {
    restoreViewer();
    window.localStorage.setItem(
      historyKey,
      JSON.stringify(["aclweb.org/ACL/2026/Conference", "aclweb.org/ACL/ARR/2026/March"])
    );
    vi.stubGlobal("fetch", createFetchMock(discovery([])));

    render(createElement(DashboardShell));
    const user = userEvent.setup();
    const input = await openManualVenue(user);

    await user.click(input);
    await user.clear(input);
    await user.keyboard("{ArrowDown}");

    expect(input).toHaveAttribute("aria-activedescendant", "chooser-recent-venue-ids-option-0");
    expect(input).toHaveFocus();
    expect(
      screen.getAllByRole("option").filter((option) => option.getAttribute("aria-selected") === "true")
    ).toHaveLength(1);

    await user.keyboard("{Enter}");

    expect(input).toHaveValue("aclweb.org/ACL/2026/Conference");
    expect(input).toHaveFocus();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("keeps the current stage while a different venue is only a draft", async () => {
    restoreViewer();
    vi.stubGlobal("fetch", createFetchMock(discovery([acl]), createResponse(commitmentDashboardFixture)));
    render(<DashboardShell />);
    const user = userEvent.setup();
    await screen.findByRole("tab", { name: "Recommendation" });

    await openAccountMenu(user);
    const input = await openManualVenue(user);
    expect(input).toHaveValue(acl.venueId);
    await user.clear(input);
    await user.type(input, march.venueId);

    expect(screen.getByRole("banner")).toHaveTextContent("Commitment Stage");
    expect(screen.queryByText("ARR Stage")).not.toBeInTheDocument();
  });

  it("keeps loaded data while a venue draft remains unapplied", async () => {
    vi.stubGlobal(
      "fetch",
      createFetchMock(createResponse(dashboardFixture.viewer), discovery(), createResponse(dashboardFixture))
    );
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);
    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();

    await openAccountMenu(user);
    const input = await openManualVenue(user);
    await user.type(input, "-different");

    expect(screen.getByRole("button", { name: "42" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Papers" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Venue ID")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Test SAC" })).toHaveFocus();

    await openAccountMenu(user);
    const reopenedInput = await openManualVenue(user);
    expect(reopenedInput).toHaveValue("aclweb.org/ACL/ARR/2026/March-different");
  });

  it("hides the previous venue after a different venue load is submitted", async () => {
    vi.stubGlobal(
      "fetch",
      createFetchMock(
        createResponse(dashboardFixture.viewer),
        discovery(),
        createResponse(dashboardFixture),
        createResponse({ detail: "Unknown venue." }, false, 404)
      )
    );
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);
    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();

    await openAccountMenu(user);
    const input = await openManualVenue(user);
    await user.clear(input);
    await user.type(input, acl.venueId);
    await user.click(screen.getByRole("button", { name: "Load venue" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "42" })).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("tab", { name: "Papers" })).not.toBeInTheDocument();
    const chooser = await screen.findByRole("region", { name: "Choose a venue" });
    expect(within(chooser).getByRole("alert")).toHaveTextContent("Unknown venue.");
    expect(screen.getAllByText("Unknown venue.")).toHaveLength(1);
    expect(await openManualVenue(user)).toHaveValue(acl.venueId);
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBe(march.venueId);
    expect(JSON.parse(window.localStorage.getItem(historyKey) ?? "[]")).toEqual([march.venueId]);
  });

  it("surfaces an OpenReview rate limit immediately without starting recovery polling", async () => {
    const rateLimitMessage =
      "OpenReview rate limit reached. Try Load / Refresh again after 2026-08-04 08:13:48 UTC.";
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery([acl]),
      createResponse({ detail: rateLimitMessage }, false, 429)
    );
    vi.stubGlobal("fetch", fetchMock);
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);

    expect(await screen.findAllByText(rateLimitMessage)).not.toHaveLength(0);
    const requestPaths = appFetchCalls(fetchMock).map(([input]) => apiRequestPath(input));
    expect(requestPaths.filter((path) => path.startsWith("/api/dashboard?"))).toHaveLength(1);
    expect(requestPaths.some((path) => path.startsWith("/api/dashboard/progress"))).toBe(false);
  });

  it("restores the selected venue context when retrying a retained dashboard after a failed switch", async () => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery(),
      createResponse(dashboardFixture),
      createResponse({ detail: "Unknown venue." }, false, 404),
      createResponse({ detail: "Refresh failed." }, false, 404)
    );
    vi.stubGlobal("fetch", fetchMock);
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);
    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();

    await openAccountMenu(user);
    const differentVenueInput = await openManualVenue(user);
    await user.clear(differentVenueInput);
    await user.type(differentVenueInput, acl.venueId);
    await user.click(screen.getByRole("button", { name: "Load venue" }));

    expect(await screen.findAllByText("Unknown venue.")).not.toHaveLength(0);
    expect(screen.queryByRole("button", { name: "42" })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBe(march.venueId);

    const picker = screen.getByRole("region", { name: "Choose a venue" });
    await user.click(within(picker).getByRole("button", { name: /ARR 2026 March/i }));

    expect(await screen.findAllByText("Refresh failed.")).not.toHaveLength(0);
    expect(screen.getByText("ARR Stage")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "42" })).toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBe(
      dashboardFixture.venue.venueId
    );
    expect(apiRequestPath(appFetchCalls(fetchMock)[4][0])).toContain("refresh=1");
  });

  it.each([400, 403, "recovery", "cache"] as const)("clears the displayed venue after a rejected refresh (%s)", async (status) => {
    restoreViewer();
    const detail = "Access to this venue was rejected.";
    let loadId: string | null = null;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      if (url.pathname === LATEST_VERSION_URL) return createResponse({ version: null });
      if (url.pathname === "/api/session/venues") return discovery([acl]);
      if (url.pathname === "/api/dashboard/progress") {
        if (status === "cache") return createResponse({ venueId: acl.venueId, loadId, phase: "ready", done: true });
        return createResponse({ venueId: acl.venueId, loadId, phase: "rejected", done: true, error: detail });
      }
      if (status === "cache" && loadId) return createResponse({ detail }, false, 400);
      if (url.searchParams.get("refresh") === "0") return createResponse(commitmentDashboardFixture);
      loadId = url.searchParams.get("loadId");
      if (status === "recovery" || status === "cache") throw new TypeError("Failed to fetch");
      return createResponse({ detail }, false, status);
    });
    render(<DashboardShell />);
    const user = userEvent.setup();
    expect(await screen.findByRole("button", { name: "Export XLSX" })).toBeVisible();
    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: "Load / Refresh" }));
    expect(await screen.findByRole("region", { name: "Choose a venue" })).toHaveTextContent(detail);
    expect(screen.queryByRole("button", { name: "Export XLSX" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "42" })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.tab")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.viewer")).not.toBeNull();
  });

  it.each([
    { status: 400, signInAgain: false },
    { status: 403, signInAgain: true }
  ])("ignores a delayed cache rejection after logout (sign in again = $signInAgain)", async ({ status, signInAgain }) => {
    restoreViewer();
    const viewerKey = "arr-sac-dashboard.viewer";
    const nextViewer = { id: "~Other1", fullname: "Other SAC" };
    let loadId: string | null = null;
    let deny!: (response: Response) => void;
    let finish!: (response: Response) => void;
    let signedOut = false;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(String(input), window.location.origin);
      if (url.pathname === LATEST_VERSION_URL) return createResponse({ version: null });
      if (url.pathname === "/api/session/venues") return signedOut ? discovery([march], nextViewer) : discovery([acl]);
      if (url.pathname === "/api/session/logout") {
        signedOut = true;
        return createResponse({ status: "ok" });
      }
      if (url.pathname === "/api/session/login") return createResponse(nextViewer);
      if (url.pathname === "/api/dashboard/progress") {
        return createResponse({ venueId: acl.venueId, loadId, phase: "ready", done: true });
      }
      if (signedOut) return new Promise<Response>((resolve) => { finish = resolve; });
      if (url.searchParams.get("refresh") === "1") {
        loadId = url.searchParams.get("loadId");
        throw new TypeError("Failed to fetch");
      }
      if (loadId) return new Promise<Response>((resolve) => { deny = resolve; });
      return createResponse(commitmentDashboardFixture);
    });
    render(<DashboardShell />);
    const user = userEvent.setup();
    await screen.findByRole("button", { name: "Export XLSX" });
    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: "Load / Refresh" }));
    await waitFor(() => expect(deny).toBeDefined());
    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: "Logout" }));
    await user.click(screen.getByRole("button", { name: "Confirm logout" }));
    await screen.findByRole("region", { name: "Sign in" });
    expect(window.sessionStorage.getItem(viewerKey)).toBeNull();

    if (signInAgain) {
      await signIn(user);
      await waitFor(() => expect(finish).toBeDefined());
    }
    await act(async () => { deny(createResponse({ detail: "Old venue denied." }, false, status)); });
    expect(screen.queryByText("Old venue denied.")).not.toBeInTheDocument();
    if (signInAgain) {
      expect(window.sessionStorage.getItem(viewerKey)).toBe(JSON.stringify(nextViewer));
      expect(screen.queryByRole("region", { name: "Choose a venue" })).not.toBeInTheDocument();
      await act(async () => { finish(createResponse({ ...dashboardFixture, viewer: nextViewer })); });
      expect(screen.getByRole("button", { name: "42" })).toBeVisible();
    } else {
      expect(window.sessionStorage.getItem(viewerKey)).toBeNull();
      expect(screen.getByRole("region", { name: "Sign in" })).toBeVisible();
    }
  });

  it("keeps the client session when logout fails and requires confirmation again on retry", async () => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery(),
      createResponse(dashboardFixture),
      createResponse({}, false, 503),
      createResponse({ status: "ok" })
    );
    const logoutCalls = () => appFetchCalls(fetchMock).filter(([input]) => apiRequestPath(input) === "/api/session/logout");
    vi.stubGlobal("fetch", fetchMock);
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);
    await openAccountMenu(user);
    await user.click(await screen.findByRole("button", { name: /^logout$/i }));
    expect(logoutCalls()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /^confirm logout$/i }));

    expect(await screen.findByText(/could not sign out/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^logout$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "42" })).toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBe(march.venueId);
    await user.click(screen.getByRole("button", { name: /^logout$/i }));
    expect(logoutCalls()).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: /^confirm logout$/i }));
    expect(await screen.findByRole("region", { name: "Sign in" })).toBeVisible();
    expect(logoutCalls()).toHaveLength(2);
  });

  it("logs out successfully even when recent venue suggestions are open", async () => {
    const fetchMock = createFetchMock(
      createResponse(dashboardFixture.viewer),
      discovery(),
      createResponse(dashboardFixture),
      createResponse({ status: "ok" })
    );
    vi.stubGlobal("fetch", fetchMock);
    render(createElement(DashboardShell));
    const user = userEvent.setup();

    await signIn(user);
    expect(await screen.findByRole("button", { name: "42" })).toBeInTheDocument();

    await openAccountMenu(user);
    const input = await openManualVenue(user);
    await user.click(input);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^logout$/i }));
    expect(appFetchCalls(fetchMock)).toHaveLength(3);
    expect(screen.getByRole("button", { name: /^cancel$/i })).toBeVisible();
    expect(screen.getByRole("button", { name: "42" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^confirm logout$/i }));

    expect(await screen.findByRole("region", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Test SAC" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "42" })).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.viewer")).toBeNull();
    expect(window.sessionStorage.getItem("arr-sac-dashboard.venue")).toBeNull();
    expect(appFetchCalls(fetchMock)).toHaveLength(4);
    expect(appFetchCalls(fetchMock)[3][0]).toBe("/api/session/logout");
  });

  it("adds Recommendation after Papers and omits ARR-only tabs for commitment dashboards", async () => {
    const fetchMock = createFetchMock(
      createResponse(commitmentDashboardFixture.viewer),
      discovery([acl]),
      createResponse(commitmentDashboardFixture)
    );

    vi.stubGlobal("fetch", fetchMock);

    render(createElement(DashboardShell));

    const user = userEvent.setup();
    await signIn(user);

    expect(await screen.findByRole("tab", { name: "Papers" })).toBeInTheDocument();
    expect(
      screen.getAllByRole("tab").map((tab) => tab.textContent)
    ).toEqual(["Papers", "Recommendation", "Comments", "Analytics"]);
    expect(screen.queryByRole("tab", { name: "Area Chairs" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Alerts" })).not.toBeInTheDocument();
    expect(screen.getByText("Commitment Stage")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "42" })).toBeInTheDocument();

    const warning = screen.getByRole("alert");
    expect(within(warning).getByRole("heading", { name: "1 assigned paper could not be loaded" })).toBeInTheDocument();
    const details = within(warning).getByRole("button", { name: "Details", expanded: false });
    expect(within(warning).queryByRole("link")).not.toBeInTheDocument();
    await user.click(details);
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(within(warning).getByText("Paper 2922")).toBeVisible();
    expect(within(warning).getByRole("link", { name: "Open commitment" })).toHaveAttribute(
      "href",
      "https://openreview.net/forum?id=commitment-2922"
    );
    expect(within(warning).getByRole("link", { name: "Check linked paper" })).toHaveAttribute(
      "href",
      "https://openreview.net/forum?id=linked-paper-2922"
    );

    await user.click(screen.getByRole("tab", { name: "Recommendation" }));

    expect(screen.getByRole("table", { name: "SAC recommendations" })).toBeInTheDocument();
    expect(screen.getByText("Possible Findings")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBe(warning);
    await user.click(within(warning).getByRole("button", { name: "Hide details" }));
    expect(within(warning).getByText("Paper 2922")).not.toBeVisible();
    await user.click(within(warning).getByRole("button", { name: "Dismiss access warning" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const reopen = screen.getByRole("button", { name: "Reopen access warning for 1 paper" });
    expect(reopen).toHaveFocus();
    await user.click(screen.getByRole("tab", { name: "Papers" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(reopen);
    expect(screen.getByRole("button", { name: "Hide details" })).toHaveFocus();
    expect(screen.getByText("Paper 2922")).toBeVisible();
  });

  it("names the download from the toolbar venue and local date without a response filename", async () => {
    const venue = { ...acl, name: "ACL 2026 Main" };
    const batch = commitmentDashboardFixture;
    const fetchMock = createFetchMock(
      createResponse(batch.viewer),
      discovery([venue]),
      createResponse(batch),
      new Response("workbook")
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("URL", class extends URL {
      static createObjectURL() { return "blob:workbook"; }
      static revokeObjectURL() {}
    });
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      downloads.push(this.download);
    });
    render(<DashboardShell />);
    const user = userEvent.setup();
    await signIn(user);
    expect(await screen.findByTitle(venue.venueId)).toHaveTextContent(venue.name);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(2026, 11, 29, 0, 5));
      await user.click(screen.getByRole("button", { name: "Export XLSX" }));
      await waitFor(() => expect(downloads).toEqual(["ACL_2026_Main_Papers_2026-12-29.xlsx"]));
      expect(appFetchCalls(fetchMock)[3][0]).toBe(
        `/api/dashboard/export?venueId=${encodeURIComponent(venue.venueId)}`
      );
      expect(appFetchCalls(fetchMock)[3][1]?.headers).toEqual({ "If-Match": `"${batch.venue.lastSyncedAt}"` });
    } finally {
      vi.useRealTimers();
    }
  });

  it("binds export to the visible snapshot after a lost refresh and switches only after a successful reload", async () => {
    restoreViewer();
    const oldBatch = commitmentDashboardFixture;
    const updated = {
      ...oldBatch,
      venue: { ...oldBatch.venue, lastSyncedAt: "2026-04-23T12:05:00.000Z" },
      papers: [{ ...oldBatch.papers[0], paperNumber: 97 }]
    };
    const conflict = "The workspace has changed. Use Load / Refresh before exporting.";
    const requests: string[] = [];
    let loads = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init: RequestInit) => {
      const url = new URL(String(input), window.location.origin);
      if (url.pathname === LATEST_VERSION_URL) return createResponse({ version: null });
      if (url.pathname === "/api/session/venues") return discovery([acl]);
      if (url.pathname === "/api/dashboard/export") {
        const snapshot = new Headers(init.headers).get("If-Match") ?? "";
        requests.push(snapshot);
        return snapshot === `"${updated.venue.lastSyncedAt}"`
          ? new Response("updated workbook")
          : createResponse({ detail: conflict }, false, 412);
      }
      if (url.pathname === "/api/dashboard") {
        loads++;
        if (loads === 1) return createResponse(oldBatch);
        if (loads === 3) return createResponse(updated);
      }
      throw new TypeError("Failed to fetch");
    });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:workbook");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const download = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<DashboardShell />);
    const user = userEvent.setup();
    await screen.findByRole("button", { name: "42" });
    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: "Load / Refresh" }));
    await screen.findByText(/connection was interrupted/i);
    expect(screen.getByRole("button", { name: "42" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Export XLSX" }));
    expect(await screen.findByText(conflict)).toBeVisible();
    expect(download).not.toHaveBeenCalled();
    await openAccountMenu(user);
    await user.click(screen.getByRole("button", { name: "Load / Refresh" }));
    expect(await screen.findByRole("button", { name: "97" })).toBeVisible();
    expect(screen.queryByText(conflict)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Export XLSX" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1));
    expect(requests).toEqual([`"${oldBatch.venue.lastSyncedAt}"`, `"${updated.venue.lastSyncedAt}"`]);
  });

  it("clears an export error after successfully refreshing the same venue", async () => {
    const batch = commitmentDashboardFixture;
    const detail = "Load the selected venue before exporting.";
    const venue = { ...batch.venue, lastSyncedAt: "2026-04-23T12:05:00.000Z" };
    const fetchMock = createFetchMock(
      createResponse(batch.viewer),
      discovery([acl]),
      createResponse(batch),
      createResponse({ detail }, false, 404),
      createResponse({ ...batch, venue })
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const user = userEvent.setup();

    await signIn(user);
    await user.click(await screen.findByRole("button", { name: "Export XLSX" }));
    expect(await screen.findByText(detail)).toBeVisible();

    const menu = await openAccountMenu(user);
    expect(within(menu).getByText(/^Last sync:/i)).toHaveTextContent(format.formatLastSync(batch.venue.lastSyncedAt));
    await user.click(screen.getByRole("button", { name: "Load / Refresh" }));
    expect(screen.queryByText(/^Last sync:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(detail)).not.toBeInTheDocument();
    const refreshedMenu = await openAccountMenu(user);
    expect(within(refreshedMenu).getByText(/^Last sync:/i)).toHaveTextContent(format.formatLastSync(venue.lastSyncedAt));
  });

  it("keeps identical access warnings dismissed on refresh and flags changed issues at the same count", async () => {
    const invalidLink = {
      paperNumber: 103,
      reason: "invalid_paper_link",
      commitmentUrl: "https://openreview.net/forum?id=commitment-103",
      forumUrl: ""
    };
    const [linkedPaper] = commitmentDashboardFixture.paperAccessIssues;
    const batch = {
      ...commitmentDashboardFixture,
      paperAccessIssues: [invalidLink, linkedPaper]
    };
    const newForumUrl = "https://openreview.net/forum?id=changed";
    const fetchMock = createFetchMock(
      createResponse(batch.viewer),
      discovery([acl]),
      createResponse(batch),
      createResponse(structuredClone(batch)),
      createResponse({
        ...batch,
        paperAccessIssues: [invalidLink, { ...linkedPaper, forumUrl: newForumUrl }]
      }),
      createResponse({ ...batch, paperAccessIssues: [] })
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<DashboardShell />);
    const user = userEvent.setup();

    async function refresh() {
      await openAccountMenu(user);
      await user.click(screen.getByRole("button", { name: "Load / Refresh" }));
    }

    await signIn(user);
    expect(await screen.findByRole("alert", { name: "2 assigned papers could not be loaded" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Dismiss access warning" }));
    await refresh();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reopen access warning for 2 papers" })).toBeVisible();

    await refresh();
    const warning = await screen.findByRole("alert");
    await user.click(within(warning).getByRole("button", { name: "Details", expanded: false }));
    expect(within(warning).getByText("Missing or invalid Paper Link")).toBeVisible();
    expect(within(warning).getAllByRole("link", { name: "Open commitment" })).toHaveLength(2);
    expect(within(warning).getByRole("link", { name: "Check linked paper" })).toHaveAttribute("href", newForumUrl);
    await user.click(within(warning).getByRole("button", { name: "Dismiss access warning" }));
    await refresh();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /reopen access warning/i })).not.toBeInTheDocument();
  });

  async function openUpdateGuide(embedded?: boolean) {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === LATEST_VERSION_URL) {
        return createResponse({ version: "99.0.0", embedded });
      }

      throw new Error(`Unexpected fetch call: ${String(input)}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(createElement(DashboardShell));

    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", {
      name: /update available: local version v.+latest version v99\.0\.0/i
    });
    expect(trigger).toHaveTextContent("Update available: v99.0.0");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // jsdom does not implement the native dialog methods.
    const guide = document.querySelector("dialog")!;
    guide.showModal = () => { guide.open = true; };
    guide.close = () => {
      guide.open = false;
      guide.dispatchEvent(new Event("close"));
    };

    await user.click(trigger);
    const dialog = within(screen.getByRole("dialog", { name: "Update ARR SAC Tool" }));
    expect(dialog.getByRole("link", { name: "View release notes" })).toHaveAttribute(
      "href", "https://github.com/ymcui/ARR-SAC-Tool/releases/tag/v99.0.0"
    );
    return { dialog, user, trigger, fetchMock };
  }

  it("requires the advertised version or newer and offers the exact GitHub wheel", async () => {
    const { dialog, user, trigger, fetchMock } = await openUpdateGuide();
    const pipCommand = 'python -m pip install -U "arr-sac-tool>=99.0.0"';
    await user.click(dialog.getByRole("button", { name: "Copy" }));
    expect(await navigator.clipboard.readText()).toBe(pipCommand);
    expect(dialog.getByText("Copied")).toBeInTheDocument();

    await user.click(dialog.getByRole("button", { name: "Use GitHub instead" }));
    await user.click(dialog.getByRole("button", { name: "Copy" }));
    expect(await navigator.clipboard.readText()).toBe(
      "python -m pip install -U https://github.com/ymcui/ARR-SAC-Tool/releases/download/v99.0.0/arr_sac_tool-99.0.0-py3-none-any.whl"
    );

    await user.click(dialog.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(trigger);
    expect(dialog.getByText(pipCommand)).toBeInTheDocument();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("Denied"));
    await user.click(dialog.getByRole("button", { name: "Copy" }));
    expect(dialog.getByRole("status")).toHaveTextContent("copy it manually");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("links to the matching Colab notebook without offering local install commands", async () => {
    const { dialog, fetchMock } = await openUpdateGuide(true);
    expect(dialog.getByRole("link", { name: /open v99\.0\.0 in colab/i })).toHaveAttribute(
      "href", "https://colab.research.google.com/github/ymcui/ARR-SAC-Tool/blob/v99.0.0/notebooks/arr_sac_tool.ipynb"
    );
    expect(dialog.queryByText(/Ctrl\+C|pip install/i)).not.toBeInTheDocument();
    expect(dialog.queryByRole("button", { name: /Copy|Use GitHub/i })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
