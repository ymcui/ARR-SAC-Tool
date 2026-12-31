import { DocumentTextIcon } from "@heroicons/react/24/outline";
import { type ComponentProps, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

import { AlertsPanel } from "@/components/alerts-panel";
import { ACDashboardPanel } from "@/components/ac-dashboard-panel";
import { CommentsPanel } from "@/components/comments-panel";
import { EmptyState } from "@/components/empty-state";
import { LoginPanel } from "@/components/login-panel";
import { formatLoadPhase, LoadProgressPanel } from "@/components/load-progress-panel";
import { PapersPanel } from "@/components/papers-panel";
import { PaperAccessWarning } from "@/components/paper-access-warning";
import { RecommendationPanel } from "@/components/recommendation-panel";
import { Toolbar } from "@/components/toolbar";
import { VenueChooser } from "@/components/venue-picker";
import { paperExportFilename } from "@/lib/format";
import type { DashboardLoadProgress, DashboardResponse, SessionVenues, TabKey, VenueOption, ViewerInfo } from "@/lib/types";
import { GITHUB_REPOSITORY_URL, LOCAL_APP_VERSION } from "@/lib/version";

type AnalyticsComponent = typeof import("@/components/analytics-panel").default;
let cachedAnalytics: AnalyticsComponent | null = null;

// Browsers can remember a failed module fetch for the lifetime of the page.
// Only an explicit retry needs the emitted filename and a fresh module URL.
async function loadAnalytics(retry: boolean): Promise<{ default: AnalyticsComponent }> {
  if (!retry) return import("@/components/analytics-panel");
  const source = "src/components/analytics-panel.tsx";
  let file = source;
  if (import.meta.env.PROD) {
    const timed = await fetchWithTimeout("/manifest.json", {}, RESPONSE_BODY_TIMEOUT_MS);
    const manifest = await parseJson<Record<string, { file: string }>>(timed);
    file = manifest[source]?.file;
    if (!/^assets\/analytics-panel-[\w-]+\.js$/.test(file)) throw new Error("Missing analytics module.");
  }
  return import(/* @vite-ignore */ `/${file}?retry=${createLoadId()}`);
}

// Keep charts out of the initial bundle and show them as soon as the import resolves,
// without waiting for a Suspense fallback to finish its minimum display time.
function AnalyticsPanel(props: ComponentProps<AnalyticsComponent>) {
  const [Panel, setPanel] = useState(() => cachedAnalytics);
  const [failed, setFailed] = useState(false);
  const retry = useRef(false);

  useEffect(() => {
    if (Panel || failed) return;
    let active = true;
    loadAnalytics(retry.current).then(
      ({ default: Charts }) => {
        cachedAnalytics = Charts;
        if (active) setPanel(() => Charts);
      },
      () => {
        if (active) {
          retry.current = true;
          setFailed(true);
        }
      }
    );
    return () => { active = false; };
  }, [Panel, failed]);

  if (Panel) return <Panel {...props} />;
  if (failed) {
    return (
      <section className="panel">
        <p role="alert">Could not load analytics.</p>
        <button className="secondary-button" onClick={() => setFailed(false)} type="button">Retry</button>
      </section>
    );
  }
  return (
    <section className="panel">
      <EmptyState
        inset
        title="Preparing analytics..."
        description="Charts will appear in a moment."
      />
    </section>
  );
}

const VIEWER_STORAGE_KEY = "arr-sac-dashboard.viewer";
const VENUE_STORAGE_KEY = "arr-sac-dashboard.venue";
const TAB_STORAGE_KEY = "arr-sac-dashboard.tab";
const MANUAL_VENUE_STORAGE_KEY = "arr-sac-dashboard.manual-venue";
const RECENT_VENUES_STORAGE_KEY = "arr-sac-dashboard.recent-venues";
const MAX_RECENT_VENUES = 8;
const DASHBOARD_RECOVERY_TIMEOUT_MS = 120000;
const DASHBOARD_RECOVERY_POLL_MS = 1000;
const DASHBOARD_RECOVERY_PROBE_TIMEOUT_MS = 4000;
const DASHBOARD_REQUEST_TIMEOUT_MS = 125000;
const CACHED_DASHBOARD_REQUEST_TIMEOUT_MS = 15000;
const RESPONSE_BODY_TIMEOUT_MS = 15000;
const LOGIN_REQUEST_TIMEOUT_MS = 195000;
const SESSION_REQUEST_TIMEOUT_MS = 30000;
const EXPORT_REQUEST_TIMEOUT_MS = 60000;
const DASHBOARD_RECOVERY_GUIDANCE =
  "Try Load / Refresh again. If it fails again, refresh this page and sign in again if prompted. If the app is running locally, make sure ARR SAC Tool is still running.";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "papers", label: "Papers" },
  { key: "ac", label: "Area Chairs" },
  { key: "alerts", label: "Alerts" },
  { key: "comments", label: "Comments" },
  { key: "analytics", label: "Analytics" }
];
const COMMITMENT_TABS: Array<{ key: TabKey; label: string }> = [
  { key: "papers", label: "Papers" },
  { key: "recommendation", label: "Recommendation" },
  { key: "comments", label: "Comments" },
  { key: "analytics", label: "Analytics" }
];

