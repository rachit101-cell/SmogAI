"""Deterministic routine validation, candidate generation, and lexicographical optimizer."""

from copy import deepcopy
from dataclasses import dataclass
from typing import Any

from app.domain.impact import (
    compute_outdoor_exposure_proxy,
    compute_transport_emissions,
)
from app.errors import AppError

APPROVED_ACTION_CATALOG: dict[str, dict[str, Any]] = {
    "INDOOR_EXERCISE": {
        "title_en": "Move outdoor activity indoors",
        "title_hi": "बाहरी गतिविधि को घर के अंदर करें",
        "cost_band": "no_cost",
        "source_ids": ["SRC_AIRNOW_AQI"],
        "caution_en": "Keep indoor air clean; avoid strenuous exertion if anyone feels breathless.",
        "caution_hi": "घर की हवा स्वच्छ रखें; सांस फूलने पर कठिन व्यायाम न करें।",
    },
    "SHIFT_FLEXIBLE_OUTDOOR": {
        "title_en": "Shift flexible outdoor activity to lower-PM2.5 hours",
        "title_hi": "लचीली बाहरी गतिविधि को कम PM2.5 वाले समय पर करें",
        "cost_band": "no_cost",
        "source_ids": ["SRC_AIRNOW_AQI"],
        "caution_en": (
            "Lower relative PM2.5 window is not guaranteed safe during elevated pollution."
        ),
        "caution_hi": "कम PM2.5 वाला समय भी अधिक प्रदूषण में पूरी तरह सुरक्षित नहीं माना जाता।",
    },
    "SHARED_COMMUTE": {
        "title_en": "Switch solo car trip to shared carpool or transit",
        "title_hi": "अकेले कार यात्रा के बजाय साझा कारपूल या सार्वजनिक परिवहन चुनें",
        "cost_band": "low_cost",
        "source_ids": ["SRC_AIRNOW_AQI"],
        "caution_en": "Keep fixed drop-off/work times unchanged.",
        "caution_hi": "निश्चित स्कूल या कार्यालय समय में बदलाव न करें।",
    },
    "REMOTE_COMMUTE": {
        "title_en": "Work or study remotely to avoid commute",
        "title_hi": "यात्रा से बचने के लिए घर से कार्य या अध्ययन करें",
        "cost_band": "no_cost",
        "source_ids": ["SRC_AIRNOW_AQI"],
        "caution_en": "Avoids commute tailpipe emissions only; household energy use excluded.",
        "caution_hi": "यह केवल यात्रा उत्सर्जन बचाता है; घरेलू ऊर्जा उपयोग इसमें शामिल नहीं है।",
    },
}


def validate_activities(activities: list[dict[str, Any]]) -> None:
    """Validate activity list: max 20, in-day bounds, and no time overlaps."""
    if len(activities) > 20:
        raise AppError(422, "TOO_MANY_ACTIVITIES", "Maximum 20 activities allowed per routine.")

    intervals: list[tuple[int, int, str]] = []
    for act in activities:
        start = int(act["start_minute"])
        dur = int(act["duration_min"])
        end = start + dur
        if start < 0 or end > 1440:
            raise AppError(
                422,
                "OUT_OF_DAY_INTERVAL",
                f"Activity '{act.get('label', act.get('id'))}' must fit within 00:00–24:00.",
            )
        if act.get("flexible"):
            earliest = act.get("earliest_minute")
            latest = act.get("latest_minute")
            if earliest is not None and latest is not None and int(earliest) + dur > int(latest):
                raise AppError(
                    422,
                    "INVALID_SHIFT_WINDOW",
                    f"Shift window for '{act.get('label')}' is smaller than its duration.",
                )
        intervals.append((start, end, str(act.get("label", act.get("id")))))

    intervals.sort(key=lambda item: (item[0], item[1]))
    for idx in range(len(intervals) - 1):
        curr_start, curr_end, curr_label = intervals[idx]
        next_start, _next_end, next_label = intervals[idx + 1]
        if curr_end > next_start:
            raise AppError(
                422,
                "OVERLAPPING_ACTIVITIES",
                f"Activities '{curr_label}' and '{next_label}' overlap in time.",
            )


@dataclass
class CandidateChange:
    """A feasible, safety-checked proposed modification to a single activity."""

    action_id: str
    activity_id: str
    proposed_activity: dict[str, Any]
    reason: str
    tradeoff: str
    caution: str
    cost_band: str
    source_ids: list[str]
    safety_rank: int
    exposure_delta: float
    emissions_delta: float
    inconvenience_rank: int


