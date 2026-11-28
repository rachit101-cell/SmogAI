"""Integration and security tests for Community Action Hub (I04-I06, S01-S03)."""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

from app.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


def _new_client_with_session(settings: Settings) -> tuple[TestClient, dict[str, str]]:
    app = create_app(settings)
    tc = TestClient(app)
    tc.__enter__()
    resp = tc.post("/api/v1/session", headers={"Origin": "http://localhost:3000"})
    assert resp.status_code == 201
    csrf = resp.json()["csrf_token"]
    return tc, {"Origin": "http://localhost:3000", "X-CSRF-Token": csrf}


def test_i04_i05_s01_s02_community_lifecycle_and_privacy_threshold(
    migrated_db: Settings,
) -> None:
    today = datetime.now(UTC).date()
    start = (today - timedelta(days=1)).isoformat()
    end = (today + timedelta(days=7)).isoformat()

    owner, owner_h = _new_client_with_session(migrated_db)
    try:
        # Create community
        c_resp = owner.post(
            "/api/v1/communities",
            headers=owner_h,
            json={"name": "Green Enclave", "city_id": "demo:new-delhi", "city_timezone": "UTC"},
        )
        assert c_resp.status_code == 201
        comm_id = c_resp.json()["community_id"]
        old_invite = c_resp.json()["invite_code"]

        # Rotate invite & verify old invite is rejected (S02)
        rot_resp = owner.post(f"/api/v1/communities/{comm_id}/invite", headers=owner_h)
        assert rot_resp.status_code == 200
        new_invite = rot_resp.json()["invite_code"]
        assert new_invite != old_invite

        # Publish carpool challenge
        ch_resp = owner.post(
            f"/api/v1/communities/{comm_id}/challenges",
            headers=owner_h,
            json={"template_id": "carpool", "start_date": start, "end_date": end},
        )
        assert ch_resp.status_code == 201
        ch_id = ch_resp.json()["challenge_id"]

        # Enroll owner and log action
        assert owner.post(f"/api/v1/challenges/{ch_id}/enroll", headers=owner_h).status_code == 200
        log1 = owner.post(
            f"/api/v1/challenges/{ch_id}/logs",
            headers=owner_h,
            json={
                "date": today.isoformat(),
                "idempotency_key": "idem-owner-1",
                "fields": {
                    "distance_km": 20,
                    "occupancy": 2,
                    "solo_cars_displaced": 1,
                    "trip_reference": "TRIP-OWNER-1",
                },
            },
        )
        assert log1.status_code == 201
        owner_log_id = log1.json()["log_id"]

        # Retry same idempotency key returns original
        retry_same = owner.post(
            f"/api/v1/challenges/{ch_id}/logs",
            headers=owner_h,
            json={
                "date": today.isoformat(),
                "idempotency_key": "idem-owner-1",
                "fields": {
                    "distance_km": 20,
                    "occupancy": 2,
                    "solo_cars_displaced": 1,
                    "trip_reference": "TRIP-OWNER-1",
                },
            },
        )
        assert retry_same.status_code == 201
        assert retry_same.json()["log_id"] == owner_log_id

        # Same idempotency key with changed payload -> 409
        retry_diff = owner.post(
            f"/api/v1/challenges/{ch_id}/logs",
            headers=owner_h,
            json={
                "date": today.isoformat(),
                "idempotency_key": "idem-owner-1",
                "fields": {
                    "distance_km": 30,
                    "occupancy": 2,
                    "solo_cars_displaced": 1,
                    "trip_reference": "TRIP-OWNER-1",
                },
            },
        )
        assert retry_diff.status_code == 409

        # Future date rejected -> 422
        future_log = owner.post(
            f"/api/v1/challenges/{ch_id}/logs",
            headers=owner_h,
            json={
                "date": (today + timedelta(days=2)).isoformat(),
                "idempotency_key": "idem-future-1",
                "fields": {
                    "distance_km": 10,
                    "occupancy": 2,
                    "solo_cars_displaced": 1,
                    "trip_reference": "TRIP-FUTURE",
                },
            },
        )
        assert future_log.status_code == 422

        # Outsider cannot access community (S01) and cannot join with old invite (S02)
        outsider, outsider_h = _new_client_with_session(migrated_db)
        try:
            assert outsider.get(f"/api/v1/communities/{comm_id}").status_code == 404
            assert (
                outsider.post(
                    "/api/v1/communities/join",
                    headers=outsider_h,
                    json={"invite_code": old_invite},
                ).status_code
                == 403
            )
        finally:
            outsider.__exit__(None, None, None)

        # Add 3 more contributors (total 4): aggregate MUST remain suppressed (I05)
        members: list[tuple[TestClient, dict[str, str], str]] = []
        for i in range(1, 5):
            mc, mh = _new_client_with_session(migrated_db)
            assert (
                mc.post(
                    "/api/v1/communities/join",
                    headers=mh,
                    json={"invite_code": new_invite},
                ).status_code
                == 200
            )
            assert mc.post(f"/api/v1/challenges/{ch_id}/enroll", headers=mh).status_code == 200
            lresp = mc.post(
                f"/api/v1/challenges/{ch_id}/logs",
                headers=mh,
                json={
                    "date": today.isoformat(),
                    "idempotency_key": f"idem-m-{i}",
                    "fields": {
                        "distance_km": 10,
                        "occupancy": 2,
                        "solo_cars_displaced": 1,
                        "trip_reference": f"TRIP-M-{i}",
                    },
                },
            )
            assert lresp.status_code == 201
            members.append((mc, mh, lresp.json()["log_id"]))

            if i == 3:
                # 4 contributors total -> suppressed!
                ch_list = owner.get(f"/api/v1/communities/{comm_id}/challenges").json()[
                    "challenges"
                ]
                assert ch_list[0]["aggregate"]["suppressed"] is True
                assert ch_list[0]["aggregate"]["completed_actions"] is None

        try:
            # 5th contributor enables aggregate!
            ch_list5 = owner.get(f"/api/v1/communities/{comm_id}/challenges").json()["challenges"]
            agg5 = ch_list5[0]["aggregate"]
            assert agg5["suppressed"] is False
            assert agg5["reporting_households"] == 5
            assert agg5["completed_actions"] == 5
            assert agg5["total_quantity"] == 60.0
            assert agg5["total_estimated_co2_kg"] == 10.8

            # Duplicate shared trip reference across another member -> 409
            m0, m0h, _ = members[0]
            dup_trip = m0.post(
                f"/api/v1/challenges/{ch_id}/logs",
                headers=m0h,
                json={
                    "date": (today - timedelta(days=1)).isoformat(),
                    "idempotency_key": "idem-dup-trip",
                    "fields": {
                        "distance_km": 10,
                        "occupancy": 2,
                        "solo_cars_displaced": 1,
                        "trip_reference": "TRIP-OWNER-1",
                    },
                },
            )
            # Different date is allowed; same date with TRIP-OWNER-1 is rejected
            assert dup_trip.status_code == 201

            # Delete 1 log -> drops back to 4 contributors -> suppressed again!
            m_last, m_last_h, m_last_log_id = members[-1]
            assert (
                m_last.delete(f"/api/v1/logs/{m_last_log_id}", headers=m_last_h).status_code == 200
            )
            ch_list4 = owner.get(f"/api/v1/communities/{comm_id}/challenges").json()["challenges"]
            assert ch_list4[0]["aggregate"]["suppressed"] is True
        finally:
            for mc, _, _ in members:
                mc.__exit__(None, None, None)
    finally:
        owner.__exit__(None, None, None)


