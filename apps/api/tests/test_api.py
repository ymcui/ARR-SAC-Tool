from __future__ import annotations

import json
import threading
import time
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path

import pytest
import requests
from fastapi.testclient import TestClient

from arr_sac_tool.main import application_version, create_app
from arr_sac_tool.schemas import (
    DashboardResponse,
    PaperRecord,
    ScoreSummary,
    SummaryInfo,
    VenueInfo,
    ViewerInfo,
)
from arr_sac_tool.services.dashboard_logic import build_dashboard_response
from arr_sac_tool.services.export_xlsx import build_dashboard_export_xlsx
from arr_sac_tool.services.openreview_gateway import (
    AuthenticationError,
    AuthenticationMfaRequired,
    AuthenticationServiceError,
    DashboardAuthenticationError,
    DashboardFetchError,
    DashboardRateLimitError,
    OpenReviewGateway,
)
from arr_sac_tool.session_store import SessionStore


FIXTURE_PATH = Path(__file__).parent / "fixtures" / "openreview_snapshot.json"


class FakeGateway:
    def __init__(self, snapshot: dict, fail_login: bool = False) -> None:
        self.snapshot = snapshot
        self.fail_login = fail_login
        self.fetch_count = 0

    def authenticate(self, username: str, password: str):
        if self.fail_login:
            raise AuthenticationError("Invalid OpenReview credentials.")
        return object(), ViewerInfo(id="~Test_SAC1", fullname="Test SAC")

    def fetch_dashboard_snapshot(self, client, venue_id: str, progress_callback=None) -> dict:
        self.fetch_count += 1
        if progress_callback:
            progress_callback("submissions", "Fetching venue submissions and replies...", 1, 3)
        return self.snapshot


class BlockingGateway(FakeGateway):
    def __init__(self, snapshot: dict) -> None:
        super().__init__(snapshot)
        self.release = threading.Event()
        self.started = threading.Event()

    def fetch_dashboard_snapshot(self, client, venue_id: str, progress_callback=None) -> dict:
        self.fetch_count += 1
        self.started.set()
        if progress_callback:
            progress_callback("submissions", "Fetching venue submissions and replies...", 1, 3)
        assert self.release.wait(timeout=3)
        return self.snapshot


def load_fixture() -> dict:
    return json.loads(FIXTURE_PATH.read_text())


def export_headers(dashboard) -> dict:
    return {"If-Match": f'"{dashboard.json()["venue"]["lastSyncedAt"]}"'}


def _sheet_cell_text(sheet_xml: str, cell_ref: str) -> str:
    namespace = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    root = ET.fromstring(sheet_xml)
    cell = root.find(f".//m:c[@r='{cell_ref}']", namespace)
    if cell is None:
        return ""

    value = cell.find("m:v", namespace)
    if value is not None:
        return value.text or ""

    text = cell.find("m:is/m:t", namespace)
    return "" if text is None or text.text is None else text.text


def _sheet_cell_style(sheet_xml: str, cell_ref: str) -> str:
    namespace = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    root = ET.fromstring(sheet_xml)
    cell = root.find(f".//m:c[@r='{cell_ref}']", namespace)
    return "" if cell is None else cell.attrib.get("s", "")