async function settleWithTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string,
  onTimeout?: () => void
): Promise<T> {
  let timeoutId: number | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timeoutId = window.setTimeout(() => {
      onTimeout?.();
      reject(new Error(timeoutMessage));
    }, timeoutMs);
  });
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  }
}

type TimedResponse = {
  response: Response;
  controller: AbortController;
  deadline: number;
  timeoutMessage: string;
  didTimeOut: () => boolean;
  finish: () => void;
};

async function consumeTimedResponse<T>(
  timedResponse: TimedResponse,
  operation: (response: Response) => Promise<T>,
  maximumTimeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  const remainingMs = timedResponse.deadline - Date.now();
  if (remainingMs <= 0) {
    timedResponse.controller.abort();
    timedResponse.finish();
    throw new Error(timedResponse.timeoutMessage);
  }

  try {
    return await settleWithTimeout(
      operation(timedResponse.response),
      Math.min(maximumTimeoutMs, remainingMs),
      timeoutMessage,
      () => timedResponse.controller.abort()
    );
  } catch (error) {
    if (timedResponse.didTimeOut()) {
      throw new Error(timedResponse.timeoutMessage);
    }
    throw error;
  } finally {
    timedResponse.finish();
  }
}

function discardTimedResponse(timedResponse: TimedResponse) {
  timedResponse.controller.abort();
  timedResponse.finish();
}

async function parseJson<T>(
  timedResponse: TimedResponse,
  timeoutMs = RESPONSE_BODY_TIMEOUT_MS,
  timeoutMessage = "The server response did not finish in time."
): Promise<T> {
  return (await consumeTimedResponse(
    timedResponse,
    (response) => response.json(),
    timeoutMs,
    timeoutMessage
  )) as T;
}

async function responseError(timedResponse: TimedResponse, fallback: string): Promise<Error> {
  try {
    const payload = (await consumeTimedResponse(
      timedResponse,
      (response) => response.json(),
      DASHBOARD_RECOVERY_PROBE_TIMEOUT_MS,
      "The error response did not finish in time."
    )) as { detail?: unknown };
    if (typeof payload.detail === "string" && payload.detail.trim()) {
      return new Error(payload.detail);
    }
  } catch {
    // Some proxy and upstream failures return HTML or an empty body.
  }

  return new Error(fallback);
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  timeoutMessage = "The dashboard request timed out while the API continued processing it.",
  requestController = new AbortController()
): Promise<TimedResponse> {
  let didTimeOut = false;
  const deadline = Date.now() + timeoutMs;
  const timeoutId = window.setTimeout(() => {
    didTimeOut = true;
    requestController.abort();
  }, timeoutMs);
  try {
    const response = await fetch(input, {
      ...init,
      mode: "same-origin",
      // Safari can inherit the opener's no-referrer policy and send Origin: null on POST.
      referrerPolicy: "same-origin",
      credentials: "include",
      cache: "no-store",
      signal: requestController.signal
    });
    return {
      response,
      controller: requestController,
      deadline,
      timeoutMessage,
      didTimeOut: () => didTimeOut,
      finish: () => window.clearTimeout(timeoutId)
    };
  } catch (error) {
    window.clearTimeout(timeoutId);
    if (didTimeOut) {
      throw new Error(timeoutMessage);
    }
    throw error;
  }
}

