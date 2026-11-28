"""Deterministic Healthy Home indoor air quality advisor."""

from typing import Any


def generate_home_advice(
    profile: dict[str, Any],
    snapshot: dict[str, Any],
) -> list[dict[str, Any]]:
    """Return prioritized, safety-checked indoor air quality actions.

    Safety invariants:
    - Never recommend sealing a home with combustion sources (gas/lpg/biomass).
    - Never recommend ozone generators or unsafe DIY electrical devices.
    - Never claim plants remove enough indoor pollution.
    - Never estimate indoor PM2.5 concentrations without measurements.
    - No purifier -> no mandatory purchase.
    """
    cooking_type = str(profile.get("cooking_type", "gas"))
    has_exhaust = bool(profile.get("exhaust", False))
    has_purifier = bool(profile.get("purifier", False))
    budget = str(profile.get("budget_band", "no_cost"))
    aqi_cat = snapshot.get("aqi", {}).get("category")
    high_outdoor = aqi_cat in ("unhealthy", "very_unhealthy", "hazardous")

    cards: list[dict[str, Any]] = []

    # 1. Eliminate indoor smoke/incense (always applicable, no cost)
    cards.append(
        {
            "action_id": "HOME_REDUCE_INDOOR_SMOKE",
            "title": "Eliminate indoor smoke, incense, and candles",
            "when": "At all times, especially during elevated outdoor smog",
            "how": (
                "Avoid burning incense, mosquito coils, candles, or tobacco indoors; "
                "use electric alternatives where possible."
            ),
            "reason": "Indoor combustion releases fine particulates directly into living spaces.",
            "cost_band": "no_cost",
            "caution": (
                "Do not use ozone-generating air cleaners, which produce lung-irritating ozone."
            ),
            "source_ids": ["SRC_EPA_IAQ"],
        }
    )

    # 2. Cooking & combustion ventilation safety (always overrides sealing!)
    is_combustion = cooking_type in ("gas", "lpg", "biomass_solid")
    if is_combustion:
        exhaust_how = (
            "Run your vented kitchen exhaust hood during and for 15 minutes after cooking."
            if has_exhaust
            else (
                "Crack a kitchen window slightly while cooking with gas/LPG/biomass "
                "and use a back burner if available."
            )
        )
        cards.append(
            {
                "action_id": "HOME_COOKING_EXHAUST",
                "title": "Ventilate combustion cooking emissions safely",
                "when": "Every time you cook with gas, LPG, or solid fuel",
                "how": exhaust_how,
                "reason": (
                    "Combustion cooking produces nitrogen dioxide (NO2) and particulates "
                    "that accumulate indoors."
                ),
                "cost_band": "no_cost",
                "caution": (
                    "Never seal all windows and vents while operating gas, LPG, or combustion "
                    "appliances, even when outdoor AQI is high."
                ),
                "source_ids": ["SRC_EPA_IAQ"],
            }
        )
    else:
        cards.append(
            {
                "action_id": "HOME_COOKING_EXHAUST",
                "title": "Use kitchen exhaust or lid while frying/searing",
                "when": "During high-heat cooking",
                "how": (
                    "Cover pans with lids and run kitchen exhaust if available "
                    "to capture cooking aerosols."
                ),
                "reason": "High-temperature cooking generates fine oil and food particles.",
                "cost_band": "no_cost",
                "caution": "Keep cooking area ventilated if steam or smoke builds up.",
                "source_ids": ["SRC_EPA_IAQ"],
            }
        )

    # 3. Damp dusting & wet mopping (no cost)
    cards.append(
        {
            "action_id": "HOME_DAMP_CLEANING",
            "title": "Use damp cloth dusting and wet mopping",
            "when": "Daily or every other day",
            "how": (
                "Wipe surfaces with a damp microfiber cloth and wet-mop floors "
                "instead of dry sweeping."
            ),
            "reason": (
                "Dry sweeping resuspends settled dust and particulate matter "
                "back into breathing zones."
            ),
            "cost_band": "no_cost",
            "caution": "Avoid harsh chemical sprays or aerosolized fragrances.",
            "source_ids": ["SRC_EPA_IAQ"],
        }
    )

    # 4. Conditional ventilation
    if high_outdoor:
        cards.append(
            {
                "action_id": "HOME_CONDITIONAL_VENTILATION",
                "title": "Limit prolonged outdoor air intake except during combustion",
                "when": "While outdoor AQI is unhealthy or hazardous",
                "how": (
                    "Keep exterior doors/windows closed when not cooking or running combustion "
                    "appliances; air out briefly only if indoor air feels stale."
                ),
                "reason": "Reduces outdoor PM2.5 infiltration during severe smog episodes.",
                "cost_band": "no_cost",
                "caution": "Never disable required ventilation for gas/LPG heaters or stoves.",
                "source_ids": ["SRC_EPA_IAQ", "SRC_AIRNOW_AQI"],
            }
        )
    else:
        cards.append(
            {
                "action_id": "HOME_CONDITIONAL_VENTILATION",
                "title": "Cross-ventilate during lower-pollution hours",
                "when": "During relatively cleaner daytime hours",
                "how": "Open opposite windows for 15–20 minutes to refresh indoor air.",
                "reason": (
                    "Dilutes indoor CO2 and household pollutants when outdoor air is "
                    "moderate or good."
                ),
                "cost_band": "no_cost",
                "caution": "Close windows if local smoke or dust increases.",
                "source_ids": ["SRC_EPA_IAQ"],
            }
        )

    # 5. Filtration (only if available, or optional low/moderate budget guidance)
    if has_purifier:
        cards.append(
            {
                "action_id": "HOME_FILTER_IF_AVAILABLE",
                "title": "Run HEPA air purifier in occupied sleeping/living room",
                "when": "Continuously on medium/auto during high outdoor PM2.5",
                "how": (
                    "Place the purifier away from walls/curtains, keep room doors closed, "
                    "and check pre-filter/HEPA replacement schedule."
                ),
                "reason": "True HEPA filtration captures fine PM2.5 particles indoors.",
                "cost_band": "no_cost",
                "caution": "Disable any optional ionizer/ozone mode if your unit has one.",
                "source_ids": ["SRC_EPA_IAQ"],
            }
        )
    elif budget in ("low_cost", "moderate"):
        cards.append(
            {
                "action_id": "HOME_OPTIONAL_FILTRATION",
                "title": "Optional: Consider a certified True HEPA purifier if budget permits",
                "when": "Optional upgrade for bedrooms during prolonged winter smog",
                "how": (
                    "Look for a mechanical True HEPA filter sized for your room area "
                    "without ionizer/ozone features."
                ),
                "reason": "Mechanical filtration can reduce indoor PM2.5 when windows are closed.",
                "cost_band": budget,
                "caution": (
                    "Not required; source control and damp cleaning remain effective "
                    "no-cost steps."
                ),
                "source_ids": ["SRC_EPA_IAQ"],
            }
        )

    return cards