def test_login_failure_returns_401() -> None:
    app = create_app(gateway=FakeGateway(load_fixture(), fail_login=True), session_store=SessionStore())
    client = TestClient(app)

    response = client.post(
        "/api/session/login",
        json={"username": "wrong@example.com", "password": "bad-password"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid OpenReview credentials."


def test_login_maps_mfa_and_upstream_failures() -> None:
    class LoginFailureGateway(FakeGateway):
        def __init__(self, error: Exception) -> None:
            super().__init__(load_fixture())
            self.error = error

        def authenticate(self, username: str, password: str):
            raise self.error

    for error, expected_status in (
        (AuthenticationMfaRequired("MFA required."), 409),
        (AuthenticationServiceError("OpenReview unavailable."), 503),
    ):
        client = TestClient(create_app(gateway=LoginFailureGateway(error), session_store=SessionStore()))
        response = client.post(
            "/api/session/login",
            json={"username": "sac@example.com", "password": "password"},
        )
        assert response.status_code == expected_status


def test_https_login_sets_secure_session_cookie() -> None:
    client = TestClient(
        create_app(gateway=FakeGateway(load_fixture()), session_store=SessionStore()),
        base_url="https://dashboard.example",
    )

    response = client.post(
        "/api/session/login",
        json={"username": "sac@example.com", "password": "password"},
    )

    assert response.status_code == 200
    assert "Secure" in response.headers["set-cookie"]


def test_forwarded_https_login_sets_secure_session_cookie() -> None:
    client = TestClient(create_app(gateway=FakeGateway(load_fixture()), session_store=SessionStore()))

    response = client.post(
        "/api/session/login",
        headers={"x-forwarded-proto": "https"},
        json={"username": "sac@example.com", "password": "password"},
    )

    assert response.status_code == 200
    assert "Secure" in response.headers["set-cookie"]


def test_unexpected_gateway_failure_finishes_progress_with_error() -> None:
    class FailingGateway(FakeGateway):
        def fetch_dashboard_snapshot(self, client, venue_id: str, progress_callback=None) -> dict:
            raise RuntimeError("unexpected")

    client = TestClient(create_app(gateway=FailingGateway(load_fixture()), session_store=SessionStore()))
    client.post(
        "/api/session/login",
        json={"username": "sac@example.com", "password": "password"},
    )

    response = client.get(
        "/api/dashboard",
        params={"venueId": "aclweb.org/ACL/ARR/2026/March", "loadId": "failed-load"},
    )
    progress = client.get(
        "/api/dashboard/progress",
        params={"venueId": "aclweb.org/ACL/ARR/2026/March"},
    )

    assert response.status_code == 502
    assert progress.json()["done"] is True
    assert progress.json()["error"] == "The dashboard could not be loaded from OpenReview."


def test_expired_openreview_session_returns_401_and_deletes_local_session() -> None:
    class TrackedClient:
        def __init__(self) -> None:
            self.closed = False
            self.session = self

        def close(self) -> None:
            self.closed = True

    tracked_client = TrackedClient()

    class ExpiredGateway(FakeGateway):
        def authenticate(self, username: str, password: str):
            return tracked_client, ViewerInfo(id="~Test_SAC1", fullname="Test SAC")

        def fetch_dashboard_snapshot(self, client, venue_id: str, progress_callback=None) -> dict:
            raise DashboardAuthenticationError("OpenReview session expired. Log in again.")

    sessions = SessionStore()
    client = TestClient(create_app(gateway=ExpiredGateway(load_fixture()), session_store=sessions))
    login = client.post(
        "/api/session/login",
        json={"username": "sac@example.com", "password": "password"},
    )
    assert login.status_code == 200
    assert sessions.count() == 1

    response = client.get(
        "/api/dashboard",
        params={"venueId": "aclweb.org/ACL/ARR/2026/March"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "OpenReview session expired. Log in again."
    assert sessions.count() == 0
    assert tracked_client.closed is True

    progress = client.get(
        "/api/dashboard/progress",
        params={"venueId": "aclweb.org/ACL/ARR/2026/March"},
    )
    assert progress.status_code == 401


@pytest.mark.parametrize(
    "failure, expected_status",
    [
        (requests.Timeout(), 502),
        (requests.ConnectionError(), 502),
        (Exception({"status": 503}), 502),
        (Exception({"status": 403}), 400),
    ],
)
def test_venue_load_distinguishes_upstream_outages_from_rejected_venues(failure, expected_status) -> None:
    class Gateway(OpenReviewGateway):
        def authenticate(self, username, password):
            return self, ViewerInfo(id="~Test_SAC1", fullname="Test SAC")

        def get_group(self, venue_id):
            raise failure

    client = TestClient(create_app(gateway=Gateway(), session_store=SessionStore()))
    client.post("/api/session/login", json={"username": "sac@example.com", "password": "password"})
    params = {"venueId": "EMNLP/2026/Conference"}
    response = client.get("/api/dashboard", params=params)
    progress = client.get("/api/dashboard/progress", params=params)

    assert response.status_code == expected_status
    assert progress.json()["done"] is True
    assert progress.json()["phase"] == ("rejected" if expected_status == 400 else "error")
    assert progress.json()["error"] == response.json()["detail"]


def test_openreview_rate_limit_returns_429_and_finishes_progress() -> None:
    class RateLimitedGateway(FakeGateway):
        def fetch_dashboard_snapshot(self, client, venue_id: str, progress_callback=None) -> dict:
            raise DashboardRateLimitError(
                "OpenReview rate limit reached. Try Load / Refresh again after 2026-08-04 08:13:48 UTC."
            )

    client = TestClient(create_app(gateway=RateLimitedGateway(load_fixture()), session_store=SessionStore()))
    client.post(
        "/api/session/login",
        json={"username": "sac@example.com", "password": "password"},
    )

    response = client.get(
        "/api/dashboard",
        params={"venueId": "EMNLP/2026/Conference", "loadId": "rate-limited-load"},
    )
    progress = client.get(
        "/api/dashboard/progress",
        params={"venueId": "EMNLP/2026/Conference"},
    )

    assert response.status_code == 429
    assert response.json()["detail"].endswith("2026-08-04 08:13:48 UTC.")
    assert progress.json()["done"] is True
    assert progress.json()["error"] == response.json()["detail"]


def test_openapi_advertises_application_version() -> None:
    client = TestClient(create_app(gateway=FakeGateway(load_fixture()), session_store=SessionStore()))
    expected_version = json.loads((Path(__file__).parents[3] / "package.json").read_text())["version"]

    response = client.get("/openapi.json")

    assert response.status_code == 200
    assert response.json()["info"]["version"] == expected_version


def test_application_version_supports_runtime_override(monkeypatch) -> None:
    monkeypatch.setenv("ARR_SAC_APP_VERSION", "9.8.7")

    assert application_version() == "9.8.7"


def test_cors_allows_configured_local_web_port(monkeypatch) -> None:
    monkeypatch.setenv("ARR_SAC_WEB_PORT", "8123")
    app = create_app(gateway=FakeGateway(load_fixture()), session_store=SessionStore())
    client = TestClient(app)

    for origin in ("http://127.0.0.1:8123", "http://localhost:8123"):
        response = client.options(
            "/api/health",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
            },
        )

        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == origin


def test_dashboard_cache_and_refresh_flow() -> None:
    gateway = FakeGateway(load_fixture())
    app = create_app(gateway=gateway, session_store=SessionStore(cache_ttl_seconds=999))
    client = TestClient(app)

    login_response = client.post(
        "/api/session/login",
        json={"username": "demo@example.com", "password": "secret"},
    )
    assert login_response.status_code == 200

    first = client.get("/api/dashboard", params={"venueId": "aclweb.org/ACL/ARR/2026/March"})
    second = client.get("/api/dashboard", params={"venueId": "aclweb.org/ACL/ARR/2026/March"})
    refreshed = client.get(
        "/api/dashboard",
        params={"venueId": "aclweb.org/ACL/ARR/2026/March", "refresh": 1},
    )

    assert first.status_code == 200
    assert second.status_code == 200
    assert refreshed.status_code == 200
    assert first.json()["venue"]["stage"] == "ARR Stage"
    assert gateway.fetch_count == 2

    logout_response = client.post("/api/session/logout")
    assert logout_response.status_code == 200

    after_logout = client.get("/api/dashboard", params={"venueId": "aclweb.org/ACL/ARR/2026/March"})
    assert after_logout.status_code == 401


def test_dashboard_returns_and_caches_accessible_papers_with_access_warning() -> None:
    snapshot = load_fixture()
    snapshot["paper_access_issues"] = [
        {
            "paperNumber": 2922,
            "reason": "unavailable_linked_forum",
            "commitmentUrl": "https://openreview.net/forum?id=commitment-2922",
            "forumUrl": "https://openreview.net/forum?id=linked-paper-2922",
        }
    ]
    gateway = FakeGateway(snapshot)
    app = create_app(gateway=gateway, session_store=SessionStore(cache_ttl_seconds=999))
    client = TestClient(app)

    login_response = client.post(
        "/api/session/login",
        json={"username": "demo@example.com", "password": "secret"},
    )
    assert login_response.status_code == 200

    first = client.get(
        "/api/dashboard",
        params={"venueId": "aclweb.org/ACL/2026/Conference", "loadId": "partial-load"},
    )
    cached = client.get(
        "/api/dashboard",
        params={"venueId": "aclweb.org/ACL/2026/Conference"},
    )
    progress = client.get(
        "/api/dashboard/progress",
        params={"venueId": "aclweb.org/ACL/2026/Conference"},
    )

    assert first.status_code == 200
    assert cached.status_code == 200
    assert first.json()["summary"]["totalPapers"] > 0
    assert first.json()["paperAccessIssues"] == snapshot["paper_access_issues"]
    assert cached.json()["paperAccessIssues"] == snapshot["paper_access_issues"]
    assert gateway.fetch_count == 1
    assert progress.json()["done"] is True
    assert progress.json()["error"] is None


def test_dashboard_reuses_inflight_load_for_duplicate_refreshes() -> None:
    gateway = BlockingGateway(load_fixture())
    app = create_app(gateway=gateway, session_store=SessionStore(cache_ttl_seconds=999))
    client = TestClient(app)

    login_response = client.post(
        "/api/session/login",
        json={"username": "demo@example.com", "password": "secret"},
    )
    assert login_response.status_code == 200

    with ThreadPoolExecutor(max_workers=2) as executor:
        first = executor.submit(
            client.get,
            "/api/dashboard",
            params={"venueId": "aclweb.org/ACL/ARR/2026/March", "refresh": 1, "loadId": "first-load"},
        )
        assert gateway.started.wait(timeout=2)

        second = executor.submit(
            client.get,
            "/api/dashboard",
            params={"venueId": "aclweb.org/ACL/ARR/2026/March", "refresh": 1, "loadId": "second-load"},
        )
        time.sleep(0.1)
        assert gateway.fetch_count == 1

        gateway.release.set()
        first_response = first.result(timeout=3)
        second_response = second.result(timeout=3)

    assert first_response.status_code == 200
    assert second_response.status_code == 200
    assert gateway.fetch_count == 1
    assert first_response.json()["summary"]["totalPapers"] == second_response.json()["summary"]["totalPapers"]


@pytest.mark.parametrize("upstream_status, expected_status", [(403, 400), (503, 502)])
def test_failed_refresh_does_not_reuse_an_earlier_snapshot(upstream_status, expected_status) -> None:
    joined = threading.Event()

    class TrackingStore(SessionStore):
        def begin_dashboard_load(self, session_id, venue_id):
            owner, load = super().begin_dashboard_load(session_id, venue_id)
            if not owner:
                joined.set()
            return owner, load

    class RefreshGateway(BlockingGateway):
        def fetch_dashboard_snapshot(self, client, venue_id, progress_callback=None):
            if self.fetch_count == 0:
                self.fetch_count += 1
                return self.snapshot
            super().fetch_dashboard_snapshot(client, venue_id, progress_callback)
            raise DashboardFetchError("Venue check failed.") from Exception({"status": upstream_status})

    gateway = RefreshGateway(load_fixture())
    client = TestClient(create_app(gateway=gateway, session_store=TrackingStore()))
    client.post("/api/session/login", json={"username": "demo@example.com", "password": "secret"})
    venue = {"venueId": "aclweb.org/ACL/ARR/2026/March"}
    original = client.get("/api/dashboard", params=venue)
    assert original.status_code == 200

    def refresh(load_id):
        return client.get("/api/dashboard", params={**venue, "refresh": 1, "loadId": load_id})

    with ThreadPoolExecutor(max_workers=2) as executor:
        first = executor.submit(refresh, "first")
        assert gateway.started.wait(timeout=2)
        second = executor.submit(refresh, "second")
        try:
            assert joined.wait(timeout=2)
        finally:
            gateway.release.set()
        for request in (first, second):
            response = request.result(timeout=3)
            assert response.status_code == expected_status
            assert response.json()["detail"] == "Venue check failed."

    assert gateway.fetch_count == 2
    assert client.get("/api/dashboard/progress", params=venue).json()["error"] == "Venue check failed."
    export = client.get("/api/dashboard/export", params=venue, headers=export_headers(original))
    assert export.status_code == (404 if upstream_status == 403 else 200)
    assert client.get("/api/dashboard", params=venue).status_code == expected_status
    assert gateway.fetch_count == 3


def test_dashboard_progress_endpoint_reports_completion_state() -> None:
    gateway = FakeGateway(load_fixture())
    app = create_app(gateway=gateway, session_store=SessionStore(cache_ttl_seconds=999))
    client = TestClient(app)

    login_response = client.post(
        "/api/session/login",
        json={"username": "demo@example.com", "password": "secret"},
    )
    assert login_response.status_code == 200

    dashboard_response = client.get(
        "/api/dashboard",
        params={"venueId": "aclweb.org/ACL/ARR/2026/March", "loadId": "load-progress-test"},
    )
    assert dashboard_response.status_code == 200

    progress_response = client.get(
        "/api/dashboard/progress",
        params={"venueId": "aclweb.org/ACL/ARR/2026/March"},
    )
    assert progress_response.status_code == 200
    assert progress_response.json()["loadId"] == "load-progress-test"
    assert progress_response.json()["phase"] == "ready"
    assert progress_response.json()["done"] is True


def test_dashboard_export_endpoint_returns_cached_workspace_xlsx() -> None:
    gateway = FakeGateway(load_fixture())
    app = create_app(gateway=gateway, session_store=SessionStore(cache_ttl_seconds=999))
    client = TestClient(app)

    login_response = client.post(
        "/api/session/login",
        json={"username": "demo@example.com", "password": "secret"},
    )
    assert login_response.status_code == 200

    dashboard_response = client.get("/api/dashboard", params={"venueId": "aclweb.org/ACL/ARR/2026/March"})
    assert dashboard_response.status_code == 200

    export_response = client.get(
        "/api/dashboard/export",
        params={"venueId": "aclweb.org/ACL/ARR/2026/March"},
        headers=export_headers(dashboard_response),
    )

    assert export_response.status_code == 200
    assert export_response.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert "aclweb.org_ACL_ARR_2026_March_paper_export.xlsx" in export_response.headers["content-disposition"]

    with zipfile.ZipFile(BytesIO(export_response.content)) as workbook:
        sheet_xml = workbook.read("xl/worksheets/sheet1.xml").decode("utf-8")

    assert "Paper ID" in sheet_xml
    assert "paper42" in sheet_xml
    assert '<autoFilter ref="A1:P3"/>' in sheet_xml


def test_export_keeps_the_loaded_venue_after_cache_expiry_until_session_ends() -> None:
    now = 0.0
    sessions = SessionStore(clock=lambda: now)
    gateway = FakeGateway(load_fixture())
    client = TestClient(create_app(gateway=gateway, session_store=sessions))
    credentials = {"username": "demo@example.com", "password": "secret"}
    venue = {"venueId": "EMNLP/2026/Conference"}

    assert client.post("/api/session/login", json=credentials).status_code == 200
    original = client.get("/api/dashboard", params=venue)
    assert original.status_code == 200
    gateway.snapshot["submissions"][0]["content"]["paper_type"]["value"] = "Short"

    now = 181
    sessions.prune()
    export = client.get("/api/dashboard/export", params=venue, headers=export_headers(original))
    assert export.status_code == 200
    with zipfile.ZipFile(BytesIO(export.content)) as workbook:
        sheet = workbook.read("xl/worksheets/sheet1.xml").decode("utf-8")
    assert _sheet_cell_text(sheet, "C2") == "Long"
    assert '<autoFilter ref="A1:Y3"/>' in sheet
    assert gateway.fetch_count == 1

    reloaded = client.get("/api/dashboard", params=venue)
    assert reloaded.json()["papers"][0]["paperType"] == "Short"
    assert gateway.fetch_count == 2
    stale = client.get("/api/dashboard/export", params=venue, headers=export_headers(original))
    assert stale.status_code == 412
    assert "Load / Refresh" in stale.json()["detail"]
    updated_export = client.get("/api/dashboard/export", params=venue, headers=export_headers(reloaded))
    with zipfile.ZipFile(BytesIO(updated_export.content)) as workbook:
        assert _sheet_cell_text(workbook.read("xl/worksheets/sheet1.xml").decode("utf-8"), "C2") == "Short"

    assert client.post("/api/session/logout").status_code == 200
    assert client.get("/api/dashboard/export", params=venue).status_code == 401
    assert client.post("/api/session/login", json=credentials).status_code == 200
    assert client.get("/api/dashboard/export", params=venue).status_code == 404


def test_export_requires_the_displayed_snapshot_after_another_tab_refreshes_or_signs_in() -> None:
    gateway = FakeGateway(load_fixture())
    client = TestClient(create_app(gateway=gateway))
    venue = {"venueId": "EMNLP/2026/Conference"}
    credentials = {"username": "demo@example.com", "password": "secret"}
    assert client.post("/api/session/login", json=credentials).status_code == 200
    first = client.get("/api/dashboard", params=venue)
    assert client.get("/api/dashboard/export", params=venue).status_code == 428
    assert client.get("/api/dashboard/export", params=venue, headers=export_headers(first)).status_code == 200

    gateway.snapshot["submissions"][0]["number"] = 97
    second = client.get("/api/dashboard", params={**venue, "refresh": 1})
    assert export_headers(first) != export_headers(second)
    for headers in (export_headers(first), {"If-Match": "*"}):
        stale = client.get("/api/dashboard/export", params=venue, headers=headers)
        assert stale.status_code == 412
        assert "content-disposition" not in stale.headers
    assert client.get("/api/dashboard/export", params=venue, headers=export_headers(second)).status_code == 200

    gateway.snapshot["viewer"] = {"id": "~Other1", "fullname": "Other SAC"}
    assert client.post("/api/session/login", json=credentials).status_code == 200
    third = client.get("/api/dashboard", params=venue)
    assert third.json()["viewer"]["id"] == "~Other1"
    assert client.get("/api/dashboard/export", params=venue, headers=export_headers(second)).status_code == 412
    assert client.get("/api/dashboard/export", params=venue, headers=export_headers(third)).status_code == 200


def test_commitment_export_matches_sac_ranking_template_shape() -> None:
    dashboard = DashboardResponse(
        viewer=ViewerInfo(id="~Test_SAC1", fullname="Test SAC"),
        venue=VenueInfo(
            venueId="aclweb.org/ACL/2026/Conference",
            stage="Commitment Stage",
            submissionName="Submission",
            lastSyncedAt="2026-05-07T00:00:00+00:00",
        ),
        summary=SummaryInfo(totalPapers=1, readyPapers=0, metaReviewsDone=1, commentsCount=0),
        papers=[
            PaperRecord(
                paperNumber=3232,
                paperId="arr-forum-3232",
                paperTitle="Committed Work",
                paperType="Long",
                areaChair="~Area_Chair1",
                completedReviews=3,
                expectedReviews=3,
                readyForRebuttal=False,
                authorResponseReady=False,
                acChecklistReady=False,
                resubmission=True,
                preprint=False,
                hasConfidential=True,
                issueReport=False,
                reviewerConfidence=ScoreSummary(average=4.0, values=[4.0, 3.0, 5.0]),
                soundnessScore=ScoreSummary(average=3.7, values=[3.0, 4.0, 4.0]),
                excitementScore=ScoreSummary(average=3.3, values=[3.0, 3.0, 4.0]),
                overallAssessment=ScoreSummary(average=3.5, values=[3.0, 3.5, 4.0]),
                metaReviewScore=4.0,
                metaReviewText="Metareview:\nStrong paper with clear contribution.\x0b",
                responseToMetaReview="Thank you for the helpful meta-review.",
                forumUrl="https://openreview.net/forum?id=commitment-3232",
            )
        ],
    )

    with zipfile.ZipFile(BytesIO(build_dashboard_export_xlsx(dashboard))) as workbook:
        sheet_xml = workbook.read("xl/worksheets/sheet1.xml").decode("utf-8")
        rels_xml = workbook.read("xl/worksheets/_rels/sheet1.xml.rels").decode("utf-8")
        styles_xml = workbook.read("xl/styles.xml").decode("utf-8")

    assert '<dimension ref="A1:Y2"/>' in sheet_xml
    assert '<autoFilter ref="A1:Y2"/>' in sheet_xml
    assert "Submission Number" in sheet_xml
    assert "SAC Ranking" in sheet_xml
    assert "Response to Meta Review" in sheet_xml
    assert "SAC Meta Review" in sheet_xml
    assert "\x0b" not in sheet_xml
    assert sheet_xml.index("<autoFilter") < sheet_xml.index("<hyperlinks>")
    assert 'min="5" max="5"' in sheet_xml and 'hidden="1"' in sheet_xml
    assert _sheet_cell_text(sheet_xml, "A2") == "3232"
    assert _sheet_cell_text(sheet_xml, "B2") == "link"
    assert _sheet_cell_style(sheet_xml, "B2") == "3"
    assert _sheet_cell_style(sheet_xml, "M2") == "4"
    assert _sheet_cell_style(sheet_xml, "N2") == "4"
    assert _sheet_cell_style(sheet_xml, "Y2") == "4"
    assert '<alignment horizontal="center" vertical="center" wrapText="1"/>' in styles_xml
    assert '<alignment vertical="center" wrapText="1"/>' in styles_xml
    assert "https://openreview.net/forum?id=commitment-3232" in rels_xml
    assert [_sheet_cell_text(sheet_xml, f"{column}2") for column in "STUVWXY"] == [""] * 7


def test_commitment_export_preserves_xml_characters_and_truncates_before_cleaning() -> None:
    dashboard = build_dashboard_response(load_fixture(), "EMNLP/2026/Conference")
    paper = dashboard.papers[0]
    valid = "Review <A & B>\t\n\r中\ud7ff\ue000\ufffd\U00010000📄\U0010ffff"
    invalid = "\x00\x08\x0b\x0c\x0e\x1f\ud800\udfff\ufffe\uffff"
    paper.metaReviewText = valid + invalid + "end"
    paper.responseToMetaReview = "\x00" + "x" * 32767
    paper.forumUrl = 'https://openreview.net/forum?id=abc&noteId="📄"' + invalid
    dashboard.papers[1].metaReviewText = "y" * 32767

    with zipfile.ZipFile(BytesIO(build_dashboard_export_xlsx(dashboard))) as workbook:
        sheet = workbook.read("xl/worksheets/sheet1.xml").decode("utf-8")
        links = ET.fromstring(workbook.read("xl/worksheets/_rels/sheet1.xml.rels"))

    assert "\t\n\r" in sheet
    assert _sheet_cell_text(sheet, "M2") == valid.replace("\r", "\n") + "end"
    assert _sheet_cell_text(sheet, "N2") == "x" * (32767 - 1 - len(" [truncated]")) + " [truncated]"
    assert _sheet_cell_text(sheet, "M3") == "y" * 32767
    assert links[0].attrib["Target"] == 'https://openreview.net/forum?id=abc&noteId="📄"'
