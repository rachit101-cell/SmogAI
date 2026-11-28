"""Tests for uncovered home_advice branches: electric cooking, purifier, budget, non-severe."""

from app.domain.home_advice import generate_home_advice


def test_electric_cooking_no_exhaust_non_severe() -> None:
    """Electric/induction cooking with moderate AQI: cross-ventilate, no combustion caution."""
    profile = {
        "cooking_type": "induction_electric",
        "exhaust": False,
        "purifier": False,
        "budget_band": "no_cost",
    }
    snapshot = {"aqi": {"value": 80, "category": "moderate"}}

    cards = generate_home_advice(profile, snapshot)
    ids = [c["action_id"] for c in cards]

    # Should have: smoke, cooking_exhaust, damp_cleaning, conditional_ventilation
    assert "HOME_REDUCE_INDOOR_SMOKE" in ids
    assert "HOME_COOKING_EXHAUST" in ids
    assert "HOME_DAMP_CLEANING" in ids
    assert "HOME_CONDITIONAL_VENTILATION" in ids

    # Electric cooking card should mention "lid" / "frying" not combustion
    cooking_card = next(c for c in cards if c["action_id"] == "HOME_COOKING_EXHAUST")
    assert "lid" in cooking_card["how"].lower() or "frying" in cooking_card["title"].lower()
    assert "never seal" not in cooking_card["caution"].lower()

    # Ventilation card should be cross-ventilate (not "limit intake")
    vent_card = next(c for c in cards if c["action_id"] == "HOME_CONDITIONAL_VENTILATION")
    assert "cross-ventilate" in vent_card["title"].lower()

    # No filtration card when no purifier and no_cost budget
    assert "HOME_FILTER_IF_AVAILABLE" not in ids
    assert "HOME_OPTIONAL_FILTRATION" not in ids


def test_has_purifier_severe_pollution() -> None:
    """With purifier + severe AQI: HEPA card present, limit intake ventilation."""
    profile = {
        "cooking_type": "gas",
        "exhaust": True,
        "purifier": True,
        "budget_band": "no_cost",
    }
    snapshot = {"aqi": {"value": 300, "category": "hazardous"}}

    cards = generate_home_advice(profile, snapshot)
    ids = [c["action_id"] for c in cards]

    # Purifier card should be present
    assert "HOME_FILTER_IF_AVAILABLE" in ids
    purifier_card = next(c for c in cards if c["action_id"] == "HOME_FILTER_IF_AVAILABLE")
    assert "hepa" in purifier_card["title"].lower()
    caution_lower = purifier_card["caution"].lower()
    assert "ionizer" in caution_lower or "ozone" in caution_lower

    # Ventilation should be "limit intake" (not cross-ventilate)
    vent_card = next(c for c in cards if c["action_id"] == "HOME_CONDITIONAL_VENTILATION")
    assert "limit" in vent_card["title"].lower()

    # Combustion cooking card should mention exhaust hood
    cooking_card = next(c for c in cards if c["action_id"] == "HOME_COOKING_EXHAUST")
    assert "exhaust hood" in cooking_card["how"].lower()


def test_low_cost_budget_no_purifier_suggests_optional() -> None:
    """Low-cost budget without purifier suggests optional HEPA purchase."""
    profile = {
        "cooking_type": "lpg",
        "exhaust": False,
        "purifier": False,
        "budget_band": "low_cost",
    }
    snapshot = {"aqi": {"value": 150, "category": "unhealthy"}}

    cards = generate_home_advice(profile, snapshot)
    ids = [c["action_id"] for c in cards]

    # Optional filtration card for low_cost budget
    assert "HOME_OPTIONAL_FILTRATION" in ids
    opt_card = next(c for c in cards if c["action_id"] == "HOME_OPTIONAL_FILTRATION")
    assert opt_card["cost_band"] == "low_cost"
    assert "optional" in opt_card["title"].lower()


def test_moderate_budget_no_purifier_suggests_optional() -> None:
    """Moderate budget without purifier also suggests optional filtration."""
    profile = {
        "cooking_type": "gas",
        "exhaust": True,
        "purifier": False,
        "budget_band": "moderate",
    }
    snapshot = {"aqi": {"value": 200, "category": "very_unhealthy"}}

    cards = generate_home_advice(profile, snapshot)
    ids = [c["action_id"] for c in cards]
    assert "HOME_OPTIONAL_FILTRATION" in ids
    opt_card = next(c for c in cards if c["action_id"] == "HOME_OPTIONAL_FILTRATION")
    assert opt_card["cost_band"] == "moderate"


def test_biomass_cooking_no_exhaust_severe() -> None:
    """Biomass cooking without exhaust in severe AQI: window crack advice."""
    profile = {
        "cooking_type": "biomass_solid",
        "exhaust": False,
        "purifier": False,
        "budget_band": "no_cost",
    }
    snapshot = {"aqi": {"value": 350, "category": "hazardous"}}

    cards = generate_home_advice(profile, snapshot)
    cooking_card = next(c for c in cards if c["action_id"] == "HOME_COOKING_EXHAUST")
    # Without exhaust, should mention cracking window
    assert "crack" in cooking_card["how"].lower() or "window" in cooking_card["how"].lower()
    # Combustion caution must be present
    assert "never seal" in cooking_card["caution"].lower()