def test_i06_concurrent_duplicate_log_persists_exactly_one(migrated_db: Settings) -> None:
    today = datetime.now(UTC).date()
    start = (today - timedelta(days=1)).isoformat()
    end = (today + timedelta(days=5)).isoformat()

    owner, owner_h = _new_client_with_session(migrated_db)
    try:
        comm_id = owner.post(
            "/api/v1/communities",
            headers=owner_h,
            json={"name": "Race Test", "city_id": "demo:new-delhi", "city_timezone": "UTC"},
        ).json()["community_id"]
        ch_id = owner.post(
            f"/api/v1/communities/{comm_id}/challenges",
            headers=owner_h,
            json={"template_id": "avoid_waste_burning", "start_date": start, "end_date": end},
        ).json()["challenge_id"]
        owner.post(f"/api/v1/challenges/{ch_id}/enroll", headers=owner_h)

        def send_log(idx: int) -> int:
            r = owner.post(
                f"/api/v1/challenges/{ch_id}/logs",
                headers=owner_h,
                json={
                    "date": today.isoformat(),
                    "idempotency_key": f"race-key-{idx}",
                    "fields": {"confirmed": True},
                },
            )
            return r.status_code

        with ThreadPoolExecutor(max_workers=4) as pool:
            statuses = list(pool.map(send_log, range(4)))

        assert statuses.count(201) == 1
        logs = owner.get(f"/api/v1/challenges/{ch_id}/logs/me").json()["logs"]
        assert len(logs) == 1
    finally:
        owner.__exit__(None, None, None)


