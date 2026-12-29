from types import SimpleNamespace

import openreview
import pytest
from fastapi.testclient import TestClient

from arr_sac_tool.main import SESSION_COOKIE_NAME, create_app
from arr_sac_tool.schemas import ViewerInfo
from arr_sac_tool.session_store import SessionStore


class MembershipClient:
    def __init__(self, group_ids=(), error=None):
        self.group_ids = group_ids
        self.error = error
        self.queries = []

    def get_all_groups(self, *, members):
        self.queries.append(members)
        if self.error:
            raise self.error
        return [SimpleNamespace(id=group_id) for group_id in self.group_ids]


def signed_in_client(upstream):
    sessions = SessionStore()
    viewer = ViewerInfo(id="~Test_SAC1", fullname="Test SAC")
    client = TestClient(create_app(session_store=sessions))
    client.cookies.set(SESSION_COOKIE_NAME, sessions.create_session(upstream, viewer))
    return client


def test_discovery_lists_supported_memberships_once_in_reverse_date_order():
    upstream = MembershipClient([
        "aclweb.org/ACL/ARR/2026/March/Submission42/Senior_Area_Chairs",
        "aclweb.org/ACL/ARR/2026/March/Submission77/Senior_Area_Chairs",
        "aclweb.org/ACL/ARR/2026/May/Senior_Area_Chairs",
        "EMNLP/2026/Conference/Area_Chairs",
        "EMNLP/2026/Conference/Submission42/Area_Chairs",
        "aclweb.org/ACL/2025/Conference/Area_Chairs",
        "aclweb.org/ACL/2025/Conference/Commitment1/Senior_Area_Chairs",
        "aclweb.org/ACL/2025/Conference/Commitment2/Area_Chairs",
        "aclweb.org/NAACL/2025/Conference/Area_Chairs",
    ])
    client = signed_in_client(upstream)
    response = client.get("/api/session/venues", params={"viewerId": "~Other1"})

    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    assert upstream.queries == ["~Test_SAC1"]
    assert response.json()["viewer"] == {"id": "~Test_SAC1", "fullname": "Test SAC"}
    assert response.json()["venues"] == [
        {"venueId": "EMNLP/2026/Conference", "name": "EMNLP 2026", "stage": "Commitment Stage", "role": "AC"},
        {"venueId": "aclweb.org/ACL/ARR/2026/May", "name": "ARR 2026 May", "stage": "ARR Stage", "role": "SAC"},
        {"venueId": "aclweb.org/ACL/ARR/2026/March", "name": "ARR 2026 March", "stage": "ARR Stage", "role": "SAC"},
        {"venueId": "aclweb.org/ACL/2025/Conference", "name": "ACL 2025", "stage": "Commitment Stage", "role": "SAC"},
        {"venueId": "aclweb.org/NAACL/2025/Conference", "name": "NAACL 2025", "stage": "Commitment Stage", "role": "AC"},
    ]


def test_discovery_excludes_unrelated_roles_and_non_venues():
    client = signed_in_client(MembershipClient([
        "aclweb.org/ACL/ARR/Senior_Area_Chairs",
        "aclweb.org/ACL/ARR/2026/March/Submission42/Area_Chairs",
        "aclweb.org/ACL/ARR/2026/March/Submission42/Area_Chair_1",
        "aclweb.org/ACL/ARR/2026/January/Area_Chairs",
        "aclweb.org/ACL/ARR/2026/Recruitment/Senior_Area_Chairs",
        "EMNLP/2026/Conference/Submission12/Authors",
        "EMNLP/2026/Conference/Reviewers",
        "EMNLP/2026/Conference/Area_Chairs/Invited",
        "EMNLP/2026/Conference/Area_Chair_Invited",
        "EMNLP/2026/Workshop/Area_Chairs",
        "ICLR.cc/2026/Conference/Area_Chairs",
        "other.org/aclweb.org/ACL/ARR/2026/May/Senior_Area_Chairs",
        "other.org/EMNLP/2026/Conference/Area_Chairs",
    ]))
    response = client.get("/api/session/venues")
    assert response.status_code == 200
    assert response.json()["venues"] == []


def test_discovery_recognizes_direct_membership_in_anonymous_commitment_groups():
    client = signed_in_client(MembershipClient([
        "EMNLP/2026/Conference/Submission1/Area_Chair_1",
        "EMNLP/2026/Conference/Submission2/Area_Chair_ABCD",
        "aclweb.org/ACL/2025/Conference/Commitment7/Area_Chair_ABC",
    ]))
    venues = client.get("/api/session/venues").json()["venues"]
    assert [(v["venueId"], v["role"]) for v in venues] == [
        ("EMNLP/2026/Conference", "AC"),
        ("aclweb.org/ACL/2025/Conference", "AC"),
    ]


def test_discovery_requires_a_live_session():
    client = TestClient(create_app())
    assert client.get("/api/session/venues").status_code == 401
    client.cookies.set(SESSION_COOKIE_NAME, "expired")
    assert client.get("/api/session/venues").status_code == 401


@pytest.mark.parametrize(("status", "expected"), [(401, 401), (429, 429), (503, 502)])
def test_discovery_failures_are_not_empty_results(status, expected):
    upstream = MembershipClient(error=openreview.OpenReviewException({"status": status, "message": "internal"}))
    client = signed_in_client(upstream)
    response = client.get("/api/session/venues")
    assert response.status_code == expected
    assert response.headers["cache-control"] == "no-store"
    assert "internal" not in response.json()["detail"]
    upstream.error = None
    retry = client.get("/api/session/venues")
    assert retry.status_code == (401 if status == 401 else 200)
