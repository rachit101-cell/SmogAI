"""Approved safe challenge templates for the Community Action Hub."""

from dataclasses import dataclass


@dataclass(frozen=True)
class ChallengeTemplate:
    """Immutable challenge template definition."""

    template_id: str
    template_version: str
    title: str
    description: str
    objective: str
    instructions: str
    safety_notes: str
    metric_definition: str
    unit: str
    supports_co2: bool


CHALLENGE_TEMPLATES: dict[str, ChallengeTemplate] = {
    "carpool": ChallengeTemplate(
        template_id="carpool",
        template_version="v1",
        title="Shared School & Office Carpool",
        description=(
            "Coordinate shared rides to displace solo car trips while keeping fixed schedules."
        ),
        objective="Reduce solo vehicle journeys on regular neighborhood or school commutes.",
        instructions=(
            "Designate one rider as the trip reporter. Enter round-trip km (0.1–200), "
            "total occupancy (2–8), solo cars displaced, and a shared trip reference."
        ),
        safety_notes="Use seatbelts for all passengers; do not exceed vehicle seating capacity.",
        metric_definition=(
            "Estimated avoided tailpipe CO2 using illustrative car factor (0.18 kg/veh-km) "
            "× solo cars displaced × round-trip km."
        ),
        unit="km",
        supports_co2=True,
    ),
    "avoid_trips": ChallengeTemplate(
        template_id="avoid_trips",
        template_version="v1",
        title="Avoid Unnecessary Motorized Trips",
        description=(
            "Combine errands or work remotely to eliminate discretionary motorized journeys."
        ),
        objective="Cut discretionary car or two-wheeler trips during high-pollution periods.",
        instructions=(
            "Log avoided km (0.1–200), baseline vehicle type (car or two_wheeler), "
            "and confirm the trip was not replaced by another motorized ride."
        ),
        safety_notes=(
            "Do not walk or cycle outdoors for long errands during unhealthy/hazardous AQI."
        ),
        metric_definition=(
            "Estimated avoided tailpipe CO2 from genuinely eliminated motorized distance."
        ),
        unit="km",
        supports_co2=True,
    ),
    "avoid_waste_burning": ChallengeTemplate(
        template_id="avoid_waste_burning",
        template_version="v1",
        title="Zero Open Waste or Leaf Burning",
        description="Compost or bag dry leaves and household waste instead of open burning.",
        objective="Eliminate localized particulate smoke from open waste or biomass burning.",
        instructions="Confirm one household-day without open waste or leaf burning.",
        safety_notes=(
            "Report municipal waste fires to local authorities rather than "
            "approaching active smoke."
        ),
        metric_definition=(
            "Action count only (1 household-day); no mass or CO2 estimate is fabricated."
        ),
        unit="action",
        supports_co2=False,
    ),
    "reduce_idling": ChallengeTemplate(
        template_id="reduce_idling",
        template_version="v1",
        title="Turn Off Engine When Safely Parked",
        description="Switch off vehicle engines during safe stationary waits exceeding one minute.",
        objective="Reduce localized exhaust near schools, homes, and pickup zones.",
        instructions=(
            "Log idling minutes avoided (1–120) when safely parked with no safety-critical "
            "need to idle."
        ),
        safety_notes=(
            "Never turn off engine in active traffic lanes or when climate/defrost is "
            "safety-critical."
        ),
        metric_definition=(
            "Total minutes of idling avoided; no CO2 estimate without fuel-rate telemetry."
        ),
        unit="minutes",
        supports_co2=False,
    ),
}