class SessionExpiredError extends Error {
  constructor() {
    super("Your OpenReview session expired. Sign in again to continue.");
    this.name = "SessionExpiredError";
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function remainingRequestTimeout(deadline: number, maximumTimeout: number): number {
  return Math.max(1, Math.min(maximumTimeout, deadline - Date.now()));
}

function createLoadId(): string {
  if (typeof window.crypto?.randomUUID === "function") {
    return window.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatDashboardErrorMessage(message: string): string {
  const trimmedMessage = message.trim();
  const normalizedMessage = trimmedMessage.toLowerCase();

  if (!trimmedMessage) {
    return `The dashboard could not be loaded. ${DASHBOARD_RECOVERY_GUIDANCE}`;
  }

  if (
    trimmedMessage === "The string did not match the expected pattern." ||
    normalizedMessage.includes("failed to fetch") ||
    normalizedMessage.includes("load failed") ||
    normalizedMessage.includes("networkerror") ||
    normalizedMessage.includes("could not reach the dashboard service")
  ) {
    return `The dashboard connection was interrupted before data could be loaded. ${DASHBOARD_RECOVERY_GUIDANCE}`;
  }

  if (normalizedMessage.includes("is still running")) {
    return `${trimmedMessage} If it keeps happening, refresh this page and sign in again if prompted.`;
  }

  return trimmedMessage;
}

function isViewerInfo(value: unknown): value is ViewerInfo {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.trim().length > 0 &&
    typeof candidate.fullname === "string"
  );
}

function parseRecentVenueIds(rawValue: string | null): string[] {
  if (!rawValue) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawValue);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  } catch {
    return [];
  }
}

function readRecentVenueIds(viewerId: string): string[] {
  try {
    if (typeof window.localStorage?.getItem !== "function") {
      return [];
    }
    return parseRecentVenueIds(window.localStorage.getItem(`${RECENT_VENUES_STORAGE_KEY}:${viewerId}`));
  } catch {
    return [];
  }
}

function writeRecentVenueIds(viewerId: string, recentVenueIds: string[]) {
  try {
    if (typeof window.localStorage?.setItem === "function") {
      window.localStorage.setItem(`${RECENT_VENUES_STORAGE_KEY}:${viewerId}`, JSON.stringify(recentVenueIds));
    }
  } catch {
    // Ignore storage failures; the input still works normally without suggestions.
  }
}

function addRecentVenueId(venueId: string, recentVenueIds: string[]): string[] {
  const trimmedVenueId = venueId.trim();
  if (!trimmedVenueId) {
    return recentVenueIds;
  }

  const nextVenueIds = [
    trimmedVenueId,
    ...recentVenueIds.filter((item) => item !== trimmedVenueId && item.trim().length > 0)
  ].slice(0, MAX_RECENT_VENUES);
  return nextVenueIds;
}

type SavedWorkspace = { venueId: string; tab: TabKey; manual: boolean };

function readWorkspace(): SavedWorkspace | null {
  const venueId = window.sessionStorage.getItem(VENUE_STORAGE_KEY)?.trim();
  if (!venueId) return null;

  const savedTab = window.sessionStorage.getItem(TAB_STORAGE_KEY);
  return {
    venueId,
    tab: [...TABS, ...COMMITMENT_TABS].find((tab) => tab.key === savedTab)?.key ?? "papers",
    manual: window.sessionStorage.getItem(MANUAL_VENUE_STORAGE_KEY) === venueId
  };
}

function saveSession(viewer: ViewerInfo | null, workspace?: SavedWorkspace) {
  try {
    if (viewer) {
      window.sessionStorage.setItem(VIEWER_STORAGE_KEY, JSON.stringify(viewer));
    } else {
      window.sessionStorage.removeItem(VIEWER_STORAGE_KEY);
    }
    if (workspace) {
      window.sessionStorage.setItem(VENUE_STORAGE_KEY, workspace.venueId);
      window.sessionStorage.setItem(TAB_STORAGE_KEY, workspace.tab);
    } else {
      window.sessionStorage.removeItem(VENUE_STORAGE_KEY);
      window.sessionStorage.removeItem(TAB_STORAGE_KEY);
    }
    if (workspace?.manual) {
      window.sessionStorage.setItem(MANUAL_VENUE_STORAGE_KEY, workspace.venueId);
    } else {
      window.sessionStorage.removeItem(MANUAL_VENUE_STORAGE_KEY);
    }
  } catch {
    // The signed-in session can still work without browser storage.
  }
}

async function fetchVenues(controller: AbortController) {
  const timed = await fetchWithTimeout(
    "/api/session/venues",
    {},
    SESSION_REQUEST_TIMEOUT_MS,
    "Venue lookup timed out. Try again or enter a venue ID.",
    controller
  );
  if (timed.response.status === 401) {
    discardTimedResponse(timed);
    throw new SessionExpiredError();
  }
  if (!timed.response.ok) {
    throw await responseError(timed, "Could not retrieve your venues.");
  }
  const result = await parseJson<SessionVenues>(timed);
  if (!isViewerInfo(result.viewer) || !Array.isArray(result.venues)) {
    throw new Error("Could not read your venue list.");
  }
  return result;
}

export function DashboardShell() {
  const [viewer, setViewer] = useState<ViewerInfo | null>(null);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [venueId, setVenueId] = useState("");
  const [venues, setVenues] = useState<VenueOption[] | null>(null);
  const [venueError, setVenueError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("papers");
  const [accessWarning, setAccessWarning] = useState<"collapsed" | "expanded" | "dismissed">("collapsed");
  const [authError, setAuthError] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(false);
  const [hasRestoredSession, setHasRestoredSession] = useState(false);
  const [pendingWorkspace, setPendingWorkspace] = useState<SavedWorkspace | null>(null);
  const [loadProgress, setLoadProgress] = useState<DashboardLoadProgress | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [recentVenueIds, setRecentVenueIds] = useState<string[]>([]);
  const progressPollId = useRef<number | null>(null);
  const progressPollRequest = useRef<AbortController | null>(null);
  const dashboardRequest = useRef<AbortController | null>(null);
  const activeLoadId = useRef<string | null>(null);

  useEffect(() => {
    try {
      const savedViewer = window.sessionStorage.getItem(VIEWER_STORAGE_KEY);
      if (savedViewer !== null) {
        const parsedViewer: unknown = JSON.parse(savedViewer);
        if (isViewerInfo(parsedViewer)) {
          setViewer(parsedViewer);
          const saved = readWorkspace();
          setPendingWorkspace(saved);
          const recent = readRecentVenueIds(parsedViewer.id);
          setRecentVenueIds(saved ? addRecentVenueId(saved.venueId, recent) : recent);
        } else {
          saveSession(null);
        }
      }
    } catch {
      saveSession(null);
    } finally {
      setHasRestoredSession(true);
    }
  }, []);

  const stopProgressPolling = useCallback((invalidateLoad = false) => {
    if (progressPollId.current !== null) {
      window.clearInterval(progressPollId.current);
      progressPollId.current = null;
    }
    progressPollRequest.current?.abort();
    progressPollRequest.current = null;
    if (invalidateLoad) {
      activeLoadId.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      stopProgressPolling(true);
      dashboardRequest.current?.abort();
      dashboardRequest.current = null;
    },
    [stopProgressPolling]
  );

  function discardRejectedWorkspace(id: string) {
    // Keep a different, previously loaded venue intact if a switch failed.
    if (dashboard?.venue.venueId.trim() !== id && pendingWorkspace?.venueId !== id) return;
    saveSession(viewer);
    setDashboard(null);
    setActiveTab("papers");
    setExportError(null);
  }

  function applyPolledProgress(next: DashboardLoadProgress) {
    if (next.phase === "rejected") discardRejectedWorkspace(next.venueId);
    setLoadProgress((previous) =>
      previous &&
      previous.venueId === next.venueId &&
      previous.loadId === next.loadId &&
      previous.phase === next.phase &&
      previous.message === next.message &&
      previous.current === next.current &&
      previous.total === next.total &&
      previous.done === next.done &&
      previous.error === next.error
        ? previous
        : next
    );
  }

  async function fetchProgressSnapshot(
    nextVenueId: string,
    timeoutMs = DASHBOARD_RECOVERY_PROBE_TIMEOUT_MS,
    requestController?: AbortController
  ): Promise<DashboardLoadProgress | null> {
    const timedResponse = await fetchWithTimeout(
      `/api/dashboard/progress?venueId=${encodeURIComponent(nextVenueId)}`,
      {},
      timeoutMs,
      "The dashboard progress request timed out.",
      requestController
    );
    const { response } = timedResponse;

    if (response.status === 401) {
      discardTimedResponse(timedResponse);
      throw new SessionExpiredError();
    }

    if (!response.ok) {
      discardTimedResponse(timedResponse);
      return null;
    }

    return parseJson<DashboardLoadProgress>(
      timedResponse,
      timeoutMs,
      "The dashboard progress response did not finish in time."
    );
  }

  function isCurrentProgress(payload: DashboardLoadProgress, loadId: string): boolean {
    return payload.loadId === loadId;
  }

  async function fetchProgress(nextVenueId: string, loadId: string) {
    if (activeLoadId.current !== loadId || progressPollRequest.current) {
      return;
    }

    const requestController = new AbortController();
    progressPollRequest.current = requestController;
    try {
      const payload = await fetchProgressSnapshot(
        nextVenueId,
        DASHBOARD_RECOVERY_PROBE_TIMEOUT_MS,
        requestController
      );
      if (
        activeLoadId.current !== loadId ||
        !payload ||
        !isCurrentProgress(payload, loadId)
      ) {
        return;
      }
      applyPolledProgress(payload);

      if (payload.done || payload.error) {
        stopProgressPolling();
      }
    } catch (error) {
      if (error instanceof SessionExpiredError && activeLoadId.current === loadId) {
        handleSessionExpired(loadId);
      } else if (activeLoadId.current === loadId) {
        stopProgressPolling();
      }
    } finally {
      if (progressPollRequest.current === requestController) {
        progressPollRequest.current = null;
      }
    }
  }

  function startProgressPolling(nextVenueId: string, loadId: string) {
    stopProgressPolling(true);
    activeLoadId.current = loadId;
    setLoadProgress({
      venueId: nextVenueId,
      loadId,
      phase: "venue",
      message: "Starting venue load...",
      current: 0,
      total: 0,
      done: false,
      error: null
    });
    progressPollId.current = window.setInterval(() => {
      void fetchProgress(nextVenueId, loadId);
    }, DASHBOARD_RECOVERY_POLL_MS);
  }

  function applyDashboardPayload(
    payload: DashboardResponse,
    trimmedVenueId: string,
    loadId: string,
    progressMessage = `Loaded ${payload.summary.totalPapers} papers for this SAC batch.`
  ) {
    if (activeLoadId.current !== loadId) {
      return;
    }
    stopProgressPolling(true);
    // Commit the workspace and terminal progress together so success never describes stale UI.
    if (
      dashboard?.viewer.id !== payload.viewer.id ||
      dashboard.venue.venueId !== payload.venue.venueId ||
      JSON.stringify(dashboard.paperAccessIssues) !== JSON.stringify(payload.paperAccessIssues)
    ) {
      setAccessWarning("collapsed");
    }
    setDashboard(payload);
    setExportError(null);
    setViewer(payload.viewer);
    setVenueId(trimmedVenueId);
    setActiveTab((current) => {
      const nextTabs = payload.venue.stage === "Commitment Stage" ? COMMITMENT_TABS : TABS;
      return nextTabs.some((tab) => tab.key === current) ? current : "papers";
    });
    setLoadProgress({
      venueId: trimmedVenueId,
      phase: "ready",
      message: progressMessage,
      current: payload.summary.totalPapers,
      total: payload.summary.totalPapers,
      done: true,
      error: null
    });
    const recent = addRecentVenueId(trimmedVenueId, readRecentVenueIds(payload.viewer.id));
    writeRecentVenueIds(payload.viewer.id, recent);
    setRecentVenueIds(recent);
  }

  async function requestCachedDashboard(
    trimmedVenueId: string,
    loadId: string,
    timeoutMs = CACHED_DASHBOARD_REQUEST_TIMEOUT_MS
  ): Promise<DashboardResponse | null> {
    const timedResponse = await fetchWithTimeout(
      `/api/dashboard?venueId=${encodeURIComponent(trimmedVenueId)}&refresh=0&loadId=${encodeURIComponent(loadId)}`,
      {},
      timeoutMs,
      "The refreshed venue cache did not respond in time."
    );
    if (activeLoadId.current !== loadId) {
      discardTimedResponse(timedResponse);
      return null;
    }
    const { response } = timedResponse;

    if (response.status === 401) {
      discardTimedResponse(timedResponse);
      handleSessionExpired(loadId);
      return null;
    }

    if (!response.ok) {
      if (response.status === 400 || response.status === 403) discardRejectedWorkspace(trimmedVenueId);
      throw await responseError(timedResponse, "Could not load the refreshed venue cache.");
    }

    return parseJson<DashboardResponse>(
      timedResponse,
      timeoutMs,
      "The refreshed venue cache response did not finish in time."
    );
  }

  async function recoverCompletedDashboardLoad(
    trimmedVenueId: string,
    loadId: string,
    refresh: boolean
  ): Promise<DashboardResponse | null> {
    const recoveryLabel = refresh ? "Refresh" : "Load";
    const probeDeadline = Date.now() + DASHBOARD_RECOVERY_PROBE_TIMEOUT_MS;
    let sawCurrentProgress = false;

    while (activeLoadId.current === loadId && Date.now() < probeDeadline) {
      const progress = await fetchProgressSnapshot(
        trimmedVenueId,
        remainingRequestTimeout(probeDeadline, DASHBOARD_RECOVERY_PROBE_TIMEOUT_MS)
      );
      if (activeLoadId.current !== loadId) {
        return null;
      }
      if (progress && isCurrentProgress(progress, loadId)) {
        sawCurrentProgress = true;
        applyPolledProgress(progress);

        if (progress.error) {
          throw new Error(progress.error);
        }

        if (progress.done) {
          return requestCachedDashboard(trimmedVenueId, loadId);
        }

        break;
      }

      const remainingProbeTime = probeDeadline - Date.now();
      if (remainingProbeTime > 0) {
        await sleep(Math.min(DASHBOARD_RECOVERY_POLL_MS, remainingProbeTime));
      }
    }

    if (activeLoadId.current !== loadId) {
      return null;
    }

    if (!sawCurrentProgress) {
      throw new Error("Could not reach the dashboard service.");
    }

    const deadline = Date.now() + DASHBOARD_RECOVERY_TIMEOUT_MS;
    setLoadProgress({
      venueId: trimmedVenueId,
      loadId,
      phase: "submissions",
      message: `${recoveryLabel} is still finishing. Waiting for the updated cache...`,
      current: 0,
      total: 0,
      done: false,
      error: null
    });

    while (activeLoadId.current === loadId && Date.now() < deadline) {
      const progress = await fetchProgressSnapshot(
        trimmedVenueId,
        remainingRequestTimeout(deadline, DASHBOARD_RECOVERY_PROBE_TIMEOUT_MS)
      );
      if (activeLoadId.current !== loadId) {
        return null;
      }
      if (progress && isCurrentProgress(progress, loadId)) {
        applyPolledProgress(progress);

        if (progress.error) {
          throw new Error(progress.error);
        }

        if (progress.done) {
          return requestCachedDashboard(
            trimmedVenueId,
            loadId,
            remainingRequestTimeout(deadline, CACHED_DASHBOARD_REQUEST_TIMEOUT_MS)
          );
        }
      }

      const remainingRecoveryTime = deadline - Date.now();
      if (remainingRecoveryTime > 0) {
        await sleep(Math.min(DASHBOARD_RECOVERY_POLL_MS, remainingRecoveryTime));
      }
    }

    if (activeLoadId.current !== loadId) {
      return null;
    }

    throw new Error(`${recoveryLabel} is still running. Try Load / Refresh again in a moment.`);
  }

  async function requestDashboard(nextVenueId: string, refresh: boolean, restoreTab?: TabKey) {
    const trimmedVenueId = nextVenueId.trim();
    if (!trimmedVenueId) {
      setDashboardError("Enter a venue ID before loading the workspace.");
      return;
    }

    if (venueId.trim() !== trimmedVenueId) {
      setVenueId(trimmedVenueId);
      setActiveTab(restoreTab ?? "papers");
      setExportError(null);
    }

    setIsLoadingDashboard(true);
    setDashboardError(null);
    const loadId = createLoadId();
    startProgressPolling(trimmedVenueId, loadId);
    dashboardRequest.current?.abort();
    const requestController = new AbortController();
    dashboardRequest.current = requestController;

    let shouldAttemptRecovery = true;
    let venueRejected = false;

    try {
      const timedResponse = await fetchWithTimeout(
        `/api/dashboard?venueId=${encodeURIComponent(trimmedVenueId)}&refresh=${refresh ? "1" : "0"}&loadId=${encodeURIComponent(loadId)}`,
        {},
        DASHBOARD_REQUEST_TIMEOUT_MS,
        "The dashboard request timed out while the API continued processing it.",
        requestController
      );
      const { response } = timedResponse;

      if (response.status === 401) {
        discardTimedResponse(timedResponse);
        shouldAttemptRecovery = false;
        handleSessionExpired(loadId);
        return;
      }

      if (!response.ok) {
        shouldAttemptRecovery = response.status >= 500 || response.status === 408;
        venueRejected = response.status === 400 || response.status === 403 ||
          (restoreTab !== undefined && [404, 422].includes(response.status));
        throw await responseError(timedResponse, "Could not load the selected venue.");
      }

      let payload: DashboardResponse;
      try {
        payload = await parseJson<DashboardResponse>(timedResponse);
      } catch {
        throw new Error("The dashboard API returned an invalid response.");
      }
      applyDashboardPayload(payload, trimmedVenueId, loadId);
    } catch (nextError) {
      if (activeLoadId.current !== loadId) {
        return;
      }
      if (nextError instanceof SessionExpiredError) {
        handleSessionExpired(loadId);
        return;
      }
      let message = nextError instanceof Error ? nextError.message : "Unexpected dashboard error.";

      if (shouldAttemptRecovery) {
        stopProgressPolling();

        try {
          const recoveredPayload = await recoverCompletedDashboardLoad(trimmedVenueId, loadId, refresh);
          if (!recoveredPayload) {
            return;
          }

          applyDashboardPayload(
            recoveredPayload,
            trimmedVenueId,
            loadId,
            refresh
              ? "Loaded refreshed data after the local connection recovered."
              : "Loaded data after the local connection recovered."
          );
          return;
        } catch (recoveryError) {
          if (recoveryError instanceof SessionExpiredError) {
            handleSessionExpired(loadId);
            return;
          }
          if (activeLoadId.current !== loadId) {
            return;
          }
          message = recoveryError instanceof Error ? recoveryError.message : message;
        }
      }

      const progressMessage = message.trim() || "Unexpected dashboard error.";
      const dashboardMessage = formatDashboardErrorMessage(message);
      if (venueRejected) discardRejectedWorkspace(trimmedVenueId);
      setDashboardError(dashboardMessage);
      setLoadProgress({
        venueId: trimmedVenueId,
        phase: "error",
        message: progressMessage,
        current: 0,
        total: 0,
        done: true,
        error: progressMessage
      });
    } finally {
      if (dashboardRequest.current === requestController) {
        dashboardRequest.current = null;
        setIsLoadingDashboard(false);
      }
      if (activeLoadId.current === loadId) {
        stopProgressPolling(true);
      }
    }
  }

  async function handleLogin(username: string, password: string) {
    if (!username || !password) {
      setAuthError("Enter your OpenReview email and password.");
      return;
    }

    setIsAuthenticating(true);
    setAuthError(null);

    try {
      const timedResponse = await fetchWithTimeout(
        "/api/session/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ username, password })
        },
        LOGIN_REQUEST_TIMEOUT_MS,
        "Login timed out. Check your connection and try again."
      );
      const { response } = timedResponse;

      if (!response.ok) {
        throw await responseError(timedResponse, "Login failed.");
      }

      const nextViewer = await parseJson<ViewerInfo>(timedResponse);
      setViewer(nextViewer);
      setRecentVenueIds(readRecentVenueIds(nextViewer.id));
      saveSession(nextViewer);
    } catch (nextError) {
      setAuthError(nextError instanceof Error ? nextError.message : "Unexpected login error.");
    } finally {
      setIsAuthenticating(false);
    }
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    setDashboardError(null);
    try {
      const timedResponse = await fetchWithTimeout(
        "/api/session/logout",
        { method: "POST" },
        SESSION_REQUEST_TIMEOUT_MS,
        "Sign out timed out. Your session may still be active."
      );
      const { response } = timedResponse;
      if (!response.ok) {
        throw await responseError(timedResponse, "Could not sign out. Your session is still active.");
      }
      discardTimedResponse(timedResponse);
      clearClientSession();
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Could not sign out. Your session is still active."
      );
    } finally {
      setIsLoggingOut(false);
    }
  }

  const clearClientSession = useCallback(() => {
    stopProgressPolling(true);
    dashboardRequest.current?.abort();
    dashboardRequest.current = null;
    setIsLoadingDashboard(false);
    saveSession(null);
    setPendingWorkspace(null);
    setViewer(null);
    setVenues(null);
    setVenueError(null);
    setVenueId("");
    setRecentVenueIds([]);
    setActiveTab("papers");
    setDashboard(null);
    setLoadProgress(null);
    setAuthError(null);
    setDashboardError(null);
  }, [stopProgressPolling]);

  const handleSessionExpired = useCallback((loadId?: string) => {
    if (loadId && activeLoadId.current !== loadId) {
      return;
    }
    clearClientSession();
    setAuthError("Your OpenReview session expired. Sign in again to continue.");
  }, [clearClientSession]);

  const openDiscoveredVenue = useEffectEvent((id: string, refresh: boolean, tab?: TabKey) => {
    void requestDashboard(id, refresh, tab);
  });

  useEffect(() => {
    if (!viewer || venues !== null || isLoggingOut) return;
    const controller = new AbortController();
    let cancelled = false;
    async function discover() {
      try {
        const result = await fetchVenues(controller);
        if (cancelled) return;
        setViewer(result.viewer);
        setVenues(result.venues);
        setPendingWorkspace(null);
        if (result.viewer.id !== viewer?.id) {
          setRecentVenueIds(readRecentVenueIds(result.viewer.id));
          saveSession(result.viewer);
          return;
        }
        if (pendingWorkspace) {
          const { venueId, tab, manual } = pendingWorkspace;
          const listed = result.venues.some((venue) => venue.venueId === venueId);
          if (listed || manual) {
            // Direct assignments can be absent from discovery. Recheck them without the cache.
            openDiscoveredVenue(venueId, !listed, tab);
          } else {
            saveSession(result.viewer);
            setDashboardError("Your previous venue is no longer listed. Choose a venue or enter its ID manually.");
          }
        } else if (result.venues.length === 1) {
          openDiscoveredVenue(result.venues[0].venueId, false);
        }
      } catch (error) {
        if (cancelled) return;
        if (error instanceof SessionExpiredError) {
          handleSessionExpired();
          return;
        }
        setVenueError(error instanceof Error ? error.message : "Could not retrieve your venues.");
        setVenues([]);
      }
    }
    void discover();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [viewer, venues, pendingWorkspace, handleSessionExpired, isLoggingOut]);

  const loadedDashboard =
    dashboard?.venue.venueId.trim() === venueId.trim() ? dashboard : null;
  const activeVenueId = loadedDashboard?.venue.venueId ?? "";
  const activeVenueName = venues?.find((venue) => venue.venueId === activeVenueId)?.name || activeVenueId;
  const activeSnapshot = loadedDashboard?.venue.lastSyncedAt;

  const handleExport = useCallback(async () => {
    if (!activeVenueId || !activeSnapshot) {
      setExportError("Load a venue before exporting.");
      return;
    }

    const filename = paperExportFilename(activeVenueName, new Date());
    setIsExporting(true);
    setExportError(null);

    try {
      const timedResponse = await fetchWithTimeout(
        `/api/dashboard/export?venueId=${encodeURIComponent(activeVenueId)}`,
        { headers: { "If-Match": `"${activeSnapshot}"` } },
        EXPORT_REQUEST_TIMEOUT_MS,
        "Export timed out. Try again in a moment."
      );
      const { response } = timedResponse;

      if (response.status === 401) {
        discardTimedResponse(timedResponse);
        handleSessionExpired();
        return;
      }

      if (!response.ok) {
        throw await responseError(timedResponse, "Could not export the selected venue.");
      }

      const blob = await consumeTimedResponse(
        timedResponse,
        (nextResponse) => nextResponse.blob(),
        EXPORT_REQUEST_TIMEOUT_MS,
        "Export timed out while receiving the file. Try again in a moment."
      );
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
    } catch (nextError) {
      setExportError(nextError instanceof Error ? nextError.message : "Unexpected export error.");
    } finally {
      setIsExporting(false);
    }
  }, [activeVenueId, activeVenueName, activeSnapshot, handleSessionExpired]);

  function handleLoadOrRefresh(nextVenueId: string) {
    setPendingWorkspace(null);
    const id = nextVenueId.trim();
    const listed = venues?.some((venue) => venue.venueId === id);
    // Unlisted IDs need the same assignment check on manual entry and on restore.
    void requestDashboard(id, !listed || dashboard?.venue.venueId.trim() === id);
  }

  const accessIssues = loadedDashboard?.paperAccessIssues ?? [];
  const isBusy = isAuthenticating || isLoadingDashboard || isLoggingOut;
  const visibleTabs = loadedDashboard?.venue.stage === "Commitment Stage" ? COMMITMENT_TABS : TABS;
  const selectedTab = visibleTabs.some((tab) => tab.key === activeTab) ? activeTab : "papers";
  // Persist only the displayed workspace, never a draft or a failed venue switch.
  useEffect(() => {
    if (!loadedDashboard || !venues) return;
    saveSession(loadedDashboard.viewer, {
      venueId: activeVenueId,
      tab: selectedTab,
      manual: !venues.some((venue) => venue.venueId === activeVenueId)
    });
  }, [loadedDashboard, activeVenueId, selectedTab, venues]);

  const checkingSavedVenue = pendingWorkspace !== null && venues === null;
  const showVenueChooser = Boolean(
    hasRestoredSession && viewer && !checkingSavedVenue && !loadedDashboard && !isLoadingDashboard
  );
  let loadStatusAnnouncement = "";
  if (viewer && loadProgress && !loadProgress.error) {
    if (loadProgress.done) {
      if (!isLoadingDashboard) {
        loadStatusAnnouncement = `Venue loading complete. ${loadProgress.message}`;
      }
    } else {
      loadStatusAnnouncement = `Venue loading phase: ${formatLoadPhase(loadProgress.phase)}.`;
    }
  }

  return (
    <div className="shell">
      <div className="shell-inner">
        <header className="shell-header">
          <Toolbar
            activeTab={selectedTab}
            dismissedWarning={
              accessIssues.length > 0 && accessWarning === "dismissed"
                ? { count: accessIssues.length, onReopen: () => setAccessWarning("expanded") }
                : undefined
            }
            isBusy={isBusy}
            isLoadingDashboard={isLoadingDashboard}
            isLoggingOut={isLoggingOut}
            lastSyncedAt={loadedDashboard?.venue.lastSyncedAt}
            onLoadOrRefresh={handleLoadOrRefresh}
            onLogout={() => void handleLogout()}
            onTabChange={setActiveTab}
            recentVenueIds={recentVenueIds}
            showTabs={viewer && loadedDashboard ? true : false}
            tabs={visibleTabs}
            venueId={activeVenueId}
            venueName={activeVenueName}
            venues={venues ?? []}
            venueStage={loadedDashboard?.venue.stage}
            viewer={viewer}
          />
        </header>

        <main className="workspace">
          <p aria-atomic="true" className={checkingSavedVenue ? "workspace-loading" : "sr-only"} role="status">
            {checkingSavedVenue ? (
              <>
                <span className="workspace-loading-icon" aria-hidden="true">
                  <DocumentTextIcon />
                </span>
                Restoring your workspace…
              </>
            ) : loadStatusAnnouncement}
          </p>

          {hasRestoredSession && !viewer ? (
            <LoginPanel error={authError} isBusy={isAuthenticating} onLogin={handleLogin} />
          ) : null}

          {viewer && !showVenueChooser && loadProgress && (!loadProgress.done || loadProgress.error) ? (
            <LoadProgressPanel progress={loadProgress} />
          ) : null}

          {!showVenueChooser && dashboardError ? <div className="error-banner">{dashboardError}</div> : null}

          {showVenueChooser ? (
            <VenueChooser
              error={venueError}
              initialDraft={venueId}
              isBusy={isBusy}
              loadError={dashboardError}
              onRetry={() => {
                setVenueError(null);
                setVenues(null);
                setDashboardError(null);
                setLoadProgress(null);
              }}
              onSelect={handleLoadOrRefresh}
              recentVenueIds={recentVenueIds}
              venues={venues}
            />
          ) : null}

          {viewer && loadedDashboard ? (
            <>
              {accessIssues.length > 0 && accessWarning !== "dismissed" ? (
                <PaperAccessWarning
                  expanded={accessWarning === "expanded"}
                  issues={accessIssues}
                  onDismiss={() => setAccessWarning("dismissed")}
                  onToggle={() => setAccessWarning(accessWarning === "expanded" ? "collapsed" : "expanded")}
                />
              ) : null}
              <div className="panel-stack">
                {selectedTab === "papers" ? (
                  <PapersPanel
                    exportError={exportError}
                    isExporting={isExporting}
                    onExport={handleExport}
                    papers={loadedDashboard.papers}
                    totalPapers={loadedDashboard.summary.totalPapers}
                    venueStage={loadedDashboard.venue.stage}
                    withdrawnPapers={loadedDashboard.withdrawnPapers ?? []}
                  />
                ) : null}
                {selectedTab === "recommendation" && loadedDashboard.venue.stage === "Commitment Stage" ? (
                  <RecommendationPanel
                    papers={loadedDashboard.papers}
                    totalPapers={loadedDashboard.summary.totalPapers}
                  />
                ) : null}
                {selectedTab === "ac" ? (
                  <ACDashboardPanel areaChairs={loadedDashboard.areaChairs} papers={loadedDashboard.papers} />
                ) : null}
                {selectedTab === "alerts" ? (
                  <AlertsPanel
                    alerts={loadedDashboard.alerts}
                    areaChairs={loadedDashboard.areaChairs}
                    key={loadedDashboard.venue.venueId}
                    papers={loadedDashboard.papers}
                  />
                ) : null}
                {selectedTab === "comments" ? (
                  <CommentsPanel
                    comments={loadedDashboard.comments}
                    key={loadedDashboard.venue.venueId}
                    papers={loadedDashboard.papers}
                    totalComments={loadedDashboard.summary.commentsCount}
                  />
                ) : null}
                {selectedTab === "analytics" ? (
                  <AnalyticsPanel
                    analytics={loadedDashboard.analytics}
                    papers={loadedDashboard.papers}
                    venueStage={loadedDashboard.venue.stage}
                  />
                ) : null}
              </div>
            </>
          ) : null}

        </main>

        <footer className="app-footer">
          <a
            aria-label="Open ymcui/ARR-SAC-Tool on GitHub"
            className="github-badge"
            href={GITHUB_REPOSITORY_URL}
            rel="noreferrer"
            target="_blank"
          >
            <svg aria-hidden="true" className="github-badge-icon" viewBox="0 0 24 24">
              <path
                d="M12 .5A11.5 11.5 0 0 0 8.36 22.9c.58.1.79-.25.79-.56v-2c-3.22.7-3.9-1.38-3.9-1.38-.53-1.35-1.3-1.7-1.3-1.7-1.06-.72.08-.7.08-.7 1.17.08 1.79 1.2 1.79 1.2 1.04 1.78 2.73 1.27 3.4.97.1-.75.41-1.27.74-1.56-2.57-.29-5.27-1.28-5.27-5.72 0-1.26.45-2.3 1.2-3.1-.12-.3-.52-1.48.11-3.07 0 0 .98-.31 3.18 1.18a10.96 10.96 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.64 1.59.24 2.77.12 3.07.75.8 1.2 1.84 1.2 3.1 0 4.45-2.71 5.42-5.29 5.71.42.36.8 1.08.8 2.18v3.24c0 .31.2.67.8.56A11.5 11.5 0 0 0 12 .5Z"
                fill="currentColor"
              />
            </svg>
            ymcui/ARR-SAC-Tool
          </a>
          <span className="footer-version">v{LOCAL_APP_VERSION}</span>
        </footer>

      </div>
    </div>
  );
}