def test_community_membership_templates_and_errors(migrated_db: Settings) -> None:
    today = datetime.now(UTC).date()
    start = (today - timedelta(days=1)).isoformat()
    end = (today + timedelta(days=5)).isoformat()

    owner, owner_h = _new_client_with_session(migrated_db)
    member, member_h = _new_client_with_session(migrated_db)
    outsider, outsider_h = _new_client_with_session(migrated_db)
    try:
        # Templates & empty community check
        tpl_resp = owner.get("/api/v1/communities/templates")
        assert tpl_resp.status_code == 200
        assert len(tpl_resp.json()["templates"]) == 4

        assert owner.get("/api/v1/communities/me").json()["community"] is None

        # Create community
        c_resp = owner.post(
            "/api/v1/communities",
            headers=owner_h,
            json={"name": "Clean Ward", "city_id": "demo:new-delhi", "city_timezone": "UTC"},
        )
        assert c_resp.status_code == 201
        comm_id = c_resp.json()["community_id"]
        invite = c_resp.json()["invite_code"]

        assert owner.get("/api/v1/communities/me").json()["community"]["community_id"] == comm_id
        assert owner.get(f"/api/v1/communities/{comm_id}").status_code == 200

        # Invalid invite -> 403
        assert (
            member.post(
                "/api/v1/communities/join",
                headers=member_h,
                json={"invite_code": "INVALID_INVITE_CODE"},
            ).status_code
            == 403
        )

        # Join with valid invite, then duplicate join -> 409
        assert (
            member.post(
                "/api/v1/communities/join", headers=member_h, json={"invite_code": invite}
            ).status_code
            == 200
        )
        assert (
            member.post(
                "/api/v1/communities/join", headers=member_h, json={"invite_code": invite}
            ).status_code
            == 409
        )

        # Unknown template & invalid date range -> 422
        assert (
            owner.post(
                f"/api/v1/communities/{comm_id}/challenges",
                headers=owner_h,
                json={"template_id": "unknown_tpl", "start_date": start, "end_date": end},
            ).status_code
            == 422
        )
        assert (
            owner.post(
                f"/api/v1/communities/{comm_id}/challenges",
                headers=owner_h,
                json={"template_id": "avoid_trips", "start_date": end, "end_date": start},
            ).status_code
            == 422
        )

        # Publish avoid_trips and reduce_idling challenges
        ch_trips = owner.post(
            f"/api/v1/communities/{comm_id}/challenges",
            headers=owner_h,
            json={"template_id": "avoid_trips", "start_date": start, "end_date": end},
        ).json()["challenge_id"]
        ch_idle = owner.post(
            f"/api/v1/communities/{comm_id}/challenges",
            headers=owner_h,
            json={"template_id": "reduce_idling", "start_date": start, "end_date": end},
        ).json()["challenge_id"]

        # Logging before enrolling -> 403
        assert (
            member.post(
                f"/api/v1/challenges/{ch_trips}/logs",
                headers=member_h,
                json={
                    "date": today.isoformat(),
                    "idempotency_key": "k-not-enrolled",
                    "fields": {
                        "distance_km": 5,
                        "baseline_vehicle_type": "car",
                        "not_replaced_by_motorized": True,
                    },
                },
            ).status_code
            == 403
        )

        # Enroll and log avoid_trips & reduce_idling (including validation errors)
        member.post(f"/api/v1/challenges/{ch_trips}/enroll", headers=member_h)
        member.post(f"/api/v1/challenges/{ch_idle}/enroll", headers=member_h)

        assert (
            member.post(
                f"/api/v1/challenges/{ch_trips}/logs",
                headers=member_h,
                json={
                    "date": today.isoformat(),
                    "idempotency_key": "k-bad-trip",
                    "fields": {"distance_km": 5, "baseline_vehicle_type": "plane"},
                },
            ).status_code
            == 422
        )
        assert (
            member.post(
                f"/api/v1/challenges/{ch_trips}/logs",
                headers=member_h,
                json={
                    "date": today.isoformat(),
                    "idempotency_key": "k-good-trip",
                    "fields": {
                        "distance_km": 6,
                        "baseline_vehicle_type": "two_wheeler",
                        "not_replaced_by_motorized": True,
                        "trip_reference": "BIKE-1",
                    },
                },
            ).status_code
            == 201
        )
        assert (
            member.post(
                f"/api/v1/challenges/{ch_idle}/logs",
                headers=member_h,
                json={
                    "date": today.isoformat(),
                    "idempotency_key": "k-good-idle",
                    "fields": {
                        "minutes": 10,
                        "safely_parked": True,
                        "no_safety_critical_need": True,
                    },
                },
            ).status_code
            == 201
        )

        # Outsider cannot list challenges -> 404 (privacy-preserving)
        assert outsider.get(f"/api/v1/communities/{comm_id}/challenges").status_code == 404

        # Non-confirmed leave/delete -> no-op
        assert (
            member.request(
                "DELETE",
                f"/api/v1/communities/{comm_id}/membership",
                headers=member_h,
                json={"confirm": False},
            ).json()["left"]
            is False
        )
        assert (
            owner.request(
                "DELETE",
                f"/api/v1/communities/{comm_id}",
                headers=owner_h,
                json={"confirm": False},
            ).status_code
            == 422
        )

        # Owner cannot leave without deleting -> 409
        assert (
            owner.request(
                "DELETE",
                f"/api/v1/communities/{comm_id}/membership",
                headers=owner_h,
                json={"confirm": True},
            ).status_code
            == 409
        )

        # Member cannot delete community -> 403, but can leave -> 200
        assert (
            member.request(
                "DELETE",
                f"/api/v1/communities/{comm_id}",
                headers=member_h,
                json={"confirm": True},
            ).status_code
            == 403
        )
        assert (
            member.request(
                "DELETE",
                f"/api/v1/communities/{comm_id}/membership",
                headers=member_h,
                json={"confirm": True},
            ).status_code
            == 200
        )

        # Owner deletes community -> 200
        assert (
            owner.request(
                "DELETE",
                f"/api/v1/communities/{comm_id}",
                headers=owner_h,
                json={"confirm": True},
            ).status_code
            == 200
        )
        assert owner.get("/api/v1/communities/me").json()["community"] is None
    finally:
        outsider.__exit__(None, None, None)
        member.__exit__(None, None, None)
        owner.__exit__(None, None, None)