def generate_routine_plan(
    profile: dict[str, Any],
    activities: list[dict[str, Any]],
    snapshot: dict[str, Any],
) -> dict[str, Any]:
    """Generate deterministic safe alternatives ranked lexicographically."""
    validate_activities(activities)

    aqi_category = snapshot.get("aqi", {}).get("category")
    is_severe = aqi_category in ("unhealthy", "very_unhealthy", "hazardous")
    hourly = snapshot.get("hourly") or []
    cleaner_windows = snapshot.get("cleaner_windows") or []
    transport_opts = set(profile.get("transport_options") or [])
    lang = "hi" if profile.get("language") == "hi" else "en"

    base_exp = compute_outdoor_exposure_proxy(activities, hourly)
    base_co2, _ = compute_transport_emissions(activities)

    candidates: list[CandidateChange] = []
    for act in activities:
        act_id = str(act["id"])
        setting = act.get("setting")
        flexible = bool(act.get("flexible"))
        mode = str(act.get("mode", "none"))
        distance = float(act.get("distance_km", 0))
        occupancy = int(act.get("occupancy", 1))
        dur = int(act["duration_min"])

        # 1. Severe/unhealthy outdoor -> move indoors if flexible or exercise-like
        if setting == "outdoor" and is_severe and flexible:
            mod = deepcopy(act)
            mod["setting"] = "indoor"
            test_acts = [mod if a["id"] == act_id else a for a in activities]
            new_exp = compute_outdoor_exposure_proxy(test_acts, hourly)
            exp_gain = (
                float(base_exp - new_exp) if (base_exp is not None and new_exp is not None) else 0.0
            )
            meta = APPROVED_ACTION_CATALOG["INDOOR_EXERCISE"]
            candidates.append(
                CandidateChange(
                    action_id="INDOOR_EXERCISE",
                    activity_id=act_id,
                    proposed_activity=mod,
                    reason=(
                        f"AQI is {aqi_category}; moving '{act['label']}' indoors "
                        "avoids elevated outdoor PM2.5."
                    ),
                    tradeoff="Replaces outdoor space with indoor setting.",
                    caution=meta[f"caution_{lang}"],
                    cost_band=meta["cost_band"],
                    source_ids=meta["source_ids"],
                    safety_rank=0,
                    exposure_delta=exp_gain,
                    emissions_delta=0.0,
                    inconvenience_rank=1,
                )
            )

        # 2. Moderate/USG outdoor flexible -> shift to cleaner window if fresh forecast exists
        elif setting == "outdoor" and flexible and cleaner_windows and not is_severe:
            win = cleaner_windows[0]
            try:
                win_hour = int(str(win["start_time"]).split("T")[1].split(":")[0])
                new_start = win_hour * 60
            except (IndexError, ValueError):
                new_start = int(act["start_minute"])

            earliest = act.get("earliest_minute")
            latest = act.get("latest_minute")
            within_bounds = (
                (earliest is None or new_start >= int(earliest))
                and (latest is None or new_start + dur <= int(latest))
                and new_start + dur <= 1440
            )
            # Check no overlap with other fixed activities
            overlaps_other = any(
                a["id"] != act_id
                and not (
                    new_start + dur <= int(a["start_minute"])
                    or new_start >= int(a["start_minute"]) + int(a["duration_min"])
                )
                for a in activities
            )
            if within_bounds and not overlaps_other and new_start != int(act["start_minute"]):
                mod = deepcopy(act)
                mod["start_minute"] = new_start
                test_acts = [mod if a["id"] == act_id else a for a in activities]
                new_exp = compute_outdoor_exposure_proxy(test_acts, hourly)
                exp_gain = (
                    float(base_exp - new_exp)
                    if (base_exp is not None and new_exp is not None)
                    else 0.0
                )
                if exp_gain > 0:
                    meta = APPROVED_ACTION_CATALOG["SHIFT_FLEXIBLE_OUTDOOR"]
                    candidates.append(
                        CandidateChange(
                            action_id="SHIFT_FLEXIBLE_OUTDOOR",
                            activity_id=act_id,
                            proposed_activity=mod,
                            reason=f"Shifts '{act['label']}' to a lower modelled PM2.5 hour.",
                            tradeoff="Adjusts activity start time within your permitted window.",
                            caution=meta[f"caution_{lang}"],
                            cost_band=meta["cost_band"],
                            source_ids=meta["source_ids"],
                            safety_rank=1,
                            exposure_delta=exp_gain,
                            emissions_delta=0.0,
                            inconvenience_rank=1,
                        )
                    )

        # 3. Solo car commute -> shared carpool (preserves fixed commitment time!)
        if (
            mode == "car"
            and distance > 0
            and occupancy == 1
            and ("carpool" in transport_opts or "public_transit" in transport_opts)
        ):
            mod = deepcopy(act)
            if "carpool" in transport_opts:
                mod["occupancy"] = 2
                tradeoff = "Requires coordinating a 2-person carpool; keeps exact departure time."
            else:
                mod["mode"] = "metro"
                tradeoff = "Switches to metro/public transit; may add station walk time."
            test_acts = [mod if a["id"] == act_id else a for a in activities]
            new_co2, _ = compute_transport_emissions(test_acts)
            co2_gain = (
                float(base_co2 - new_co2) if (base_co2 is not None and new_co2 is not None) else 0.0
            )
            meta = APPROVED_ACTION_CATALOG["SHARED_COMMUTE"]
            candidates.append(
                CandidateChange(
                    action_id="SHARED_COMMUTE",
                    activity_id=act_id,
                    proposed_activity=mod,
                    reason=(
                        f"Reduces per-person tailpipe emissions for '{act['label']}' "
                        "without moving your fixed schedule."
                    ),
                    tradeoff=tradeoff,
                    caution=meta[f"caution_{lang}"],
                    cost_band=meta["cost_band"],
                    source_ids=meta["source_ids"],
                    safety_rank=1,
                    exposure_delta=0.0,
                    emissions_delta=co2_gain,
                    inconvenience_rank=2,
                )
            )

        # 4. Flexible motorized commute -> remote work if allowed
        if (
            flexible
            and mode in ("car", "two_wheeler", "bus", "metro")
            and distance > 0
            and "remote_work" in transport_opts
        ):
            mod = deepcopy(act)
            mod["mode"] = "none"
            mod["distance_km"] = 0
            mod["setting"] = "indoor"
            test_acts = [mod if a["id"] == act_id else a for a in activities]
            new_co2, _ = compute_transport_emissions(test_acts)
            co2_gain = (
                float(base_co2 - new_co2) if (base_co2 is not None and new_co2 is not None) else 0.0
            )
            meta = APPROVED_ACTION_CATALOG["REMOTE_COMMUTE"]
            candidates.append(
                CandidateChange(
                    action_id="REMOTE_COMMUTE",
                    activity_id=act_id,
                    proposed_activity=mod,
                    reason=f"Avoids motorized commute for flexible activity '{act['label']}'.",
                    tradeoff="Requires remote work/study feasibility for that session.",
                    caution=meta[f"caution_{lang}"],
                    cost_band=meta["cost_band"],
                    source_ids=meta["source_ids"],
                    safety_rank=0 if is_severe else 1,
                    exposure_delta=0.0,
                    emissions_delta=co2_gain,
                    inconvenience_rank=2,
                )
            )

    # Lexicographical sort: safety_rank, exposure_delta, emissions_delta, inconvenience, activity_id
    candidates.sort(
        key=lambda c: (
            c.safety_rank,
            -c.exposure_delta,
            -c.emissions_delta,
            c.inconvenience_rank,
            c.activity_id,
            c.action_id,
        )
    )

    # Pick at most one primary change per activity for the default proposed schedule
    seen_acts: set[str] = set()
    selected: list[CandidateChange] = []
    for cand in candidates:
        if cand.activity_id not in seen_acts:
            seen_acts.add(cand.activity_id)
            selected.append(cand)

    proposed_map = {c.activity_id: c.proposed_activity for c in selected}
    proposed_activities = [proposed_map.get(str(a["id"]), a) for a in activities]

    return {
        "baseline": activities,
        "proposed": proposed_activities,
        "recommendations": [
            {
                "action_id": f"{c.action_id}:{c.activity_id}",
                "catalog_action_id": c.action_id,
                "activity_id": c.activity_id,
                "proposed_activity": c.proposed_activity,
                "reason": c.reason,
                "tradeoff": c.tradeoff,
                "caution": c.caution,
                "cost_band": c.cost_band,
                "source_ids": c.source_ids,
            }
            for c in selected
        ],
    }
